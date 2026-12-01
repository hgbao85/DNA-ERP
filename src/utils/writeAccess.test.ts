import { describe, expect, it } from 'vitest'
import { canWritePlanning, canWritePurchasing, canWriteSales, canWriteWarehouse, isViewOnlyDirector } from './writeAccess'

const boss = { role: 'BOSS' }

describe('writeAccess', () => {
  it('Sếp thuần: chỉ xem, không ghi được ở đâu', () => {
    expect(isViewOnlyDirector(boss)).toBe(true)
    expect(canWriteSales(boss)).toBe(false)
    expect(canWritePurchasing(boss)).toBe(false)
    expect(canWritePlanning(boss)).toBe(false)
    expect(canWriteWarehouse(boss)).toBe(false)
  })

  it('Sếp kiêm vai nào thì giữ quyền vai đó và không còn là Sếp thuần', () => {
    expect(isViewOnlyDirector({ ...boss, isProductPlanner: true })).toBe(false)
    expect(canWritePlanning({ ...boss, isProductPlanner: true })).toBe(true)
    expect(canWriteSales({ ...boss, isSale: true })).toBe(true)
    expect(canWritePurchasing({ ...boss, isPurchaser: true })).toBe(true)
    expect(canWriteWarehouse({ ...boss, warehouseScope: 'FG' })).toBe(true)
    expect(isViewOnlyDirector({ ...boss, mfgRole: 'PRODUCTION_MANAGER' })).toBe(false)
    expect(isViewOnlyDirector({ ...boss, isMaterialsManager: true })).toBe(false)
  })

  it('thủ kho, Admin, rỗng', () => {
    expect(canWriteWarehouse({ role: 'WAREHOUSE_STAFF' })).toBe(true)
    for (const f of [canWriteSales, canWritePurchasing, canWritePlanning, canWriteWarehouse]) {
      expect(f({ role: 'ADMIN' })).toBe(true)
      expect(f(null)).toBe(false)
    }
    expect(isViewOnlyDirector({ role: 'ADMIN' })).toBe(false)
    expect(isViewOnlyDirector(null)).toBe(false)
  })
})
