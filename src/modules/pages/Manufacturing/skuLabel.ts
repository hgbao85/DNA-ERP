// Tên SKU chỉ hiện khi khác mã (19/12/2026): nhiều SKU đặt tên = mã nên "MA001 (MA001)" bị lặp.
export function distinctSkuName(code: string, name?: string | null): string | null {
  const n = (name ?? '').trim()
  if (!n) return null
  if (n.toLowerCase() === (code ?? '').trim().toLowerCase()) return null
  return n
}
