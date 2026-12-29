/**
 * Cây lẻ kho Phôi: cây khác chiều dài chuẩn, gồm khúc thừa xưởng giữ lại để cắt tiếp (thống kê Phôi nhập tay).
 * Ai nhập / đếm lại được do BE quyết: `editableWarehouses`, `canCount`.
 */
import { http, withIdempotencyKey } from './core/http'

export interface BePhoiOffcutRow {
  warehouseId: string
  warehouseCode: string
  warehouseName: string
  materialId: string
  label: string
  stockLengthMm: number
  qty: number
  /** Đang giữ cho lệnh. */
  heldQty: number
  canCount: boolean
}

export interface BePhoiOffcuts {
  /** Kho người xem được nhập khúc thừa; rỗng = chỉ xem. */
  editableWarehouses: { id: string; code: string; name: string }[]
  /** Loại sắt để chọn khi nhập; rỗng khi chỉ xem. */
  steels: { id: string; label: string }[]
  rows: BePhoiOffcutRow[]
}

export interface PhoiOffcutLine {
  materialId: string
  /** Bội 50 mm. */
  stockLengthMm: number
  barCount: number
}

export async function getPhoiOffcuts(): Promise<BePhoiOffcuts> {
  return http.get<BePhoiOffcuts>('/phoi-offcuts')
}

/** `idempotencyKey` do màn giữ qua các lần bấm lại (useRetrySafeKey): mạng rớt rồi bấm lại thì không cộng hai lần. */
export async function addPhoiOffcuts(
  data: { warehouseId: string; lines: PhoiOffcutLine[]; note?: string }, idempotencyKey: string,
): Promise<{ saved: number }> {
  return http.post<{ saved: number }>('/phoi-offcuts', data, { headers: { 'Idempotency-Key': idempotencyKey } })
}

export async function countPhoiOffcut(data: {
  warehouseId: string; materialId: string; stockLengthMm: number; countedBarCount: number; expectedBarCount: number; note: string
}): Promise<void> {
  await http.post('/phoi-offcuts/count', data, withIdempotencyKey())
}
