import { describe, expect, it } from 'vitest'
import { canReceiveSteel, defaultSteelWorkshopId, digitsOnly, receiveConfirm, receiveCountOf } from './steelReceiveModel'

describe('canReceiveSteel', () => {
  it('chỉ tổ Phôi hoặc Admin', () => {
    expect(canReceiveSteel({ statsStages: ['PHOI', 'HAN'] })).toBe(true)
    expect(canReceiveSteel({ role: 'ADMIN', statsStages: [] })).toBe(true)
    expect(canReceiveSteel({ statsStages: ['HAN', 'SON'] })).toBe(false)
    expect(canReceiveSteel({ role: 'WAREHOUSE_STAFF' })).toBe(false)
    expect(canReceiveSteel(null)).toBe(false)
  })
})

describe('receiveCountOf', () => {
  it('trống hoặc 0: chưa gửi được', () => {
    expect(receiveCountOf('', 10)).toMatchObject({ count: null, verdict: { kind: 'empty' } })
    expect(receiveCountOf('0', 10)).toMatchObject({ count: null, verdict: { kind: 'zero' } })
  })
  it('có số: gửi đúng số đã gõ', () => {
    expect(receiveCountOf('10', 10)).toMatchObject({ count: 10, verdict: { kind: 'exact' } })
    expect(receiveCountOf('8', 10)).toMatchObject({ count: 8, verdict: { kind: 'short' } })
    expect(receiveCountOf('12', 10)).toMatchObject({ count: 12, verdict: { kind: 'over' } })
  })
})

describe('digitsOnly', () => {
  it('bỏ ký tự lạ, cắt 5 chữ số', () => {
    expect(digitsOnly('1a2-3')).toBe('123')
    expect(digitsOnly('1234567')).toBe('12345')
  })
})

describe('receiveConfirm', () => {
  it('trống hoặc bằng số xuất: đúng số, không cảnh báo', () => {
    expect(receiveConfirm(10, 10)).toMatchObject({ count: 10, diff: 0, warn: false })
    expect(receiveConfirm(10, 10).warn).toBe(false)
  })
  it('thiếu / thừa: cảnh báo', () => {
    const s = receiveConfirm(8, 10)
    expect(s).toMatchObject({ count: 8, diff: -2, warn: true })
    expect(s.text).toContain('thiếu 2')
    expect(receiveConfirm(12, 10).text).toContain('thừa 2')
  })
})

describe('defaultSteelWorkshopId', () => {
  it('chỉ chọn sẵn khi có đúng 1 xưởng', () => {
    expect(defaultSteelWorkshopId([{ id: '3' }])).toBe('3')
    expect(defaultSteelWorkshopId([{ id: '3' }, { id: '4' }])).toBeNull()
    expect(defaultSteelWorkshopId(null)).toBeNull()
  })
})
