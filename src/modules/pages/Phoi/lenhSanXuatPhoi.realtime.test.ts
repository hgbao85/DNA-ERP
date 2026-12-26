// G6 (26/12/2026): KCS chấm xong (tin realtime) thì số "Cần sản xuất thêm" của chân nhôm phải được tải lại.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import LenhSanXuatPhoi from './LenhSanXuatPhoi'

const h = vi.hoisted(() => ({
  onEvent: () => {}, filter: (() => true) as (p: { parentId?: string }) => boolean, orders: [{ id: '1', productionInvoiceId: '10', piCode: 'PI-1' }],
  demandRefetch: vi.fn(), demandFn: null as null | (() => Promise<Map<string, unknown[]>>),
  demand: vi.fn(),
}))

vi.mock('../../../hooks/useFetch', () => ({
  useFetch: (fn: () => Promise<Map<string, unknown[]>>) => {
    const src = String(fn)
    const isDemand = src.includes('getMaterialYieldRecipeDemand')
    if (isDemand) h.demandFn = fn
    const orders = src.includes('listProductionOrdersForStage') ? h.orders : []
    return { data: isDemand ? new Map() : orders, isLoading: false, error: null, refetch: isDemand ? h.demandRefetch : () => {} }
  },
}))
vi.mock('../../../services/api', () => ({ getMaterialYieldRecipeDemand: h.demand }))
vi.mock('./TonChungBlock', () => ({ default: () => null }))
vi.mock('../../../hooks/useMediaQuery', () => ({ useIsMobile: () => false }))
vi.mock('../../../realtime/hooks', () => ({
  useRealtimeRefetch: (topics: string[], cb: () => void, opt?: { filter?: typeof h.filter }) => {
    if (topics.join() === 'qc-reviews') { h.onEvent = cb; h.filter = opt?.filter ?? (() => true) }
  },
}))

const render = () => renderToStaticMarkup(createElement(LenhSanXuatPhoi as React.ComponentType<{ readOnly: boolean }>, { readOnly: true }))

describe('Lệnh sản xuất Phôi: tin realtime', () => {
  it('KCS chấm xong thì tải lại nhu cầu chân nhôm', () => {
    render()
    h.onEvent()
    expect(h.demandRefetch).toHaveBeenCalledTimes(1)
  })

  it('chỉ tải lại lệnh đang có chân nhôm, bỏ qua tin KCS của lệnh khác', async () => {
    h.orders = [1, 2, 3].map(i => ({ id: String(i), productionInvoiceId: String(i * 10), piCode: 'PI-' + i }))
    h.demand.mockReset()
    h.demand.mockImplementation(async (id: string) => (id === '20' ? [{ recipeId: 'r1' }] : []))
    render()
    await h.demandFn!()
    expect(h.demand).toHaveBeenCalledTimes(3)
    expect(h.filter({ parentId: '20' })).toBe(true)
    expect(h.filter({ parentId: '10' })).toBe(false)
    expect(h.filter({})).toBe(false)
    h.demand.mockClear()
    h.onEvent()
    expect((await h.demandFn!()).size).toBe(3)
    expect(h.demand.mock.calls).toEqual([['20']])
    // Lượt tải sau không do tin KCS (đổi danh sách lệnh, bấm lưu) thì tải đủ.
    h.demand.mockClear()
    await h.demandFn!()
    expect(h.demand).toHaveBeenCalledTimes(3)
    h.orders = h.orders.slice(0, 1)
    h.demand.mockReset()
  })

  it('lượt tải lại bị lỗi thì giữ số đang có, không làm mất dòng chân nhôm', async () => {
    render()
    h.demand.mockResolvedValueOnce([{ recipeId: 'r1' }]).mockRejectedValueOnce(new Error('mất mạng'))
    await h.demandFn!()
    expect((await h.demandFn!()).get('10')).toEqual([{ recipeId: 'r1' }])
  })
})
