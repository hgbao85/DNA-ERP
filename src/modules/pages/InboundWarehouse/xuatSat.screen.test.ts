// Màn "Xuất sắt": lệnh đang chờ nhập lại bảng cắt thì báo trước khi thủ kho xuất theo số cũ.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import XuatSatPage from './XuatSatPage'

const h = vi.hoisted(() => ({
  opened: null as unknown, mark: null as unknown, plan: [] as unknown[], fetchers: [] as (() => Promise<unknown>)[], topics: [] as string[][], get: vi.fn(),
}))

vi.mock('react', async (orig) => {
  const actual = await orig<typeof import('react')>()
  // State đầu tiên khởi tạo bằng null là lệnh đang mở.
  const useState = (init: unknown) => {
    const first = init === null && h.opened
    if (first) h.opened = null
    return actual.useState(first || init)
  }
  return { ...actual, useState, default: { ...actual, useState } }
})
vi.mock('../../../hooks/useFetch', () => ({
  useFetch: (fn: () => Promise<unknown>) => {
    h.fetchers.push(fn)
    const src = String(fn)
    const data = /getProductionInvoice\b/.test(src) ? h.mark : /getSteelIssuePlan\b/.test(src) ? { piId: '1', items: h.plan } : []
    return { data, isLoading: false, error: null, refetch: () => {} }
  },
}))
vi.mock('../../../services/production-invoices-api', () => ({ getProductionInvoice: h.get }))
vi.mock('../../../services/api', () => ({ getSkus: async () => [], getSteelIssuePlan: async () => [], getSteelIssuesForInvoice: async () => [] }))
vi.mock('../../../hooks/useMediaQuery', () => ({ useIsMobile: () => false }))
vi.mock('../../../realtime/hooks', () => ({ useRealtimeRefetch: (topics: string[]) => { h.topics.push(topics) } }))
vi.mock('./IssueSlipCart', () => ({ useIssueSlipCart: () => ({ add: () => {}, lines: [] }) }))
vi.mock('./SatTraVeChoXacNhan', () => ({ default: () => null }))

const NEXT = 'Số cây bên dưới theo bảng cắt cũ, sắp đổi. Nên chờ bảng mới rồi mới xuất.'
const MARK = { reason: 'Đơn thêm 10 bộ', at: '2026-12-29T01:00:00Z', source: 'IMPORT' }
const STEEL = {
  materialId: '7', materialCode: 'SAT-1', materialName: 'Sắt hộp', requiredBars: 10, bestStockLengthMm: 6000, issuedBarCount: 0,
  remainingToIssue: 10, pendingSlipBars: 0, physicalStockQty: 20, lengths: [], otherStock: [],
}
const render = () => {
  h.fetchers = []
  h.topics = []
  h.opened = { productionInvoiceId: '1', piCode: 'LENH-1', poCodes: [], products: ['GHE ×10'], active: true }
  return renderToStaticMarkup(createElement(XuatSatPage)).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ')
}

beforeEach(() => { h.mark = null; h.plan = [STEEL]; h.get.mockReset() })

describe('khung "Cần nhập lại bảng cắt"', () => {
  it('lệnh có dấu: hiện nhãn, lý do và lời khuyên chờ bảng mới', () => {
    h.mark = { piId: '1', cutReimport: MARK }
    const out = render()
    expect(out).toContain('Cần nhập lại bảng cắt')
    expect(out).toContain('Đơn thêm 10 bộ')
    expect(out).toContain(NEXT)
  })

  it('lệnh có dấu mà chưa có dòng sắt nào: không nói tới "số cây bên dưới"', () => {
    h.mark = { piId: '1', cutReimport: MARK }
    h.plan = []
    const out = render()
    expect(out).toContain('Đơn thêm 10 bộ')
    expect(out).not.toContain(NEXT)
  })

  it('lệnh không có dấu, chưa đọc được, hoặc số của lệnh trước: không hiện', () => {
    for (const mark of [{ piId: '1', cutReimport: null }, null, { piId: '2', cutReimport: MARK }]) {
      h.mark = mark
      expect(render()).not.toContain('Cần nhập lại bảng cắt')
    }
  })

  it('đọc đúng lệnh đang mở, gắn kèm mã lệnh, làm mới theo tin lệnh / phương án cắt', async () => {
    h.get.mockResolvedValue({ cutReimport: MARK })
    render()
    const results = await Promise.all(h.fetchers.map((fn) => fn().catch(() => null)))
    expect(h.get).toHaveBeenCalledWith('1')
    expect(results).toContainEqual({ piId: '1', cutReimport: MARK })
    expect(h.topics).toContainEqual(['production-invoices', 'cutting-proposals'])
  })
})
