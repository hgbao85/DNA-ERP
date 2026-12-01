import { describe, expect, it } from 'vitest'
import { moduleToAdoptFromUrl } from './urlModuleSync'

const base = { canOpen: true }

describe('moduleToAdoptFromUrl', () => {
  it('bấm nút về: state đã null, URL còn m cũ chưa đổi -> giữ nguyên (không kéo lại phân hệ cũ)', () => {
    expect(
      moduleToAdoptFromUrl({ ...base, prevUrlModule: 'inbound_warehouse', urlModule: 'inbound_warehouse', activeModule: null }),
    ).toBeUndefined()
  })

  it('sau khi router.replace bỏ m -> giữ nguyên trang chọn phân hệ', () => {
    expect(moduleToAdoptFromUrl({ ...base, prevUrlModule: 'inbound_warehouse', urlModule: null, activeModule: null })).toBeUndefined()
  })

  it('bấm thẻ ở trang chọn: state đã đổi, URL chưa kịp có m -> giữ nguyên; URL bắt kịp -> trùng, giữ nguyên', () => {
    expect(moduleToAdoptFromUrl({ ...base, prevUrlModule: null, urlModule: null, activeModule: 'sales' })).toBeUndefined()
    expect(moduleToAdoptFromUrl({ ...base, prevUrlModule: null, urlModule: 'sales', activeModule: 'sales' })).toBeUndefined()
  })

  it('bấm thông báo (URL đổi m từ ngoài) -> Giám đốc mở đúng phân hệ đó', () => {
    expect(moduleToAdoptFromUrl({ ...base, prevUrlModule: 'sales', urlModule: 'boss', activeModule: 'sales' })).toBe('boss')
    expect(moduleToAdoptFromUrl({ ...base, prevUrlModule: null, urlModule: 'production', activeModule: null })).toBe('production')
  })

  it('tài khoản thường chỉ nhận đúng phân hệ mặc định của mình', () => {
    expect(moduleToAdoptFromUrl({ canOpen: true, prevUrlModule: null, urlModule: 'sales', activeModule: null })).toBe('sales')
    expect(moduleToAdoptFromUrl({ canOpen: false, prevUrlModule: 'sales', urlModule: 'boss', activeModule: 'sales' })).toBeUndefined()
  })

  it('01/12/2026: Sếp thuần gõ m=admin (canOpen=false) -> giữ nguyên, không mở Quản trị', () => {
    expect(moduleToAdoptFromUrl({ canOpen: false, prevUrlModule: null, urlModule: 'admin', activeModule: null })).toBeUndefined()
    expect(moduleToAdoptFromUrl({ canOpen: false, prevUrlModule: 'boss', urlModule: 'materials_manager', activeModule: 'boss' })).toBeUndefined()
  })

  it('Admin vào admin -> admin', () => {
    expect(moduleToAdoptFromUrl({ canOpen: true, prevUrlModule: null, urlModule: 'admin', activeModule: null })).toBe('admin')
  })
})
