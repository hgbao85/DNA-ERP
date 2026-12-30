import { describe, expect, it } from 'vitest'
import type { BeUserProfile } from '../types/auth'
import { joinName, normalizeUser } from '../utils/normalizeUser'
import { mapBeToFe, splitName } from './users-mapper'

const be = (firstName: string, lastName: string) =>
  ({ id: 'u1', username: 'a', firstName, lastName, email: null, roles: ['WAREHOUSE_STAFF'] }) as unknown as BeUserProfile

describe('họ tên: Họ = lastName, Tên = firstName, hiện "Họ Tên"', () => {
  it('tách chữ cuối làm Tên, phần trước làm Họ', () => {
    expect(splitName('Nguyễn Văn A')).toEqual({ lastName: 'Nguyễn Văn', firstName: 'A' })
    expect(splitName('  Thống kê   Phước An ')).toEqual({ lastName: 'Thống kê Phước', firstName: 'An' })
  })
  it('một chữ: chỉ có Tên, không lưu trùng sang Họ', () => {
    expect(splitName('Nhàn')).toEqual({ lastName: '', firstName: 'Nhàn' })
    expect(splitName('')).toEqual({ lastName: '', firstName: '' })
  })
  it('lưu rồi đọc lại ra đúng tên đã nhập, ở danh sách lẫn tài khoản đang đăng nhập', () => {
    for (const name of ['Nguyễn Văn A', 'Thống kê Phước An', 'Nhàn']) {
      const { firstName, lastName } = splitName(name)
      expect(mapBeToFe(be(firstName, lastName)).name).toBe(name)
      expect(normalizeUser(be(firstName, lastName)).name).toBe(name)
    }
  })
  it('tài khoản cũ lưu trùng cả 2 ô thì hiện 1 lần', () => {
    expect(joinName('Nhàn', 'Nhàn')).toBe('Nhàn')
    expect(joinName('Kiều Linh', '')).toBe('Kiều Linh')
    expect(joinName(undefined, null)).toBe('')
  })
})
