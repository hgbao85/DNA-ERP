/**
 * Adapter AUTH: FE ⇄ BE thật.
 * - Login bằng `username` (KHÔNG phải email). Response chỉ có { accessToken, refreshToken }.
 * - Lấy user đầy đủ qua GET /auth/me (BE không trả user trong login).
 * - Refresh/hết hạn phiên được xử lý tự động trong `core/http.ts` (interceptor 401) —
 *   file này chỉ expose các lời gọi API thô, không tự quản lý vòng đời token.
 * - normalizeUser() (utils) map roles[] (RBAC N-N) → role phẳng cho FE cũ.
 */
import { http } from './core/http';
import { tokenStorage } from './core/tokenStorage';
import type { AuthTokens, BeUserProfile, LoginCredentials } from '../types/auth';

/** LoginPage gọi hàm này. Trả { accessToken, user } để giữ nguyên AuthContext.login(token, user). */
export async function loginUser(
  credentials: LoginCredentials,
): Promise<{ accessToken: string; user: BeUserProfile }> {
  const username = credentials.username ?? credentials.email; // tương thích chỗ gọi cũ
  const tokens = await http.post<AuthTokens>('/auth/login', { username, password: credentials.password });

  // Lưu token trước để GET /auth/me có Bearer.
  tokenStorage.setTokens(tokens.accessToken, tokens.refreshToken);

  const user = await http.get<BeUserProfile>('/auth/me');
  return { accessToken: tokens.accessToken, user };
}

/** AuthContext gọi lúc khôi phục phiên (F5) — trả user thô BE, normalizeUser sẽ map. */
export async function getProfile(): Promise<BeUserProfile> {
  return http.get<BeUserProfile>('/auth/me');
}

/**
 * Thu hồi refresh token hiện tại ở BE. Best-effort: AuthContext.logout() gọi hàm này rồi
 * xoá state cục bộ ngay, không chờ/không chặn UI — nếu request lỗi (mạng, token đã hết hạn)
 * thì bỏ qua vì người dùng vẫn coi như đã đăng xuất ở phía FE.
 */
/** Đợt 7: người giữ nhiều kho đổi "kho đang làm" - BE cấp cặp token mới mang phạm vi kho mới, lưu lại rồi tải lại trang. */
export async function switchWarehouse(warehouseCode: string): Promise<void> {
  const tokens = await http.post<AuthTokens>('/auth/switch-warehouse', {
    warehouseCode,
    refreshToken: tokenStorage.getRefreshToken() ?? undefined,
  });
  tokenStorage.setTokens(tokens.accessToken, tokens.refreshToken);
}

export async function logoutUser(): Promise<void> {
  const refreshToken = tokenStorage.getRefreshToken();
  if (!refreshToken) return;
  await http.post<void>('/auth/logout', { refreshToken });
}

/**
 * Đổi mật khẩu của chính mình (công nhân xưởng dùng ở trang /floor). BE: mật khẩu mới 8-128 ký tự; đổi xong BE thu hồi MỌI phiên
 * đăng nhập (kể cả máy đang dùng - FE đăng xuất luôn). Sai mật khẩu hiện tại: 400 kèm câu tiếng Việt (không phải 401).
 */
export async function changePassword(currentPassword: string, newPassword: string): Promise<void> {
  await http.post<void>('/auth/change-password', { currentPassword, newPassword });
}
