import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// 26/12/2026 (lỗi E15): tải danh sách kho lỗi không được quay "Đang tải" mãi; chưa có dữ liệu thì không ghi "Tổng số 0".

const res = (data: unknown, error: string | null = null, isLoading = false) => ({ data, error, isLoading, refetch: () => {} })
const m = vi.hoisted(() => ({ warehouses: null as unknown, materials: null as unknown, quants: null as unknown, retry: [] as (() => void)[] }))

vi.mock('../../../components/LoadErrorState', async (orig) => {
  const actual = await orig<typeof import('../../../components/LoadErrorState')>()
  return { default: (p: React.ComponentProps<typeof actual.default>) => { if (p.onRetry) m.retry.push(p.onRetry); return actual.default(p) } }
})

vi.mock('../../../hooks/useFetch', () => ({
  useFetch: (fn: () => unknown) => {
    const src = String(fn)
    if (src.includes('getWarehouses')) return m.warehouses
    if (src.includes('getMaterials')) return m.materials
    return m.quants
  },
}))
vi.mock('../../../services/api', () => ({ getWarehouses: vi.fn(), getMaterials: vi.fn(), getStockQuants: vi.fn() }))
vi.mock('../../../hooks/useMediaQuery', () => ({ useIsMobile: () => false }))
vi.mock('../../../realtime/hooks', () => ({ useRealtimeRefetch: () => {} }))

import VatTuDashboardPage from './VatTuDashboardPage'

const html = () => renderToStaticMarkup(createElement(VatTuDashboardPage as React.ComponentType<{ warehouseCode: string }>, { warehouseCode: 'phoi-son-han' }))

beforeEach(() => {
  m.warehouses = res([{ id: 1, code: 'phoi-son-han', name: 'Kho phôi', isVirtual: false }])
  m.materials = res([])
  m.quants = res([])
})

describe('Tổng hợp vật tư', () => {
  it('lỗi tải danh sách kho: báo lỗi + Thử lại, không kẹt "Đang tải"', () => {
    m.warehouses = res(null, 'mất mạng')
    const out = html()
    expect(out).toContain('Không tải được dữ liệu')
    expect(out).toContain('Thử lại')
    expect(out).not.toContain('Đang tải')
    expect(out).not.toContain('Tổng số')
  })

  it('đang tải: không ghi "Tổng số 0 vật tư"', () => {
    m.materials = res(null, null, true)
    const out = html()
    expect(out).toContain('Đang tải')
    expect(out).not.toContain('Tổng số')
  })

  // G1 (26/12/2026): số tồn chưa về / lỗi thì không được hiện như "chưa từng nhập hàng".
  it('lỗi tải số tồn: báo lỗi, Thử lại gọi lại số tồn', () => {
    const refetch = vi.fn()
    m.quants = { ...res(null, 'mất mạng'), refetch }
    m.retry = []
    const out = html()
    expect(out).toContain('Không tải được dữ liệu')
    expect(out).not.toContain('Tổng số')
    m.retry[0]()
    expect(refetch).toHaveBeenCalled()
  })

  it('tải lại ngầm số tồn bị lỗi: giữ bảng đang xem', () => {
    m.quants = res([], 'rớt mạng')
    const out = html()
    expect(out).not.toContain('Không tải được dữ liệu')
    expect(out).toContain('Tổng số 0 vật tư')
  })

  it('đang tải số tồn: báo đang tải', () => {
    m.quants = res(null, null, true)
    const out = html()
    expect(out).toContain('Đang tải')
    expect(out).not.toContain('Tổng số')
  })

  it('tải xong rỗng thật: ghi đúng tổng số 0', () => {
    expect(html()).toContain('Tổng số 0 vật tư')
  })
})
