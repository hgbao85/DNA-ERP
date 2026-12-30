import { describe, expect, it } from 'vitest';
import { ApiError, fallbackErrorMessage, isTransientApiError } from './apiError';

describe('fallbackErrorMessage (phản hồi không có câu lỗi của BE)', () => {
  it('mất mạng / 5xx / mã lạ đều ra câu tiếng Việt, không lộ câu axios', () => {
    expect(fallbackErrorMessage(0)).toMatch(/Không kết nối được máy chủ/);
    expect(fallbackErrorMessage(502)).toMatch(/Hệ thống đang lỗi/);
    expect(fallbackErrorMessage(429)).toMatch(/Đợi khoảng 1 phút/);
    expect(fallbackErrorMessage(418)).toBe(
      'Yêu cầu không thành công (mã 418). Thử lại; vẫn lỗi thì báo quản trị hệ thống.',
    );
    for (const s of [0, 400, 401, 403, 404, 413, 429, 500, 503]) {
      expect(fallbackErrorMessage(s)).not.toMatch(/Network|Request failed|HTTP/);
    }
  });
});

describe('isTransientApiError (FE3 19/11 - lỗi tạm, không đăng xuất)', () => {
  it('mất mạng / hết giờ chờ / 5xx / 429 là lỗi tạm', () => {
    for (const s of [0, 429, 500, 502, 503]) expect(isTransientApiError(new ApiError('x', s, 'E'))).toBe(true);
  });
  it('401 / 403 / 400 và lỗi không phải ApiError thì không', () => {
    for (const s of [400, 401, 403, 409]) expect(isTransientApiError(new ApiError('x', s, 'E'))).toBe(false);
    expect(isTransientApiError(new Error('x'))).toBe(false);
  });
});
