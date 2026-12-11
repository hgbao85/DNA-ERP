/**
 * Bỏ tham số `focus` khỏi URL HIỆN TẠI (đọc lúc gọi, không dùng giá trị chụp từ trước).
 * Trả về URL mới, hoặc null khi không cần đổi (URL không còn `focus`, hoặc `focus` đã là mục khác).
 */
export function urlWithoutFocus(
  pathname: string,
  search: string,
  expectedFocus: string,
): string | null {
  const params = new URLSearchParams(search)
  if (params.get('focus') !== expectedFocus) return null
  params.delete('focus')
  const qs = params.toString()
  return qs ? `${pathname}?${qs}` : pathname
}
