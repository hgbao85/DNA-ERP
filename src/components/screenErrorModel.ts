/**
 * Lỗi do trang đang mở là bản cũ, file JS của nó không còn trên máy chủ sau khi lên bản mới:
 * bấm "Thử lại" không hết, phải tải lại trang.
 */
export function isStaleBuildError(error: { name?: string; message?: string } | null | undefined): boolean {
  if (!error) return false
  return error.name === 'ChunkLoadError'
    || /loading (css )?chunk .+ failed|failed to load chunk|failed to fetch dynamically imported module/i.test(error.message ?? '')
}
