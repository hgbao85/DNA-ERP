// H4 + E14 (26/12/2026): nút "Tạo lại" gửi đúng SKU, lệnh đã huỷ có nút làm bù.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { findAll, renderEl, textOf } from '../../../../utils/reactTree.testutil'
import ProductionInvoicesPage from './ProductionInvoicesPage'

const h = vi.hoisted(() => ({ states: [] as unknown[], retry: vi.fn(async () => ({})) }))

vi.mock('react', async (orig) => {
  const actual = await orig<typeof import('react')>()
  const useState = (init: unknown) => [h.states.length ? h.states.shift() : init, () => {}]
  return { ...actual, useState, default: { ...actual, useState } }
})
vi.mock('../../../../services/api', () => ({ getProductionInvoices: vi.fn(), recomputeNonSteelPurchase: h.retry }))
vi.mock('../shared/AdminReadOnlyList', () => ({ default: () => null }))

const item = (id: string, status: string, productionOrderId: string | null, cancelledAt: string | null = null) =>
  ({ id, productionOrderId, cancelledAt, prodApproval: { status } })

function cell(status: string, items: unknown[]) {
  const column = findAll(ProductionInvoicesPage(), (n) => n.key === 'nonSteelPurchase')[0]
  const el = column.render({ id: '9', code: 'PI-9', status, items })
  return typeof el.type === 'function' ? renderEl(el) : el
}
const press = (tree: unknown) => findAll(tree, (n) => n.type === 'button')[0].props.onClick({ stopPropagation: () => {} })

beforeEach(() => { h.states = []; h.retry.mockClear() })

describe('Lệnh sản xuất: nút tạo lại', () => {
  it('ưu tiên SKU đã duyệt chưa có lệnh sản xuất, bỏ SKU đã huỷ', () => {
    press(cell('PRODUCING', [item('1', 'APPROVED', '100'), item('2', 'APPROVED', null, '2026-12-01'), item('3', 'APPROVED', null)]))
    expect(h.retry).toHaveBeenCalledWith('9', '3')
  })

  it('mọi SKU đã có lệnh thì gửi SKU đã có lệnh', () => {
    press(cell('PRODUCING', [item('1', 'WAITING_BOSS', null), item('2', 'APPROVED', '100')]))
    expect(h.retry).toHaveBeenCalledWith('9', '2')
  })

  it('lệnh đã huỷ: có nút "Đóng nốt dòng mua", gửi SKU đầu tiên', () => {
    const tree = cell('CANCELLED', [item('5', 'REJECTED', null, '2026-12-01'), item('6', 'APPROVED', '100')])
    expect(textOf(tree)).toContain('Đóng nốt dòng mua')
    press(tree)
    expect(h.retry).toHaveBeenCalledWith('9', '5')
  })

  it('lệnh đã huỷ, bấm xong ghi "Đã đóng"', () => {
    h.states = [false, { ok: true, text: 'Đã đóng' }]
    expect(textOf(cell('CANCELLED', [item('5', 'APPROVED', '100')]))).toContain('Đã đóng')
  })
})

describe('Lệnh sản xuất: bộ lọc', () => {
  it('G4: có bộ lọc "Đã huỷ" và chỉ lấy lệnh đã huỷ', () => {
    const config = findAll(ProductionInvoicesPage(), (n) => Array.isArray(n.filters))[0]
    const filter = config.filters.find((f: { label: string }) => f.label === 'Đã huỷ')
    expect(filter).toBeDefined()
    expect([{ status: 'CANCELLED' }, { status: 'DONE' }].filter(filter.predicate)).toEqual([{ status: 'CANCELLED' }])
  })
})
