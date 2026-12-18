import { describe, expect, it } from 'vitest'
import type { BeAccessoryIssuePlanItem } from '../../../services/accessory-issues-api'
import { accessoryIssuableQty, accessoryItemsToOrders } from './accessoryIssueModel'

const item = (over: Partial<BeAccessoryIssuePlanItem>): BeAccessoryIssuePlanItem => ({
  productionOrderId: '1', poNumber: 'PO-1-1', salesOrderCode: 'DH-01', productName: 'Bàn gỗ',
  materialId: '30', materialCode: 'OC-01', materialName: 'Ốc vít M6', materialUnit: 'con',
  materialWarehouseCode: 'vat-tu-tp', fromWoodPiece: false,
  requiredQty: 40, issuedQty: 12, remainingToIssue: 28, availableQty: 100, ...over,
})

describe('accessoryIssuableQty', () => {
  it('lấy số nhỏ hơn giữa định mức còn lại và tồn khả dụng', () => {
    expect(accessoryIssuableQty({ remainingToIssue: 28, availableQty: 100 })).toBe(28)
    expect(accessoryIssuableQty({ remainingToIssue: 28, availableQty: 5 })).toBe(5)
  })
  it('chưa gán kho (null) hoặc âm -> 0', () => {
    expect(accessoryIssuableQty({ remainingToIssue: 28, availableQty: null })).toBe(0)
    expect(accessoryIssuableQty({ remainingToIssue: 3, availableQty: -2 })).toBe(0)
  })
})

describe('accessoryItemsToOrders', () => {
  const summaries = [
    { id: '1', poNumber: 'PO-1-1', salesOrderCode: 'DH-01', piCode: 'PI-1' },
    { id: '2', poNumber: 'PO-2-1', salesOrderCode: null, piCode: 'PI-2' },
    { id: '3', poNumber: 'PO-3-1', salesOrderCode: 'DH-03', piCode: 'PI-3' },
  ]

  it('gom theo lệnh, chỉ dòng của kho thủ kho, mã đơn có tiền tố pk:, đánh dấu dòng mảnh gỗ', () => {
    const orders = accessoryItemsToOrders(summaries, [
      item({}),
      item({ materialId: '50', materialCode: 'GO-01', materialName: 'Gỗ thông', materialUnit: 'm3', fromWoodPiece: true, requiredQty: 10, issuedQty: 0, remainingToIssue: 10, availableQty: 4 }),
      item({ productionOrderId: '2', materialWarehouseCode: 'thanh-pham' }), // kho khác -> bỏ
      item({ productionOrderId: '3', materialId: '31' }),
    ], 'vat-tu-tp', 'T')
    expect(orders.map(o => o.id)).toEqual(['pk:1', 'pk:3'])
    expect(orders[0]).toMatchObject({ kind: 'accessory', productionOrderId: '1', poNumber: 'DH-01', piCode: 'PI-1', skuName: 'Bàn gỗ', date: 'T' })
    expect(orders[0].lines).toEqual([
      { id: '30', materialName: 'OC-01 — Ốc vít M6', unit: 'con', plannedQty: 40, availableQty: 28, confirmedQty: 12, inputQty: '', pendingSlipQty: 0 },
      { id: '50', materialName: 'GO-01 — Gỗ thông (mảnh gỗ)', unit: 'm3', plannedQty: 10, availableQty: 4, confirmedQty: 0, inputQty: '', pendingSlipQty: 0 },
    ])
  })

  it('lệnh chưa có mã đơn hàng hiện —', () => {
    const orders = accessoryItemsToOrders(summaries, [item({ productionOrderId: '2' })], 'vat-tu-tp')
    expect(orders[0].poNumber).toBe('—')
  })
})
