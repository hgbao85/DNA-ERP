/** Bấm mục menu: bỏ hết tham số của trang trước (view, pi, filter...), chỉ giữ `m` (nếu có) và `p`. Trả query không có dấu `?`. */
export function menuQuery(currentQuery: string, page: string): string {
  const old = new URLSearchParams(currentQuery.startsWith('?') ? currentQuery.slice(1) : currentQuery)
  const params = new URLSearchParams()
  const m = old.get('m')
  if (m) params.set('m', m)
  params.set('p', page)
  return params.toString()
}
