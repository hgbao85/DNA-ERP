import { describe, expect, it } from 'vitest'
import { safeNextPath } from './safeNextPath'

describe('safeNextPath - quay lại trang cũ sau khi đăng nhập', () => {
  it('giữ đường dẫn nội bộ (link tem QR)', () => {
    expect(safeNextPath('/floor?ws=abc123')).toBe('/floor?ws=abc123')
    expect(safeNextPath('/floor?ws=1')).toBe('/floor?ws=1')
    expect(safeNextPath('/?m=production&p=nhap-san-luong')).toBe('/?m=production&p=nhap-san-luong')
  })

  it.each([
    [null], [undefined], [''], ['https://trang-la.vn'], ['http://evil.com'], ['javascript:alert(1)'],
    ['//trang-la.vn/x'], ['//evil.com'], ['/\\trang-la.vn'], ['/\\evil.com'],
    ['/\t/evil.com'], ['/\n/evil.com'], ['/\r/evil.com'], ['/\u007f/evil.com'], ['floor?ws=1'],
  ])('%j -> về trang chính', (raw) => {
    expect(safeNextPath(raw)).toBe('/')
  })
})
