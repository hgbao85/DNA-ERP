import type { PackedTransfer } from '../../../services/order-cancellations-api'
import { box, esc, fmtQty, khoCheckboxes, openSlipPrint } from './slipPrintTemplate'

/**
 * In phiếu chuyển hàng ĐÃ ĐÓNG GÓI giữa 2 kho thành phẩm theo Mẫu 02-VT (22/12/2026) - cùng mẫu và cùng dãy số CK-<mã kho giao>-NNN
 * với phiếu chuyển kho. `target`: cửa sổ mở sẵn ngay lúc bấm khi phải tải phiếu trước rồi mới in.
 */
export function printPackedSlip(t: PackedTransfer, target?: Window | null): void {
  const xuatCho = [
    `${box(false)} Điểm đan: ..................`,
    `${box(false)} Tổ hàn`,
    `${box(false)} Tổ phôi`,
    `${box(false)} Sơn`,
    `${box(false)} Chuyền kiểm / đóng gói`,
    `${box(true)} Chuyển kho: <b>${esc(t.toWarehouseName)}</b>`,
    `${box(false)} Khác: ..........`,
  ].join(' &nbsp;')
  const spec = [t.wireName, t.cushionName].filter(Boolean).join(' · ')
  const received = t.status === 'CANCELLED' ? 'PHIẾU ĐÃ HUỶ' : t.status === 'RECEIVED' && t.qty < t.sentQty ? `Thực nhận ${fmtQty(t.qty)}` : ''
  openSlipPrint({
    formCode: 'Mẫu 02-VT (bổ sung IEA)',
    title: 'PHIẾU XUẤT KHO – CHUYỂN KHO',
    slipCode: t.slipCode,
    date: new Date(t.createdAt),
    infoRows: [
      ['Kho xuất', khoCheckboxes(t.fromWarehouseCode, t.fromWarehouseName), true],
      ['Xuất cho', xuatCho, true],
      ['Người nhận hàng', `.......................................................... &nbsp;Bộ phận: <b>${esc(t.toWarehouseName)}</b>`, true],
      ['Lệnh sản xuất – mã hàng', `LSX <b>${esc(t.targetLenhCode)}</b> &nbsp;Mã hàng: <b>${esc(t.factoryCode)}</b> &nbsp;(hàng đóng gói của lệnh đã huỷ ${esc(t.sourceLenhCode)})`, true],
      ...(t.note ? [['Ghi chú phiếu', esc(t.note), false] as [string, string, boolean]] : []),
    ],
    columns: [['Mã hàng', true], ['Tên hàng', true], ['Quy cách', false], ['ĐVT', true], ['SL yêu cầu', false], ['SL thực xuất', true], ['LSX', true], ['Ghi chú', false]],
    rows: [[esc(t.factoryCode), esc(t.productName), esc(spec), 'bộ', fmtQty(t.sentQty), fmtQty(t.sentQty), esc(t.targetLenhCode), esc(['Đã đóng gói', received].filter(Boolean).join(' - '))]],
    signers: ['Người lập phiếu', 'Người nhận hàng', 'Thủ kho', 'Duyệt'],
  }, target)
}
