/**
 * HTTP client (axios) dùng cho mọi module đã cắt sang BE thật.
 * - Base URL lấy từ env NEXT_PUBLIC_API_BASE_URL (mặc định localhost BE).
 * - Request interceptor: tự gắn Authorization: Bearer <access_token> (qua tokenStorage).
 * - Response interceptor: gỡ envelope chuẩn của BE ({ success, data, ... } -> data thẳng) và
 *   ném ApiError (message + statusCode + error) thay vì lỗi axios thô.
 * - Interceptor 401: tự động gọi POST /auth/refresh 1 lần rồi retry lại request gốc.
 *   Nhiều request 401 cùng lúc chỉ trigger đúng 1 lần refresh (dedupe qua `refreshPromise`).
 *   Refresh thất bại (refresh token cũng hết hạn/không hợp lệ) -> xoá token + phát event
 *   SESSION_EXPIRED_EVENT để AuthContext tự logout và điều hướng về /login.
 */
import axios, { type AxiosError, type AxiosRequestConfig, type InternalAxiosRequestConfig } from 'axios';
import { ApiError, fallbackErrorMessage, isTransientApiError } from './apiError';
import { retryDelayFor429 } from './retryAfter';
import { tokenStorage } from './tokenStorage';
import { newUuid } from './uuid';

const BASE_URL =
  (typeof process !== 'undefined' && process.env.NEXT_PUBLIC_API_BASE_URL) ||
  'http://localhost:3001/api/v1';

/** Path không được retry-sau-refresh (tránh vòng lặp vô hạn khi chính auth endpoint 401). */
const NO_RETRY_PATHS = new Set(['/auth/login', '/auth/refresh', '/auth/logout']);

export const SESSION_EXPIRED_EVENT = 'auth:session-expired';

interface BeEnvelope<T = unknown> {
  success?: boolean;
  data?: T;
  message?: string | string[];
  error?: string;
  statusCode?: number;
}

type RetryableConfig = InternalAxiosRequestConfig & { _retry?: boolean; _retry429?: number };

// 20s - trước đây không set (axios mặc định 0 = vô hạn), 1 BE treo (deadlock DB, container
// OOM-kill nhưng TCP chưa reset) làm mọi nút hành động chờ vô thời hạn, không có phản hồi lỗi.
const REQUEST_TIMEOUT_MS = 20_000;

/**
 * Ghi đơn đặt hàng / dòng mua: BE chờ tới 40 s khi lệnh đang được tính lại số mua. Trần chung 20 s thì màn hình báo quá giờ trong
 * khi BE vẫn ghi xong.
 */
export const PURCHASE_WRITE_TIMEOUT_MS = 45_000;

const client = axios.create({
  baseURL: BASE_URL,
  headers: { 'Content-Type': 'application/json' },
  timeout: REQUEST_TIMEOUT_MS,
});

// Instance riêng cho chính lời gọi refresh — không gắn interceptor 401 ở trên để tránh đệ quy.
const refreshClient = axios.create({
  baseURL: BASE_URL,
  headers: { 'Content-Type': 'application/json' },
  timeout: REQUEST_TIMEOUT_MS,
});

client.interceptors.request.use((config) => {
  const token = tokenStorage.getAccessToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Gỡ envelope { success, data } ngay khi response thành công -> consumer nhận thẳng `data`.
client.interceptors.response.use((res) => {
  const body = res.data as BeEnvelope | null;
  res.data = body && typeof body === 'object' && 'data' in body ? body.data : body;
  return res;
});

function toApiError(err: AxiosError<BeEnvelope>): ApiError {
  if (err.code === 'ECONNABORTED') {
    return new ApiError('Yêu cầu quá thời gian chờ - kiểm tra kết nối mạng và thử lại', 0, 'Timeout');
  }
  const status = err.response?.status ?? 0;
  // Proxy/CDN có thể trả trang HTML (chuỗi) thay vì JSON của BE - khi đó không có câu lỗi để đọc.
  const body = typeof err.response?.data === 'object' ? err.response?.data : undefined;
  const msg = body?.message;
  const message = Array.isArray(msg) ? msg.join(', ') : (msg || fallbackErrorMessage(status));
  return new ApiError(message, body?.statusCode ?? status, body?.error ?? 'Error');
}

function notifySessionExpired(): void {
  tokenStorage.clear();
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
  }
}

// Dedupe: nhiều request 401 đồng thời chỉ gọi /auth/refresh đúng 1 lần.
let refreshPromise: Promise<string> | null = null;

/** Refresh token trong localStorage đã đổi khác `sent` (tab khác vừa làm mới) -> access token mới; chờ tối đa ~2 giây. */
async function waitForRotatedTokens(sent: string): Promise<string | null> {
  for (let i = 0; i < 8; i++) {
    const current = tokenStorage.getRefreshToken();
    const access = tokenStorage.getAccessToken();
    if (current && current !== sent && access) return access;
    if (!current) return null; // đã đăng xuất ở tab khác
    await new Promise((r) => setTimeout(r, 250));
  }
  return null;
}

function refreshAccessToken(): Promise<string> {
  if (!refreshPromise) {
    refreshPromise = (async () => {
      const refreshToken = tokenStorage.getRefreshToken();
      if (!refreshToken) throw new ApiError('Phiên đăng nhập đã hết hạn', 401, 'Unauthorized');

      try {
        const res = await refreshClient.post<BeEnvelope<{ accessToken: string; refreshToken: string }>>(
          '/auth/refresh',
          { refreshToken },
        );
        const tokens = (res.data && typeof res.data === 'object' && 'data' in res.data ? res.data.data : res.data) as {
          accessToken: string;
          refreshToken: string;
        };
        tokenStorage.setTokens(tokens.accessToken, tokens.refreshToken);
        return tokens.accessToken;
      } catch (err) {
        // B5 (17/11): tab khác (cùng localStorage) vừa làm mới bằng ĐÚNG refresh token này - BE từ chối lượt của tab này
        // (token đã bị thu hồi khi đổi). Chờ tab kia lưu token mới (tối đa ~2 giây) rồi dùng luôn, không đăng xuất.
        const fromOtherTab = await waitForRotatedTokens(refreshToken);
        if (fromOtherTab) return fromOtherTab;
        throw toApiError(err as AxiosError<BeEnvelope>);
      }
    })().finally(() => {
      refreshPromise = null;
    });
  }
  return refreshPromise;
}

client.interceptors.response.use(undefined, async (err: AxiosError<BeEnvelope>) => {
  const original = err.config as RetryableConfig | undefined;
  const path = original?.url ?? '';
  const status = err.response?.status;

  const canRetryAfterRefresh = status === 401 && !!original && !original._retry && !NO_RETRY_PATHS.has(path);

  if (canRetryAfterRefresh && original) {
    let refreshed = false;
    try {
      await refreshAccessToken();
      refreshed = true;
    } catch (refreshErr) {
      // FE3 19/11: chỉ đăng xuất khi BE thật sự từ chối refresh token. Mất mạng / hết giờ chờ / 5xx / 429 (BE đang khởi động
      // lại, Wi-Fi xưởng yếu) -> giữ phiên, báo lỗi tạm thời; lần gọi sau tự thử làm mới lại.
      if (isTransientApiError(refreshErr)) {
        throw new ApiError(
          'Không liên lạc được máy chủ để gia hạn phiên đăng nhập - kiểm tra mạng rồi thử lại sau giây lát',
          (refreshErr as ApiError).statusCode,
          'SessionRefreshUnavailable',
        );
      }
      notifySessionExpired();
      throw toApiError(err);
    }
    if (refreshed) {
      original._retry = true;
      return client.request(original);
    }
  }

  // Request retry sau refresh vẫn 401 (vd quyền vừa bị thu hồi) -> phiên không còn hợp lệ.
  if (status === 401 && original?._retry) {
    notifySessionExpired();
  }

  // 26/11/2026: lưới an toàn - GET bị 429 mà Retry-After <= 9 giây (BE expose header qua CORS) -> chờ rồi tự thử lại tối đa 2 lần.
  // Thực tế hiếm khi chạy: ThrottlerGuard khoá trọn 60 giây khi vượt trần nên lần chặn đầu báo Retry-After 60 -> báo lỗi như cũ (giảm
  // 429 chủ yếu nhờ danh mục vật tư dùng chung, xem materials-api.ts). Chỉ GET; POST / PATCH / DELETE KHÔNG bao giờ tự lặp.
  if (status === 429 && original && (original.method ?? '').toLowerCase() === 'get') {
    const attempt = original._retry429 ?? 0;
    const delay = retryDelayFor429(err.response?.headers?.['retry-after'], attempt);
    if (delay !== null) {
      original._retry429 = attempt + 1;
      await new Promise((r) => setTimeout(r, delay));
      return client.request(original);
    }
  }

  throw toApiError(err);
});

async function unwrap<T>(promise: Promise<{ data: T }>): Promise<T> {
  const res = await promise;
  return res.data;
}

export const http = {
  get: <T>(path: string, config?: AxiosRequestConfig) => unwrap<T>(client.get(path, config)),
  post: <T>(path: string, body?: unknown, config?: AxiosRequestConfig) => unwrap<T>(client.post(path, body, config)),
  put: <T>(path: string, body?: unknown, config?: AxiosRequestConfig) => unwrap<T>(client.put(path, body, config)),
  patch: <T>(path: string, body?: unknown, config?: AxiosRequestConfig) => unwrap<T>(client.patch(path, body, config)),
  del: <T>(path: string, config?: AxiosRequestConfig) => unwrap<T>(client.delete(path, config)),
};

/**
 * Gắn header Idempotency-Key: <uuid mới> vào request config - dùng cho mọi POST mà BE đọc header
 * này (bắt buộc: stock-ledger/adjust, skus/:id/approve, purchase-proposals/.../receive; khuyến
 * khích/best-effort: cutting-proposals, material-issues, production-batches, steel-issues,
 * weaving-issues - xem `idempotencyKey` ở service tương ứng bên BE). Trước đây mỗi call site tự
 * viết `{ headers: { 'Idempotency-Key': newUuid() } }` tay - dễ quên, không có gì bắt lỗi
 * lúc build. Dùng hàm này thay vì tự viết tay ở mọi nơi cần gửi header.
 */
export function withIdempotencyKey(config?: AxiosRequestConfig): AxiosRequestConfig {
  return { ...config, headers: { ...config?.headers, 'Idempotency-Key': newUuid() } };
}

export const API_BASE_URL = BASE_URL;

/**
 * Làm mới access token bằng refresh token (dùng chung với interceptor 401, có dedupe). Realtime
 * gọi hàm này khi handshake socket bị từ chối vì token hết hạn. Ném ApiError nếu không refresh được.
 */
export async function refreshSession(): Promise<void> {
  await refreshAccessToken();
}
