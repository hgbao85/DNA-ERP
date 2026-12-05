import { describe, it, expect } from 'vitest'
import { countOtherWarehouseLenh } from './otherWarehouseLenh'

describe('countOtherWarehouseLenh', () => {
  it('không có scope (tổng kho) thì không nhắc gì', () => {
    expect(countOtherWarehouseLenh([{ productionInvoiceId: '1', warehouseCode: 'tp-2' }], null)).toEqual([])
  })

  it('đếm số lệnh (PI) khác nhau theo từng kho khác, bỏ kho đang làm và dòng chưa gắn kho', () => {
    const rows = [
      { productionInvoiceId: '79', warehouseCode: 'tp-2' },
      { productionInvoiceId: '79', warehouseCode: 'tp-2' }, // cùng lệnh, 2 SKU
      { productionInvoiceId: '80', warehouseCode: 'tp-2' },
      { productionInvoiceId: '81', warehouseCode: 'tp-3' },
      { productionInvoiceId: '82', warehouseCode: 'tp' },
      { productionInvoiceId: '83', warehouseCode: null },
      { productionInvoiceId: null, warehouseCode: 'tp-3' },
    ]
    expect(countOtherWarehouseLenh(rows, 'tp')).toEqual([
      { warehouseCode: 'tp-2', lenhCount: 2 },
      { warehouseCode: 'tp-3', lenhCount: 1 },
    ])
  })
})
