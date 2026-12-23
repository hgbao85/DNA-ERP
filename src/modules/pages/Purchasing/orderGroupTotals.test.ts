import { describe, expect, it } from 'vitest'
import type { SupplierOrderItem } from '../../../services/supplier-orders-api'
import { groupOrderItems, groupTotalText, roundUpNoteText } from './orderGroupTotals'

const item = (id: string, over: Partial<SupplierOrderItem> = {}): SupplierOrderItem => ({
  id, proposalId: 'p' + id, materialCode: 'M1', materialName: 'Đinh vít', unit: 'Cái', buyQty: 0.4, purchaseQty: 0.4, status: 'PENDING',
  receivedQty: 0, orderCode: 'L' + id, groupKey: 'M1||', groupPurchaseQty: 2, roundUpQty: 0, ...over,
})

describe('groupOrderItems', () => {
  it('nhóm 3 dòng: dòng tổng đặt sau dòng cuối, ghi số đã làm tròn và phần chênh', () => {
    const items = [item('1'), item('2'), item('3', { purchaseQty: 1.2, roundUpQty: 0.8 })]
    const { ordered, totalAfter } = groupOrderItems(items)
    expect(ordered.map((i) => i.id)).toEqual(['1', '2', '3'])
    const t = totalAfter.get('3')!
    expect(t.total).toBe(2)
    expect(t.roundUpQty).toBe(0.8)
    expect(groupTotalText(t)).toBe('Tổng Đinh vít: 2 Cái (làm tròn lên +0,8)')
    expect(roundUpNoteText(items[2])).toBe('làm tròn lên +0,8')
    expect(roundUpNoteText(items[0])).toBeNull()
  })

  it('ví dụ 1.054 Cái làm tròn lên +0,43', () => {
    const { totalAfter } = groupOrderItems([
      item('1', { purchaseQty: 500, groupPurchaseQty: 1054 }),
      item('2', { purchaseQty: 553.57, groupPurchaseQty: 1054, roundUpQty: 0.43 }),
    ])
    expect(groupTotalText(totalAfter.get('2')!)).toBe('Tổng Đinh vít: 1.054 Cái (làm tròn lên +0,43)')
  })

  it('1 dòng không làm tròn thì không có dòng tổng; 1 dòng có chênh thì có', () => {
    expect(groupOrderItems([item('1')]).totalAfter.size).toBe(0)
    expect(groupOrderItems([item('1', { roundUpQty: 0.6, purchaseQty: 1 })]).totalAfter.size).toBe(1)
  })

  it('gom các dòng cùng nhóm đứng cạnh nhau, nhóm khác giữ thứ tự xuất hiện', () => {
    const { ordered } = groupOrderItems([
      item('1', { groupKey: 'A' }), item('2', { groupKey: 'B' }), item('3', { groupKey: 'A' }),
    ])
    expect(ordered.map((i) => i.id)).toEqual(['1', '3', '2'])
  })

  it('BE cũ thiếu groupKey: không dòng tổng, giữ thứ tự', () => {
    const { ordered, totalAfter } = groupOrderItems([
      item('1', { groupKey: undefined }), item('2', { groupKey: undefined }),
    ])
    expect(ordered.map((i) => i.id)).toEqual(['1', '2'])
    expect(totalAfter.size).toBe(0)
  })
})
