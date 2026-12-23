import { describe, expect, it } from 'vitest'
import { moduleToOpenForUser } from './moduleOnUserChange'

describe('moduleToOpenForUser (22/12/2026)', () => {
  it('cùng tài khoản, phân hệ đang mở vẫn mở được: giữ (F5 ở Kế hoạch SX)', () => {
    expect(moduleToOpenForUser({ activeModule: 'production_plan', sameUser: true, canOpenActive: true, defaultModule: 'admin' })).toBe('production_plan')
  })

  it('đổi sang tài khoản khác: về phân hệ mặc định', () => {
    expect(moduleToOpenForUser({ activeModule: 'production_plan', sameUser: false, canOpenActive: true, defaultModule: 'admin' })).toBe('admin')
  })

  it('phân hệ đang mở không còn mở được: về mặc định', () => {
    expect(moduleToOpenForUser({ activeModule: 'purchasing', sameUser: true, canOpenActive: false, defaultModule: 'admin' })).toBe('admin')
  })

  it('chưa có phân hệ nào đang mở: về mặc định', () => {
    expect(moduleToOpenForUser({ activeModule: null, sameUser: true, canOpenActive: false, defaultModule: 'sales' })).toBe('sales')
  })

  it('không có phân hệ mặc định: null', () => {
    expect(moduleToOpenForUser({ activeModule: null, sameUser: true, canOpenActive: false, defaultModule: null })).toBeNull()
  })
})
