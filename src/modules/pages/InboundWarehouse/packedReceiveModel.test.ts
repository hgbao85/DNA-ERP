import { describe, expect, it } from 'vitest'
import { packedReceiveError } from './packedReceiveModel'

const base = { raw: '4', sentQty: 4, photoCount: 1, reason: '' }
describe('packedReceiveError', () => {
  it('nhận đủ có ảnh: hợp lệ', () => expect(packedReceiveError(base)).toBeNull())
  it.each(['', '-1', '5', '1.5', 'abc'])('số "%s" không hợp lệ', raw => expect(packedReceiveError({ ...base, raw })).toBe('Số thực nhận phải từ 0 đến 4'))
  it('nhận > 0 phải có ảnh', () => expect(packedReceiveError({ ...base, photoCount: 0 })).toBe('Cần ảnh phiếu chuyển đã ký'))
  it('nhận thiếu / không nhận phải có lý do', () => {
    expect(packedReceiveError({ ...base, raw: '3' })).toContain('lý do')
    expect(packedReceiveError({ ...base, raw: '0', photoCount: 0 })).toContain('lý do')
  })
  it('không nhận bộ nào: có lý do là đủ, không cần ảnh', () => expect(packedReceiveError({ ...base, raw: '0', photoCount: 0, reason: 'sai màu' })).toBeNull())
})
