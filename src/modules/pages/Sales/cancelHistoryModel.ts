// 01/12/2026: chip "Từng huỷ lệnh" ở dòng SKU màn chi tiết đơn của Sales. Hàm thuần để test.
import type { SalesItemCancelRecord } from '../../../types/sales'

/** dd/MM/yyyy từ chuỗi ISO (không đổi múi giờ máy: lấy 10 ký tự ngày của chuỗi nếu có). */
export function fmtCancelDate(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  const p = (n: number) => String(n).padStart(2, '0')
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()}`
}

/** Chữ chip: lần mới nhất (phần tử đầu), nhiều lần thì thêm "+N lần khác". null khi chưa từng huỷ. */
export function cancelChipText(history: SalesItemCancelRecord[] | undefined | null): string | null {
  if (!history || history.length === 0) return null
  const h = history[0]
  const base = `Từng huỷ lệnh ${h.lenhCode} · ${fmtCancelDate(h.cancelledAt)} · ${h.reason}`
  return history.length > 1 ? `${base} · +${history.length - 1} lần khác` : base
}

/** Một dòng trong khối lịch sử: lệnh, ngày, số lượng, lý do, ghi chú Sếp (nếu có). */
export function cancelHistoryLine(h: SalesItemCancelRecord): string {
  const parts = [h.lenhCode, fmtCancelDate(h.cancelledAt), `SL ${h.quantity.toLocaleString('vi-VN')}`, `Lý do: ${h.reason || '—'}`]
  if (h.decisionNote && h.decisionNote.trim()) parts.push(`Ghi chú Sếp: ${h.decisionNote.trim()}`)
  return parts.join(' · ')
}
