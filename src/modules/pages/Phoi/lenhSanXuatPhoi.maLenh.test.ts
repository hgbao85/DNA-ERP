// 26/12/2026: lệnh chỉ có vật tư thành phẩm phải hiện mã LỆNH - trước đây hiện mã đơn nên 2 lệnh cùng đơn trông y như nhau.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import LenhSanXuatPhoi from './LenhSanXuatPhoi'

const h = vi.hoisted(() => ({
  orders: ['10', '20'].map(pi => ({ id: pi + '1', productionInvoiceId: pi, piCode: 'PI-2026-' + pi })),
  plans: Object.fromEntries(['101', '201'].map(id => [id, {
    salesOrderCode: 'DON-CHUNG', productName: 'Bàn',
    items: [{ pieceId: '1', pieceName: 'Pat', plannedQty: 4, passedQty: 0, awaitingQcQty: 0, processSteps: [], stepProgress: [] }],
  }])),
}))

vi.mock('../../../hooks/useFetch', () => ({
  useFetch: (fn: () => unknown) => {
    const src = String(fn)
    const data = src.includes('getMaterialYieldRecipeDemand') ? new Map()
      : src.includes('getProductionBatchPlanBatch') ? h.plans
        : src.includes('listProductionOrdersForStage') ? h.orders : []
    return { data, isLoading: false, error: null, refetch: () => {} }
  },
}))
vi.mock('../../../services/api', () => ({}))
vi.mock('./TonChungBlock', () => ({ default: () => null }))
vi.mock('../../../hooks/useMediaQuery', () => ({ useIsMobile: () => false }))
vi.mock('../../../realtime/hooks', () => ({ useRealtimeRefetch: () => {} }))
vi.mock('../../../components/LenhCode', () => ({ default: ({ piCode }: { piCode: string }) => piCode }))

describe('Lệnh sản xuất Phôi: mã lệnh ở danh sách', () => {
  it('2 lệnh cùng đơn, chỉ có vật tư thành phẩm: mỗi dòng 1 mã lệnh', () => {
    const out = renderToStaticMarkup(createElement(LenhSanXuatPhoi as React.ComponentType<{ readOnly: boolean }>, { readOnly: true }))
    expect(out).toContain('PI-2026-10')
    expect(out).toContain('PI-2026-20')
    expect(out).not.toContain('DON-CHUNG')
  })
})
