import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// 26/12/2026 (lỗi E15): lỗi tải / đang tải không được hiện thành "không có gì" hay số 0.

type Res = { data: unknown; isLoading: boolean; error: string | null; refetch: () => void }
const res = (data: unknown, over: Partial<Res> = {}): Res => ({ data, isLoading: false, error: null, refetch: () => {}, ...over })
const loading = res(null, { isLoading: true })
const failed = res(null, { error: 'mất mạng' })

const m = vi.hoisted(() => ({
  materials: null as unknown,
  orders: null as unknown,
  inspection: {} as Record<string, unknown>,
}))

vi.mock('../../../hooks/useFetch', () => ({
  useFetch: (fn: () => unknown) => (String(fn).includes('getSupplierOrders') ? m.orders : m.materials),
}))
vi.mock('../../../services/api', () => ({ getMaterials: function getMaterials() {}, uploadDocument: vi.fn(), getSuppliers: vi.fn() }))
vi.mock('../../../services/supplier-orders-api', () => ({ getSupplierOrders: vi.fn(), printSupplierOrder: vi.fn() }))
vi.mock('../../../context/InspectionContext', () => ({
  useInspection: () => m.inspection,
  itemStatusLabel: () => ({ label: '' }),
  wasActuallyPurchased: () => false,
  PROPOSAL_STATUS_LABELS: {},
}))
vi.mock('../../../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 1, role: 'PURCHASING' }, token: 't' }) }))
vi.mock('../../../hooks/useMediaQuery', () => ({ useIsMobile: () => false, useIsCompact: () => false }))
vi.mock('../../../hooks/useWarehouseName', () => ({ useWarehouseName: () => (c: string) => c }))
vi.mock('../../../realtime/hooks', () => ({ useRealtimeRefetch: () => {} }))

import DonDatHangPage from './DonDatHangPage'
import LenhMuaNCCPage from './LenhMuaNCCPage'

const ready = { proposals: [], proposalsReady: true, proposalsError: null, reloadProposals: () => {} }
const html = (page: React.ComponentType) => renderToStaticMarkup(createElement(page))

beforeEach(() => {
  m.materials = res([])
  m.orders = res([])
  m.inspection = { ...ready }
})

describe('Đơn đặt hàng', () => {
  it('tải xong, rỗng thật: hiện câu rỗng và số 0', () => {
    const out = html(DonDatHangPage)
    expect(out).toContain('Không có vật tư nào chờ vào đơn')
    expect(out).toContain('Vật tư chờ vào đơn (0)')
  })

  it('đề xuất mua đang tải: hiện đang tải, không câu rỗng, không số 0', () => {
    m.inspection = { ...ready, proposalsReady: false }
    const out = html(DonDatHangPage)
    expect(out).toContain('Đang tải')
    expect(out).not.toContain('Không có vật tư nào chờ vào đơn')
    // Tab "Đơn của tôi" đã có dữ liệu đơn nên vẫn được ghi số.
    expect(out).not.toContain('Vật tư chờ vào đơn (0)')
  })

  it.each([
    ['đề xuất mua', () => { m.inspection = { ...ready, proposalsError: 'mất mạng' } }],
    ['danh mục vật tư', () => { m.materials = failed }],
  ])('lỗi tải %s: báo lỗi + Thử lại', (_label, arrange) => {
    arrange()
    const out = html(DonDatHangPage)
    expect(out).toContain('Không tải được dữ liệu')
    expect(out).toContain('Thử lại')
    expect(out).not.toContain('Không có vật tư nào chờ vào đơn')
  })

  it('đơn đang tải hoặc lỗi: nhãn tab "Đơn của tôi" không ghi số', () => {
    for (const orders of [loading, failed]) {
      m.orders = orders
      const out = html(DonDatHangPage)
      expect(out).toContain('Đơn của tôi')
      expect(out).not.toContain('Đơn của tôi (0)')
    }
  })
})

describe('Lệnh mua vật tư', () => {
  it('đang tải: không báo "Không có lệnh mua nào"', () => {
    m.inspection = { ...ready, proposalsReady: false }
    const out = html(LenhMuaNCCPage)
    expect(out).toContain('Đang tải')
    expect(out).not.toContain('Không có lệnh mua nào')
  })

  it('lỗi tải: báo lỗi + Thử lại', () => {
    m.inspection = { ...ready, proposalsError: 'mất mạng' }
    const out = html(LenhMuaNCCPage)
    expect(out).toContain('Thử lại')
    expect(out).not.toContain('Không có lệnh mua nào')
  })
})
