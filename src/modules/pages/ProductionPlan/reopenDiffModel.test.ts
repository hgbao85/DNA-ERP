import { describe, it, expect } from 'vitest'
import { diffKind, fmtDiffQty, diffSections, diffEmptyText, DIFF_EMPTY_TEXT } from './reopenDiffModel'
import type { ReopenDiffLine } from '../../../types/sku'

const line = (o: Partial<ReopenDiffLine>): ReopenDiffLine => ({
  branch: 'DETAIL', group: 'Bao bì', item: 'X', unit: null, oldQty: 1, newQty: 2, ...o,
})

describe('diffKind', () => {
  it('thêm / bỏ / đổi số', () => {
    expect(diffKind({ oldQty: null, newQty: 2 })).toBe('add')
    expect(diffKind({ oldQty: 2, newQty: null })).toBe('remove')
    expect(diffKind({ oldQty: 1, newQty: 2 })).toBe('change')
  })
})

describe('fmtDiffQty', () => {
  it('null -> gạch', () => expect(fmtDiffQty(null, 'Kg')).toBe('—'))
  it('số kiểu Việt kèm đơn vị, không tách dòng', () => {
    expect(fmtDiffQty(1318.2, 'Kg')).toBe('1.318,2 Kg')
    expect(fmtDiffQty(2, null)).toBe('2')
    expect(fmtDiffQty(0, 'Cái')).toBe('0 Cái')
  })
})

describe('diffSections', () => {
  const lines = [line({ branch: 'DETAIL' }), line({ branch: 'MANH', item: 'M' }), line({ branch: 'DETAIL', item: 'Y' })]
  it('tách mảnh trước, chi tiết sau', () => {
    const s = diffSections(lines)
    expect(s.map(x => x.branch)).toEqual(['MANH', 'DETAIL'])
    expect(s[1].lines).toHaveLength(2)
  })
  it('chỉ giữ 1 nhánh', () => {
    expect(diffSections(lines, 'MANH').map(x => x.branch)).toEqual(['MANH'])
  })
  it('rỗng -> không có phần nào', () => {
    expect(diffSections([])).toEqual([])
    expect(diffSections([line({ branch: 'DETAIL' })], 'MANH')).toEqual([])
  })
})

describe('câu khi không có dòng đổi', () => {
  it('xem 1 nhánh thì nói rõ nhánh đó (nhánh kia có thể có đổi); xem cả SKU thì câu chung', () => {
    expect(diffEmptyText('MANH')).toBe('Định mức mảnh của bản sửa chưa đổi số nào so với bản đang dùng')
    expect(diffEmptyText('DETAIL')).toBe('Định mức chi tiết của bản sửa chưa đổi số nào so với bản đang dùng')
    expect(diffEmptyText()).toBe(DIFF_EMPTY_TEXT)
  })
})
