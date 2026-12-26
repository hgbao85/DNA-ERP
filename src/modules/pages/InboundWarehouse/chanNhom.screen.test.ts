// D11 (26/12/2026): màn kho và màn Phôi không được trừ 2 lần phần đã xuất / đã làm. Cần 120 chân, 12 chân / thanh.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { byName, findAll, renderEl, textOf } from '../../../utils/reactTree.testutil'
import ChanNhomXuatSection from './ChanNhomXuatSection'
import ChanNhomDetail from '../Phoi/ChanNhomDetail'

const h = vi.hoisted(() => ({
  states: [] as unknown[], loading: false, demand: [] as unknown[], issues: [] as unknown[], bundles: [] as unknown[], reviews: [] as unknown[],
  // hold = lúc vừa đổi lệnh: useFetch thật còn giữ data của lần tải trước và không bật lại isLoading.
  hold: false, call: 0, cache: [] as unknown[],
}))

/** Mảng kèm `then` chạy ngay, để hàm tải có nối `.then` vẫn ra kết quả tức thì trong test. */
const now = vi.hoisted(() => (arr: unknown[]) =>
  Object.assign([...arr], { then: (ok: (v: unknown[]) => unknown) => ok([...arr]) }))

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
  useFetch: (fn: () => unknown) => {
    const i = h.call++
    if (!h.hold) h.cache[i] = fn()
    return { data: h.cache[i], isLoading: h.loading, error: null, refetch: () => {}, mutate: () => {} }
  },
}))
vi.mock('../../../hooks/useMediaQuery', () => ({ useIsMobile: () => true }))
vi.mock('../../../realtime/hooks', () => ({ useRealtimeRefetch: () => {} }))
vi.mock('./IssueSlipCart', () => ({ useIssueSlipCart: () => ({ add: () => {} }) }))
vi.mock('../Phoi/VatTuTpDetail', () => ({ WorkerPicker: () => null, useWorkerPick: () => ({ check: () => '' }) }))
vi.mock('../../../services/api', () => ({
  listProductionOrdersForStage: () => [],
  getMaterialYieldRecipeDemand: () => now(h.demand),
  getMaterialYieldRecipeIssuesForInvoice: () => now(h.issues),
  getMaterialYieldRecipes: () => [],
  getMaterialYieldStepBundlesForInvoice: () => h.bundles,
  getQcReviewsForMaterialYieldStepBundles: () => h.reviews,
}))

/** Số BE mới trả theo contract D11. */
const ca = (ten: string, issued: number, made: number, failed: number, toIssue: number, missing: number) =>
  ({ ten, issued, made, failed, toIssue, missing })
const CA = [
  ca('xuất 6, làm 72 còn trong kho', 6, 72, 0, 4, 48),
  ca('xuất 6, chưa làm', 6, 0, 0, 4, 120),
  ca('xuất đủ 10, làm 72', 10, 72, 0, 0, 48),
  ca('xuất 6, làm 72, đã đan 72', 6, 72, 0, 4, 48),
  ca('làm đủ 120, đã đan hết', 10, 120, 0, 0, 0),
]
const demandOf = (c: (typeof CA)[number], madeOk = c.made) => ({
  recipeId: 'r1', outputMaterialId: 'o', outputMaterialCode: 'CN', outputMaterialName: 'Chân nhôm',
  requiredOutputQty: 120, onHandOutputQty: 0, shortfallOutputQty: c.missing,
  inputMaterialId: 'i', inputMaterialCode: 'TN', inputMaterialName: 'Thanh nhôm', requiredInputQty: Math.ceil(c.missing / 12),
  outputToMakeQty: c.missing + madeOk, inputToIssueQty: c.toIssue,
})
const issuesOf = (qty: number) => [{ recipeId: 'r1', status: 'RECEIVED', issuedQty: qty, receivedQty: qty }]

beforeEach(() => { h.states = []; h.bundles = []; h.reviews = []; h.hold = false; h.call = 0; h.cache = [] })

/** Số thanh còn xuất được trên màn kho (0 = hiện "đã xuất đủ"). */
function khoConXuat(): number {
  h.states = [{ productionInvoiceId: '10', piCode: 'PI-1' }]
  h.call = 0
  const tree = ChanNhomXuatSection()
  const inputs = findAll(tree, (n) => n.type === 'input')
  if (inputs.length) return Number(inputs[0].props.max)
  expect(textOf(tree)).toContain('đã xuất đủ')
  return 0
}

function phoiConLai(c: (typeof CA)[number], madeOk = c.made): number {
  const d = demandOf(c, madeOk)
  h.demand = [d]; h.issues = issuesOf(c.issued)
  h.bundles = c.made ? [{ id: 'b1', recipeId: 'r1', step: 'CAT', qty: c.made, status: 'QC_PASSED', submittedAt: '2026-12-26T00:00:00Z' }] : []
  h.reviews = [{ materialYieldStepBundleId: 'b1', failedQty: c.failed }]
  const tree = ChanNhomDetail({
    item: { ...d, productionInvoiceId: '10', piCode: 'PI-1', processSteps: ['CAT'] }, readOnly: false, onBack: () => {}, onRefetch: () => {},
  })
  const panel = findAll(tree, byName('StepPanel'))[0]
  return findAll(renderEl(panel), byName('MobileQtyRow'))[0].props.remaining
}

describe('D11 chân nhôm: màn kho và màn Phôi', () => {
  it.each(CA)('màn kho: $ten', (c) => {
    h.demand = [demandOf(c)]; h.issues = issuesOf(c.issued)
    expect(khoConXuat()).toBe(c.toIssue)
  })

  it.each(CA)('màn Phôi: $ten', (c) => {
    expect(phoiConLai(c)).toBe(c.missing)
  })

  it('màn Phôi: 12 chân lỗi ở ca đầu thì còn 60', () => {
    expect(phoiConLai({ ...CA[0], failed: 12, missing: 60 }, 60)).toBe(60)
  })

  it('BE cũ chưa trả trường mới: giữ cách tính cũ', () => {
    const old = { ...demandOf(CA[1]), outputToMakeQty: undefined, inputToIssueQty: undefined }
    h.demand = [old]; h.issues = issuesOf(6)
    expect(khoConXuat()).toBe(4)
  })
})

// G2 (26/12/2026): KCS chấm thiếu cũng phải làm bù, không chỉ số không đạt.
describe('màn Phôi: KCS chấm thiếu', () => {
  it('cần 120, báo làm 72, không đạt 12, thiếu 5 thì còn 65', () => {
    const d = { ...demandOf(CA[0], 55), shortfallOutputQty: 65, outputToMakeQty: 120 }
    h.demand = [d]; h.issues = issuesOf(6)
    h.bundles = [{ id: 'b1', recipeId: 'r1', step: 'CAT', qty: 72, status: 'QC_PASSED', submittedAt: '2026-12-26T00:00:00Z' }]
    h.reviews = [{ materialYieldStepBundleId: 'b1', failedQty: 12, shortQty: 5 }]
    const tree = ChanNhomDetail({
      item: { ...d, productionInvoiceId: '10', piCode: 'PI-1', processSteps: ['CAT'] }, readOnly: false, onBack: () => {}, onRefetch: () => {},
    })
    const panel = renderEl(findAll(tree, byName('StepPanel'))[0])
    const row = findAll(panel, byName('MobileQtyRow'))[0]
    expect(row.props.remaining).toBe(65)
    expect(textOf(renderEl(row))).toContain('Lỗi 12 · thiếu 5')
    expect(textOf(renderEl(findAll(panel, byName('StepBundleHistoryCard'))[0]))).toContain('thiếu 5')
  })
})

describe('màn Phôi: chưa có kết quả KCS', () => {
  it('chờ đủ số rồi mới hiện "Còn lại"', () => {
    const d = demandOf(CA[0])
    h.demand = [d]; h.issues = issuesOf(6)
    h.reviews = null as unknown as unknown[]
    const tree = ChanNhomDetail({
      item: { ...d, productionInvoiceId: '10', piCode: 'PI-1', processSteps: ['CAT'] }, readOnly: false, onBack: () => {}, onRefetch: () => {},
    })
    const panel = renderEl(findAll(tree, byName('StepPanel'))[0])
    expect(findAll(panel, byName('LoadingState'))).toHaveLength(1)
    expect(findAll(panel, byName('MobileQtyRow'))).toHaveLength(0)
  })
})

// G3 (26/12/2026): đang chờ số của lệnh vừa chọn thì báo đang tải.
describe('màn kho: đổi lệnh', () => {
  const render = (piId: string) => {
    h.call = 0; h.states = [{ productionInvoiceId: piId, piCode: 'PI-' + piId }]
    return ChanNhomXuatSection()
  }

  it('vừa đổi lệnh, số chưa về: hiện đang tải, không giữ số của lệnh trước', () => {
    h.demand = [demandOf(CA[0])]; h.issues = issuesOf(6)
    expect(findAll(render('10'), (n) => n.type === 'input')).toHaveLength(1)
    h.hold = true
    const tree = render('11')
    expect(findAll(tree, byName('LoadingState'))).toHaveLength(1)
    expect(findAll(tree, (n) => n.type === 'input')).toHaveLength(0)
    expect(findAll(tree, byName('EmptyState'))).toHaveLength(0)
  })
})
