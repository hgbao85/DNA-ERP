import { describe, expect, it } from 'vitest'
import type { SupplierOrderItem } from '../../../services/supplier-orders-api'
import { groupOrderItems, groupTotalText } from './orderGroupTotals'

// Rà soát 23/12 lỗi 1: nhóm làm tròn theo kho nhận -> 1 vật tư 2 kho ra 2 dòng "Tổng", nhãn phải ghi kho.
// Trường mới `warehouseCode` chưa có trong type FE (dev-fe thêm) nên test gán qua kiểu rộng.
type WithWh = SupplierOrderItem & { warehouseCode?: string | null }
const item = (id: string, over: Partial<WithWh> = {}): SupplierOrderItem =>
  ({
    id, proposalId: 'p' + id, materialCode: 'M1', materialName: 'Đinh vít', unit: 'Cái', buyQty: 81.4, purchaseQty: 82, status: 'PENDING',
    receivedQty: 0, orderCode: 'L' + id, groupKey: 'M1||TP1', groupPurchaseQty: 82, roundUpQty: 0.6, warehouseCode: 'TP1', ...over,
  }) as SupplierOrderItem

describe('orderGroupTotals - lỗi 1: nhãn tổng theo kho', () => {
  const items = [
    item('1'),
    item('2', { groupKey: 'M1||TP2', groupPurchaseQty: 2396, purchaseQty: 2396, warehouseCode: 'TP2' }),
  ]
  const nameOf = (c: string) => (c === 'TP2' ? 'Kho thành phẩm 2' : c === 'TP1' ? 'Kho thành phẩm 1' : c)

  it('vật tư 2 kho trong 1 đơn: total mang warehouseCode, nhãn có tên kho', () => {
    const { totalAfter } = groupOrderItems(items)
    const t2 = totalAfter.get('2') as unknown as { warehouseCode?: string }
    const t1 = totalAfter.get('1') as unknown as { warehouseCode?: string }
    expect(t1.warehouseCode).toBe('TP1')
    expect(t2.warehouseCode).toBe('TP2')
    const text = (groupTotalText as unknown as (t: unknown, n?: (c: string) => string) => string)(totalAfter.get('2'), nameOf)
    expect(text).toBe('Tổng Đinh vít (Kho thành phẩm 2): 2.396 Cái (làm tròn lên +0,6)')
  })

  // không hồi quy: vật tư chỉ 1 kho thì nhãn giữ nguyên
  it('vật tư chỉ 1 kho: nhãn không có tên kho', () => {
    const { totalAfter } = groupOrderItems([item('1')])
    const t = totalAfter.get('1')!
    expect((t as unknown as { warehouseCode?: string }).warehouseCode ?? null).toBeNull()
    expect(groupTotalText(t)).toBe('Tổng Đinh vít: 82 Cái (làm tròn lên +0,6)')
  })
})
