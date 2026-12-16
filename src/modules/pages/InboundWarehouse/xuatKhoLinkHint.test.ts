import { describe, expect, it } from 'vitest'
import { xuatKhoLinkHint } from './xuatKhoLinkHint'

// M13: tin "cần chuyển hàng" mang tham số kho; màn Xuất theo đơn hàng nhắc khi đang làm ở kho khác.
describe('M13 xuatKhoLinkHint', () => {
  it('tin cũ không có kho: không nhắc', () => {
    expect(xuatKhoLinkHint(null, 'a', ['a', 'b'])).toEqual({ kind: 'none' })
    expect(xuatKhoLinkHint('', 'a', ['a'])).toEqual({ kind: 'none' })
  })
  it('đang làm đúng kho của tin: không nhắc', () => {
    expect(xuatKhoLinkHint('a', 'a', ['a', 'b'])).toEqual({ kind: 'none' })
  })
  it('giữ kho đó nhưng đang làm kho khác: gợi ý đổi kho', () => {
    expect(xuatKhoLinkHint('b', 'a', ['a', 'b'])).toEqual({ kind: 'switch', code: 'b' })
  })
  it('không giữ kho đó: báo không có quyền', () => {
    expect(xuatKhoLinkHint('c', 'a', ['a', 'b'])).toEqual({ kind: 'no-access', code: 'c' })
    expect(xuatKhoLinkHint('b', 'a', null)).toEqual({ kind: 'no-access', code: 'b' })
  })
})
