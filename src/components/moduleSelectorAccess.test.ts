import { describe, it, expect } from 'vitest'
import { canOpenModule, isModuleAccessible } from './moduleSelectorAccess'

const boss = { role: 'BOSS' }
const bossMfg = { role: 'BOSS', mfgRole: 'PRODUCTION_MANAGER' }

describe('isModuleAccessible', () => {
  it('Giám đốc thấy boss + 5 phân hệ đã làm', () => {
    for (const id of ['boss', 'sales', 'production', 'purchasing', 'inbound_warehouse', 'production_plan']) {
      expect(isModuleAccessible(id, boss)).toBe(true)
    }
  })

  it('Giám đốc có mfgRole không vào boss, sales, purchasing, kho, kế hoạch; vẫn vào sản xuất', () => {
    expect(isModuleAccessible('boss', bossMfg)).toBe(false)
    expect(isModuleAccessible('sales', bossMfg)).toBe(false)
    expect(isModuleAccessible('purchasing', bossMfg)).toBe(false)
    expect(isModuleAccessible('inbound_warehouse', bossMfg)).toBe(false)
    expect(isModuleAccessible('production_plan', bossMfg)).toBe(false)
    expect(isModuleAccessible('production', bossMfg)).toBe(true)
  })

  it('Sales / thủ kho / KHSX / mua không vào boss và giữ luật cũ', () => {
    const sale = { role: 'EMPLOYEE', isSale: true }
    const kho = { role: 'WAREHOUSE_STAFF' }
    const khsx = { role: 'EMPLOYEE', isProductPlanner: true }
    const mua = { role: 'EMPLOYEE', isPurchaser: true }
    for (const u of [sale, kho, khsx, mua]) expect(isModuleAccessible('boss', u)).toBe(false)

    expect(isModuleAccessible('sales', sale)).toBe(true)
    expect(isModuleAccessible('purchasing', sale)).toBe(false)
    expect(isModuleAccessible('inbound_warehouse', sale)).toBe(false)

    expect(isModuleAccessible('inbound_warehouse', kho)).toBe(true)
    expect(isModuleAccessible('sales', kho)).toBe(false)
    expect(isModuleAccessible('production', kho)).toBe(false)

    expect(isModuleAccessible('production_plan', khsx)).toBe(true)
    expect(isModuleAccessible('inbound_warehouse', khsx)).toBe(false)

    expect(isModuleAccessible('purchasing', mua)).toBe(true)
    expect(isModuleAccessible('inbound_warehouse', mua)).toBe(false)
  })

  it('Người có mfgRole vào sản xuất nhưng không vào kho', () => {
    const tho = { role: 'EMPLOYEE', mfgRole: 'HAN' }
    expect(isModuleAccessible('production', tho)).toBe(true)
    expect(isModuleAccessible('inbound_warehouse', { role: 'WAREHOUSE_STAFF', mfgRole: 'HAN' })).toBe(false)
  })

  it('thẻ chưa làm luôn false, kể cả Giám đốc; user null không vào đâu', () => {
    for (const id of ['qc', 'shipping', 'ap_accounting', 'ar_accounting']) {
      expect(isModuleAccessible(id, boss)).toBe(false)
    }
    expect(isModuleAccessible('boss', null)).toBe(false)
    expect(isModuleAccessible('sales', undefined)).toBe(false)
  })
})

describe('canOpenModule (01/12/2026)', () => {
  it('Sếp thuần không mở được admin / materials_manager / weaving_coordination', () => {
    for (const id of ['admin', 'materials_manager', 'weaving_coordination']) expect(canOpenModule(id, boss)).toBe(false)
    expect(canOpenModule('sales', boss)).toBe(true)
    expect(canOpenModule(null, boss)).toBe(false)
  })

  it('Sếp kiêm Sales mở được sales; Admin mở admin; thợ thường chỉ mở phân hệ mặc định', () => {
    expect(canOpenModule('sales', { role: 'BOSS', isSale: true })).toBe(true)
    expect(canOpenModule('admin', { role: 'ADMIN' })).toBe(true)
    expect(canOpenModule('materials_manager', { role: 'EMPLOYEE', isMaterialsManager: true })).toBe(true)
    expect(canOpenModule('admin', { role: 'EMPLOYEE', isSale: true })).toBe(false)
  })

  it('Quản lý vật tư / Điều phối đan gõ ?m=inbound_warehouse không mở', () => {
    expect(canOpenModule('inbound_warehouse', { role: 'EMPLOYEE', isMaterialsManager: true })).toBe(false)
    expect(canOpenModule('inbound_warehouse', { role: 'EMPLOYEE', isWeavingCoordinator: true })).toBe(false)
    expect(canOpenModule('inbound_warehouse', { role: 'WAREHOUSE_STAFF' })).toBe(true)
  })
})

describe('canOpenModule - Admin tạo đơn / lệnh SX hộ (22/12/2026)', () => {
  const admin = { role: 'ADMIN' }

  it('MỚI: Admin mở được sales (Kinh doanh) và production_plan (Kế hoạch SX)', () => {
    expect(canOpenModule('sales', admin)).toBe(true)
    expect(canOpenModule('production_plan', admin)).toBe(true)
  })

  it('KHÔNG ĐỔI: Admin vẫn mở admin, vẫn không mở các phân hệ khác', () => {
    expect(canOpenModule('admin', admin)).toBe(true)
    for (const id of ['production', 'purchasing', 'inbound_warehouse', 'boss', 'materials_manager', 'weaving_coordination']) {
      expect(canOpenModule(id, admin)).toBe(false)
    }
  })

  it('KHÔNG ĐỔI: Giám đốc thuần không mở admin nhưng mở sales', () => {
    const director = { role: 'BOSS', mfgRole: null }
    expect(canOpenModule('admin', director)).toBe(false)
    expect(canOpenModule('sales', director)).toBe(true)
  })

  it('KHÔNG ĐỔI: KHSX không mở sales; Kinh doanh không mở production_plan', () => {
    expect(canOpenModule('sales', { role: 'EMPLOYEE', isProductPlanner: true })).toBe(false)
    expect(canOpenModule('production_plan', { role: 'EMPLOYEE', isSale: true })).toBe(false)
  })

  it('KHÔNG ĐỔI: isModuleAccessible với Admin vẫn false ở mọi phân hệ (trang chọn thẻ cũ)', () => {
    for (const id of ['boss', 'sales', 'production', 'purchasing', 'inbound_warehouse', 'production_plan', 'admin']) {
      expect(isModuleAccessible(id, admin)).toBe(false)
    }
  })
})
