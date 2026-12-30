import { describe, expect, it } from 'vitest'
import { functionLines, statsAccessPayload, statsButtonLabel, statsLine, statsModalTitle } from './usersFunctionLines'

describe('cột Chức năng tách dòng', () => {
  it('chức năng, nhập thay và kho nằm 3 dòng riêng', () => {
    expect(functionLines({ main: ['Quản lý vật tư', 'Mua hàng'], stats: 'Phôi, Hàn', warehouse: 'Kho Phụ kiện' })).toEqual([
      'Quản lý vật tư, Mua hàng', 'Nhập thay: Phôi, Hàn', 'Kho Phụ kiện',
    ])
  })
  it('bỏ dòng không có', () => {
    expect(functionLines({ main: [], stats: 'Phôi', warehouse: null })).toEqual(['Nhập thay: Phôi'])
    expect(functionLines({ main: ['Sales'], stats: null, warehouse: null })).toEqual(['Sales'])
  })
  it('không có gì thì hiện dấu gạch', () => {
    expect(functionLines({ main: [], stats: null, warehouse: null })).toEqual(['—'])
  })
})

describe('xưởng của tài khoản thống kê', () => {
  it('dòng Nhập thay ghi rõ xưởng, chưa gắn thì ghi Mọi xưởng', () => {
    expect(statsLine('Phôi, Hàn', 'Xưởng Phú An')).toBe('Phôi, Hàn · Xưởng Phú An')
    expect(statsLine('Sơn', null)).toBe('Sơn · Mọi xưởng')
    expect(statsLine('', 'Xưởng Phú An')).toBeNull()
  })
  it('thống kê gửi tổ + xưởng; bỏ hết tổ thì bỏ luôn xưởng', () => {
    const base = { workshopByRole: false, stages: ['PHOI', 'HAN'], workshopId: '1' }
    expect(statsAccessPayload(base)).toEqual({ statsStages: ['PHOI', 'HAN'], workshopId: '1' })
    expect(statsAccessPayload({ ...base, workshopId: '' })).toEqual({ statsStages: ['PHOI', 'HAN'], workshopId: null })
    expect(statsAccessPayload({ ...base, stages: [] })).toEqual({ statsStages: [], workshopId: null })
  })
  it('công nhân chỉ gửi xưởng; QLSX / KCS chỉ gửi tổ', () => {
    expect(statsAccessPayload({ isFloorWorker: true, workshopByRole: false, stages: [], workshopId: '2' })).toEqual({ workshopId: '2' })
    expect(statsAccessPayload({ workshopByRole: true, stages: ['PHOI'], workshopId: '2' })).toEqual({ statsStages: ['PHOI'] })
  })
})

describe('nút và hộp theo loại tài khoản', () => {
  it('công nhân: Xưởng', () => {
    expect(statsButtonLabel(true)).toBe('Xưởng')
    expect(statsModalTitle(true)).toBe('Xưởng của công nhân')
  })
  it('tài khoản thường: Nhập thay', () => {
    expect(statsButtonLabel(false)).toBe('Nhập thay')
    expect(statsButtonLabel(undefined)).toBe('Nhập thay')
    expect(statsModalTitle(false)).toBe('Nhập sản lượng thay công nhân')
  })
})
