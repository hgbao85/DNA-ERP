import { describe, expect, it } from 'vitest'
import { matchQuotaFilter, type QuotaRowStatus } from './quotaListFilter'

describe('matchQuotaFilter - lọc danh sách SKU ở màn định mức', () => {
  const all: QuotaRowStatus[] = ['approved', 'pending', 'rejected', 'canInput']

  it('Tất cả: mọi trạng thái', () => {
    expect(all.filter(s => matchQuotaFilter(s, 'all'))).toEqual(all)
  })

  it('Cần nhập / sửa: chờ nhập + bị từ chối (gồm đang sửa lại mã đã duyệt)', () => {
    expect(all.filter(s => matchQuotaFilter(s, 'todo'))).toEqual(['rejected', 'canInput'])
  })

  it('Chờ duyệt / Đã duyệt: đúng trạng thái đó', () => {
    expect(all.filter(s => matchQuotaFilter(s, 'pending'))).toEqual(['pending'])
    expect(all.filter(s => matchQuotaFilter(s, 'approved'))).toEqual(['approved'])
  })
})
