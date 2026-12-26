// Địa chỉ mới khi đổi bộ lọc "Vật tư cần về" (26/12/2026): ghi view và date trong MỘT lần - ghi 2 lần liền thì lần sau đè mất view.
export function changeViewUrl(pathname: string, search: string, view: string, date: string | null): string {
  const params = new URLSearchParams(search)
  params.set('view', view)
  if (date) params.set('date', date)
  return `${pathname}?${params.toString()}`
}
