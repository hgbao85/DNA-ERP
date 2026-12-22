/** Kiểm số thực nhận phiếu chuyển hàng đã đóng gói trước khi gửi (cùng luật BE PackedTransferService.receive). null = hợp lệ. */
export function packedReceiveError(p: { raw: string; sentQty: number; photoCount: number; reason: string }): string | null {
  const got = Number(p.raw.trim())
  if (p.raw.trim() === '' || !Number.isInteger(got) || got < 0 || got > p.sentQty) return `Số thực nhận phải từ 0 đến ${p.sentQty}`
  if (got > 0 && p.photoCount === 0) return 'Cần ảnh phiếu chuyển đã ký'
  if (got < p.sentQty && !p.reason.trim()) return 'Nhận ít hơn số trên phiếu thì ghi lý do'
  return null
}
