import { describe, expect, it } from 'vitest'
import type { BeProductionBatch } from '../../../services/production-batches-api'
import { groupQcDoneBatches, khoFrameSubtitle, lenhPoText, maLenhText } from './khoKhungModel'

const lenhOf = (c: string) => ({ 'PI-2026-001': 'PBA-1', 'PI-2026-002': 'PBD-1' } as Record<string, string>)[c] ?? c

const b = (p: Partial<BeProductionBatch>): BeProductionBatch => ({
  id: 'x', productionOrderId: 'o1', poNumber: 'n', salesOrderCode: 'PB-DH-A', piCode: 'PI-2026-001', stage: 'HAN',
  pieceId: 'p1', pieceCode: 'M1', pieceName: 'Mảnh 1', reportedQty: 10, status: 'QC_DONE', reportedAt: '', reportedById: '', reworkOfId: null, ...p,
})
const plans = { o1: { productName: 'PB Ghế thử 1' }, o2: { productName: 'PB Ghế thử 1' } }

describe('khoKhungModel (01/12/2026)', () => {
  it('cùng sản phẩm, khác lệnh -> 2 nhóm, mỗi nhóm giữ đúng lệnh / PO / tổng / số loại mảnh', () => {
    const g = groupQcDoneBatches([
      b({ productionOrderId: 'o1', pieceId: 'p1', reportedQty: 30 }),
      b({ productionOrderId: 'o1', pieceId: 'p2', pieceCode: 'M2', reportedQty: 16 }),
      b({ productionOrderId: 'o2', piCode: 'PI-2026-002', salesOrderCode: 'PB-DH-B', pieceId: 'p1', reportedQty: 10 }),
    ], plans)
    expect(g).toHaveLength(2)
    expect(g[0]).toMatchObject({ piCode: 'PI-2026-001', salesOrderCode: 'PB-DH-A', tong: 46 })
    expect(g[0].manhs).toHaveLength(2)
    expect(g[1]).toMatchObject({ piCode: 'PI-2026-002', salesOrderCode: 'PB-DH-B', tong: 10 })
    expect(g[1].manhs).toHaveLength(1)
    expect(khoFrameSubtitle(g[0], lenhOf)).toBe('Lệnh PBA-1 · PO PB-DH-A · 2 loại mảnh')
    expect(khoFrameSubtitle(g[1], lenhOf)).toBe('Lệnh PBD-1 · PO PB-DH-B · 1 loại mảnh')
  })

  it('cùng lệnh khác PO thì nhãn phân biệt nhờ PO', () => {
    const g = groupQcDoneBatches([
      b({ productionOrderId: 'o1', salesOrderCode: 'PO-A' }),
      b({ productionOrderId: 'o2', salesOrderCode: 'PO-B' }),
    ], plans)
    expect(lenhPoText(g[0], lenhOf)).toBe('Lệnh PBA-1 · PO PO-A')
    expect(lenhPoText(g[1], lenhOf)).toBe('Lệnh PBA-1 · PO PO-B')
  })

  it('thiếu lệnh -> "Chưa gắn lệnh"; thiếu PO -> bỏ đoạn PO', () => {
    expect(lenhPoText({ piCode: null, salesOrderCode: 'PO-A' }, lenhOf)).toBe('Chưa gắn lệnh · PO PO-A')
    expect(lenhPoText({ piCode: 'PI-2026-001', salesOrderCode: null }, lenhOf)).toBe('Lệnh PBA-1')
  })

  it('lệnh gộp nhiều mã PI đổi từng mã', () => {
    expect(maLenhText('PI-2026-001, PI-2026-002', lenhOf)).toBe('PBA-1, PBD-1')
  })

  it('chỉ lô QC_DONE được tính', () => {
    const g = groupQcDoneBatches([b({ status: 'AWAITING_QC' }), b({ status: 'OPEN' }), b({ reportedQty: 5 })], plans)
    expect(g).toHaveLength(1)
    expect(g[0].tong).toBe(5)
  })

  it('thứ tự: cùng tên xếp theo lệnh rồi PO, ổn định', () => {
    const rows = [
      b({ productionOrderId: 'o2', piCode: 'PI-2026-002', salesOrderCode: 'A' }),
      b({ productionOrderId: 'o1', piCode: 'PI-2026-001', salesOrderCode: 'B' }),
    ]
    expect(groupQcDoneBatches(rows, plans).map(x => x.productionOrderId)).toEqual(['o1', 'o2'])
    expect(groupQcDoneBatches([...rows].reverse(), plans).map(x => x.productionOrderId)).toEqual(['o1', 'o2'])
  })

  it('thiếu plan -> "Không xác định được sản phẩm"', () => {
    expect(groupQcDoneBatches([b({ productionOrderId: 'o9' })], plans)[0].productName).toBe('Không xác định được sản phẩm')
  })
})
