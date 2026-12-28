import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// 26/12/2026 (lỗi E15): đang tải / lỗi tải thì chip lọc không ghi "Tất cả 0", bảng không ghi "Không có lệnh nào".

const res = (data: unknown, error: string | null = null, isLoading = false) => ({ data, error, isLoading, refetch: () => {} })
const m = vi.hoisted(() => ({ pis: null as unknown, proposalsError: null as string | null }))

vi.mock('../../../hooks/useFetch', () => ({
  useFetch: (fn: () => unknown) => {
    const src = String(fn)
    if (src.includes('getProductionInvoices')) return m.pis
    // Số liệu tiến độ theo đúng danh sách dòng rỗng (batchKey '').
    if (src.includes('buildBatchProgressData')) return res({ key: '', failed: [] })
    return res([])
  },
}))
vi.mock('../../../context/InspectionContext', () => ({
  useInspection: () => ({ proposals: [], proposalsReady: true, proposalsError: m.proposalsError, reloadProposals: () => {} }),
}))
vi.mock('../../../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 1, role: 'BOSS' }, token: 't' }) }))
vi.mock('../../../context/WorkQueueContext', () => ({ useWorkQueue: () => ({ counts: {}, refresh: () => {} }) }))
vi.mock('../../../hooks/useScopedWorkshop', () => ({ useScopedWorkshop: () => ({ scopedWorkshopId: null, scopedWorkshopName: null }) }))
vi.mock('../../../hooks/useMediaQuery', () => ({ useIsMobile: () => false, useIsCompact: () => false }))
vi.mock('../../../hooks/useUrlState', () => ({ useUrlState: () => [null, () => {}], useUrlDetail: () => [null, () => {}, () => {}] }))
vi.mock('../../../hooks/useConfirm', () => ({ useConfirm: () => ({ ask: () => {}, confirmModal: null }) }))
vi.mock('../../../realtime/hooks', () => ({ useRealtimeRefetch: () => {} }))

import ThongKePagePlan from './ThongKePagePlan'

const html = () => renderToStaticMarkup(createElement(ThongKePagePlan))
// Chip lọc vẽ số ngay sau nhãn trong 1 thẻ span.
const chipCount = /Tất cả<span[^>]*>0<\/span>/

beforeEach(() => {
  m.pis = res([])
  m.proposalsError = null
})

describe('Tổng hợp lệnh SX', () => {
  it('tải xong rỗng thật: chip ghi 0 và báo không có lệnh', () => {
    const out = html()
    expect(out).toMatch(chipCount)
    expect(out).toContain('Không có lệnh nào')
  })

  it('danh sách lệnh đang tải: không số, không "Không có lệnh nào"', () => {
    m.pis = res(null, null, true)
    const out = html()
    expect(out).not.toMatch(chipCount)
    expect(out).toContain('Đang tải')
    expect(out).not.toContain('Không có lệnh nào')
  })

  it.each([
    ['danh sách lệnh', () => { m.pis = res(null, 'mất mạng') }],
    ['đề xuất mua', () => { m.proposalsError = 'mất mạng' }],
  ])('lỗi tải %s: báo lỗi + Thử lại, không số', (_label, arrange) => {
    arrange()
    const out = html()
    expect(out).toContain('Thử lại')
    expect(out).not.toMatch(chipCount)
    expect(out).not.toContain('Không có lệnh nào')
  })
})
