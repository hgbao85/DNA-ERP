// F4 (26/12/2026): 5 màn đọc đề xuất mua - đang tải / lỗi tải không được hiện thành "không có".
import { createElement, type ComponentType } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import NhapKhoNhanHang from '../Manufacturing/NhapKhoNhanHang'
import TheoDoiMuaHangPage from './TheoDoiMuaHangPage'
import LichSuMuaHangPage from './LichSuMuaHangPage'
import PurchaseProposalsPage from '../Admin/businessData/PurchaseProposalsPage'
import { ApprovalFilesTab } from '../Admin/AttachmentsPage'

const m = vi.hoisted(() => ({
  materials: null as unknown,
  inspection: {} as Record<string, unknown>,
}))

vi.mock('../../../hooks/useFetch', () => ({ useFetch: () => m.materials }))
vi.mock('../../../services/api', () => ({ getMaterials: vi.fn(), uploadDocument: vi.fn() }))
vi.mock('../../../services/uploads-api', () => ({ uploadDocument: vi.fn() }))
vi.mock('../../../services/purchase-receipts-api', () => ({ previewPurchaseReceipt: vi.fn(), reserveReceiptSlipCode: vi.fn() }))
vi.mock('../../../context/InspectionContext', () => ({
  useInspection: () => m.inspection,
  itemStatusLabel: () => ({ label: '' }),
  wasActuallyPurchased: () => false,
  PROPOSAL_STATUS_LABELS: {},
}))
vi.mock('../../../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 1, role: 'PURCHASING' }, token: 't' }) }))
vi.mock('../../../hooks/useMediaQuery', () => ({ useIsMobile: () => false, useIsCompact: () => false }))
vi.mock('../../../hooks/useWarehouseName', () => ({ useWarehouseName: () => (c: string) => c }))
vi.mock('../../../hooks/useConfirm', () => ({ useConfirm: () => ({ ask: () => {}, confirmModal: null }) }))
vi.mock('../../../realtime/hooks', () => ({ useRealtimeRefetch: () => {} }))
vi.mock('../Admin/shared/AdminReadOnlyList', () => ({
  default: ({ config }: { config: { emptyMessage: string } }) => createElement('div', null, config.emptyMessage),
}))

const res = (data: unknown, over: Record<string, unknown> = {}) => ({ data, isLoading: false, error: null, refetch: () => {}, ...over })
const ready = { proposals: [], proposalsReady: true, proposalsError: null, reloadProposals: () => {} }
const html = (page: ComponentType) => renderToStaticMarkup(createElement(page))

const SCREENS: [string, ComponentType, string][] = [
  ['Nhập kho nhận hàng', NhapKhoNhanHang, 'Không có hàng nào đang chờ nhập kho'],
  ['Theo dõi mua hàng', TheoDoiMuaHangPage, 'Không có lệnh mua nào đang chờ hàng về'],
  ['Lịch sử đã mua', LichSuMuaHangPage, 'Chưa có lệnh mua nào hoàn tất'],
  ['Quản trị - Đề xuất mua', PurchaseProposalsPage, 'Chưa có đề xuất mua hàng nào'],
  ['Tệp đính kèm - phiếu duyệt', ApprovalFilesTab, 'Chưa có phiếu duyệt mua hàng nào'],
]

beforeEach(() => {
  m.materials = res([])
  m.inspection = { ...ready }
})

describe.each(SCREENS)('%s', (_name, Page, emptyText) => {
  // Người không có quyền xem đề xuất (403): Provider trả ready, không lỗi -> cũng đi nhánh này.
  it('tải xong, rỗng thật: hiện câu rỗng', () => {
    expect(html(Page)).toContain(emptyText)
  })

  it('đang tải: hiện đang tải, không câu rỗng', () => {
    m.inspection = { ...ready, proposalsReady: false }
    const out = html(Page)
    expect(out).toContain('Đang tải')
    expect(out).not.toContain(emptyText)
  })

  it('lỗi tải: báo lỗi + Thử lại', () => {
    m.inspection = { ...ready, proposalsError: 'mất mạng' }
    const out = html(Page)
    expect(out).toContain('Không tải được dữ liệu')
    expect(out).toContain('Thử lại')
    expect(out).not.toContain(emptyText)
  })
})

describe.each(SCREENS.slice(1, 3))('%s: danh mục vật tư (để lọc theo người mua)', (_name, Page, emptyText) => {
  // Dòng của đồng nghiệp: không được lộ khi chưa biết ai phụ trách vật tư nào.
  const item = { itemId: 'i', materialId: 9, name: 'Thép', status: 'purchasing' }
  const proposal = { id: '1', salesOrderCode: 'PO-CUA-DONG-NGHIEP', lenhCode: 'L1', skuCode: 'S', status: 'purchasing', items: [item] }

  it('lỗi: báo lỗi + Thử lại, không hiện dòng nào', () => {
    m.inspection = { ...ready, proposals: [proposal] }
    m.materials = res(null, { error: 'mất mạng' })
    const out = html(Page)
    expect(out).toContain('Thử lại')
    expect(out).not.toContain('PO-CUA-DONG-NGHIEP')
    expect(out).not.toContain(emptyText)
  })

  it('đang tải: hiện đang tải', () => {
    m.materials = res(null, { isLoading: true })
    const out = html(Page)
    expect(out).toContain('Đang tải')
    expect(out).not.toContain(emptyText)
  })
})
