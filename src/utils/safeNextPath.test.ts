import { describe, expect, it } from 'vitest'
import { safeNextPath } from './safeNextPath'

describe('safeNextPath - quay lại trang cũ sau khi đăng nhập', () => {
  it('giữ đường dẫn nội bộ (link tem QR)', () => {
    expect(safeNextPath('/floor?ws=abc123')).toBe('/floor?ws=abc123')
    expect(safeNextPath('/?m=production&p=nhap-san-luong')).toBe('/?m=production&p=nhap-san-luong')
  })

  it.each([
    [null], [undefined], [''], ['https://trang-la.vn'], ['//trang-la.vn/x'], ['/\\trang-la.vn'], ['floor?ws=1'],
  ])('%p -> về trang chính', (raw) => {
    expect(safeNextPath(raw)).toBe('/')
  })
})
