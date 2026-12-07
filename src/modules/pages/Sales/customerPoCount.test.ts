import { describe, expect, it } from 'vitest'
import type { SalesOrder } from '../../../types/sales'
import { completedPoCount } from './customerPoCount'

type Item = { status: string; cancelledAt?: string | null }
const po = (items: Item[]) => ({ items }) as unknown as SalesOrder

describe('completedPoCount (V20)', () => {
  it('PO mà mọi dòng đều hoàn thành thì tính 1', () => {
    expect(completedPoCount([po([{ status: 'HOAN_THANH' }, { status: 'HOAN_THANH' }])])).toBe(1)
  })

  it('còn dòng chưa xong thì không tính', () => {
    expect(completedPoCount([po([{ status: 'HOAN_THANH' }, { status: 'DANG_SX' }])])).toBe(0)
  })

  it('dòng đã huỷ bị bỏ qua: các dòng còn lại xong thì tính', () => {
    expect(completedPoCount([po([{ status: 'HOAN_THANH' }, { status: 'DANG_SX', cancelledAt: '2026-12-01T00:00:00Z' }])])).toBe(1)
  })

  it('PO mọi dòng đều huỷ hoặc không có dòng thì không tính', () => {
    expect(completedPoCount([po([{ status: 'HOAN_THANH', cancelledAt: '2026-12-01T00:00:00Z' }]), po([])])).toBe(0)
  })
})
