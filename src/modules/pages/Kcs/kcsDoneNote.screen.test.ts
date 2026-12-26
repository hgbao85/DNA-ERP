// T3-11 (26/12/2026): lịch sử KCS Hàn / Sơn phải ghi số không đạt, thiếu, lý do.
import { describe, expect, it, vi } from 'vitest'
import { findAll } from '../../../utils/reactTree.testutil'
import KcsStagePage from './KcsStagePage'

const h = vi.hoisted(() => ({ states: [] as unknown[], loading: false, review: {} as Record<string, unknown> }))

// Hook React chạy tay: mỗi lần useState lấy giá trị kế tiếp trong hàng đợi `states`, hết thì dùng giá trị đầu.
vi.mock('react', async (orig) => {
  const actual = await orig<typeof import('react')>()
  const fake = {
    useState: (init: unknown) => [h.states.length ? h.states.shift() : typeof init === 'function' ? (init as () => unknown)() : init, () => {}],
    useEffect: () => {},
    useMemo: (f: () => unknown) => f(),
    useCallback: (f: unknown) => f,
    useRef: (v: unknown) => ({ current: v }),
  }
  return { ...actual, ...fake, default: { ...actual, ...fake } }
})
vi.mock('../../../hooks/useFetch', () => ({
  useFetch: (fn: () => unknown) => ({ data: fn(), isLoading: h.loading, error: null, refetch: () => {}, mutate: () => {} }),
}))
vi.mock('../../../services/api', () => ({
  getProductionBatchesByStage: () => [
    { id: 'b1', productionOrderId: '1', piCode: 'PI-1', pieceName: 'Khung', pieceCode: 'K', reportedQty: 1, status: 'QC_DONE', reportedAt: '2026-12-26T00:00:00Z' },
    { id: 'b2', productionOrderId: '1', piCode: 'PI-1', pieceName: 'Tựa', pieceCode: 'T', reportedQty: 2, status: 'AWAITING_QC', reportedAt: '2026-12-26T00:00:00Z' },
  ],
  getQcReviewsForProductionBatches: () => [h.review],
  getPieceStepBundles: () => [],
  getQcReviewsForPieceStepBundles: () => [],
}))
vi.mock('../../../services/kcs-floor-api', () => ({
  getKcsFloorReview: () => null, closePieceStepGroup: vi.fn(), closeProductionBatch: vi.fn(), isKcsFloorForbidden: () => false,
}))
vi.mock('../../../components/sanxuat/kcsCore', () => ({ KcsTwoTierScreen: () => null }))
vi.mock('../../../components/LenhCode', () => ({ useLenhCodeLookup: () => (c: string) => c }))
vi.mock('../../../realtime/hooks', () => ({ useRealtimeRefetch: () => {} }))

function doneNote(review: Record<string, unknown>): string {
  h.review = { id: 'r', productionBatchId: 'b1', failedQty: 0, reason: null, defectReasonLabel: null, photoUrl: null, ...review }
  const tree = KcsStagePage({ cfg: { label: 'Hàn', unit: 'cái' } as never, stage: 'HAN' as never, showPieceSteps: true })
  return findAll(tree, (n) => n.action === 'kcs.approved')[0].note
}

describe('lịch sử KCS', () => {
  it('chỉ chọn lý do lỗi, không gõ chữ', () => {
    expect(doneNote({ failedQty: 1, defectReasonLabel: 'lệch mối' })).toBe('Duyệt: 1 đạt · Khung · không đạt 1 · lý do: lệch mối')
  })
  it('có thiếu và chữ gõ thêm', () => {
    expect(doneNote({ failedQty: 2, shortQty: 3, defectReasonLabel: 'lệch mối', reason: 'mối sau' }))
      .toBe('Duyệt: 1 đạt · Khung · không đạt 2 · thiếu 3 · lý do: lệch mối - mối sau')
  })
  it('đạt hết thì giữ câu cũ', () => {
    expect(doneNote({})).toBe('Duyệt: 1 đạt · Khung')
  })
})
