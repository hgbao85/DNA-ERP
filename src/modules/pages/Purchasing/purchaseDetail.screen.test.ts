// F5 + F6 (26/12/2026): đầu trang chi tiết ghi số lệnh; gỡ dòng khỏi đơn xong thì khoá "Đã gỡ" tới khi danh sách mới về.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { byName, findAll, textOf } from '../../../utils/reactTree.testutil'
import { hooks } from '../../../utils/hookHarness.testutil'
import TheoDoiMuaHangPage from './TheoDoiMuaHangPage'
import LichSuMuaHangPage from './LichSuMuaHangPage'
import LenhMuaNCCPage from './LenhMuaNCCPage'

const m = vi.hoisted(() => ({ inspection: {} as Record<string, unknown> }))

vi.mock('react', async (orig) => (await import('../../../utils/hookHarness.testutil')).mockReact(await orig()))
vi.mock('../../../hooks/useFetch', () => ({ useFetch: () => ({ data: [], isLoading: false, error: null, refetch: () => {} }) }))
vi.mock('../../../services/api', () => ({ getMaterials: vi.fn(), uploadDocument: vi.fn() }))
vi.mock('../../../context/InspectionContext', () => ({
  useInspection: () => m.inspection,
  itemStatusLabel: () => ({ label: '' }),
  wasActuallyPurchased: (i: { status: string }) => i.status === 'purchased',
  PROPOSAL_STATUS_LABELS: { new: { label: '' } },
}))
vi.mock('../../../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 1, role: 'PURCHASING', isPurchaser: true } }) }))
vi.mock('../../../hooks/useMediaQuery', () => ({ useIsMobile: () => false, useIsCompact: () => false }))
vi.mock('../../../hooks/useWarehouseName', () => ({ useWarehouseName: () => (c: string) => c }))
vi.mock('./SupplierOrderModals', () => ({
  BossApproveModal: () => null, CancelSupplierOrderModal: () => null, CreateSupplierOrderModal: () => null, printSupplierOrderFile: vi.fn(),
}))

const item = (over: Record<string, unknown>) => ({ itemId: 'i1', materialId: 9, name: 'Thép', unit: 'cây', buyQty: 1, purchaseQty: 1, actualStock: 0, receiptLogs: [], ...over })
const proposalWith = (it: Record<string, unknown>) => ({ id: '1', salesOrderCode: 'PO-1', lenhCode: 'LSX-77', skuCode: 'S', status: it.status, items: [it] })
const inspection = (it: Record<string, unknown>, more: Record<string, unknown> = {}) => ({
  proposals: [proposalWith(it)], proposalsReady: true, proposalsError: null, reloadProposals: () => {}, ...more,
})

beforeEach(() => hooks.reset())

describe('F5: đầu trang chi tiết có số lệnh', () => {
  it.each([
    ['Theo dõi mua hàng', TheoDoiMuaHangPage, 'purchasing'],
    ['Lịch sử đã mua', LichSuMuaHangPage, 'purchased'],
  ])('%s', (_name, Page, status) => {
    m.inspection = inspection(item({ status }))
    hooks.set(0, '1') // selectedId
    const tree: any = hooks.render(Page)
    const spans = findAll(tree, (n) => n.type === 'span').map(textOf)
    expect(spans).toContain('Lệnh LSX-77')
  })
})

describe('F6: gỡ dòng khỏi đơn ở Lệnh mua vật tư', () => {
  const inOrder = (orderId: string) => item({ status: 'new', supplierOrderId: orderId, supplierOrderCode: '1', supplierName: 'NCC' })

  it('gỡ xong giữ khoá "Đã gỡ"; dòng vào đơn khác thì gỡ được tiếp', async () => {
    const remove = vi.fn(async () => {})
    m.inspection = inspection(inOrder('o1'), { removeSupplierOrderItem: remove })
    const page: any = hooks.render(LenhMuaNCCPage)
    const section = findAll(page, byName('ProposalSection'))[0]

    hooks.reset()
    hooks.set(0, '1') // selectedId
    const button = (proposals: unknown[]) => {
      const tree: any = hooks.render(() => section.type({ ...section.props, proposals }))
      return findAll(tree, (n) => n.props?.['aria-label'] === 'Gỡ Thép khỏi đơn')[0]
    }
    const before = [proposalWith(inOrder('o1'))]
    button(before).props.onClick()
    await new Promise((r) => setTimeout(r, 0))
    expect(remove).toHaveBeenCalledTimes(1)

    // Lượt tải lại rớt nên danh sách còn nguyên dòng.
    expect(button(before).props.disabled).toBe(true)
    expect(textOf(button(before))).toBe('Đã gỡ')

    expect(button([proposalWith(inOrder('o2'))]).props.disabled).toBe(false)
  })
})
