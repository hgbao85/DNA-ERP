// 26/12/2026: màn xuất vật tư thành phẩm / xuất đan / nhập đan / chuyền kiểm - tải lỗi thì báo lỗi, đổi SKU thì chờ số mới, SKU đã huỷ không nằm
// trong danh sách xuất.
import { createElement, type ComponentType } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import KhoChuyenKiemPage from './KhoChuyenKiemPage'
import KhoNhapDanPage from './KhoNhapDanPage'
import KhoXuatDanPage from './KhoXuatDanPage'
import XuatSatPage from './XuatSatPage'
import XuatVatTuThanhPhamPage from './XuatVatTuThanhPhamPage'
import XuatVatTuTieuHaoPage from './XuatVatTuTieuHaoPage'

const h = vi.hoisted(() => ({ planError: null as string | null, loading: false, opened: null as unknown, rows: [] as unknown[] }))
const dong = (ma: string, status: string) => ({
  id: ma, status: 'APPROVED', productionOrderId: ma, productionOrderStatus: status, mfgProduct: { factoryCode: ma },
})

vi.mock('react', async (orig) => {
  const actual = await orig<typeof import('react')>()
  // State đầu tiên khởi tạo bằng null của mỗi màn là SKU đang mở.
  const useState = (init: unknown) => {
    const first = init === null && h.opened
    if (first) h.opened = null
    return actual.useState(first || init)
  }
  return { ...actual, useState, default: { ...actual, useState } }
})
vi.mock('../../../hooks/useFetch', () => ({ useFetch: () => ({ data: h.rows, isLoading: false, error: null, refetch: () => {} }) }))
vi.mock('../../../hooks/useKeyedFetch', () => ({
  useKeyedFetch: () => ({ data: h.planError || h.loading ? null : [], isLoading: h.loading, error: h.planError, refetch: () => {} }),
}))
vi.mock('../../../context/AuthContext', () => ({ useAuth: () => ({ user: { warehouseScope: null } }) }))
vi.mock('../../../hooks/useMediaQuery', () => ({ useIsMobile: () => false }))
vi.mock('../../../hooks/useConfirm', () => ({ useConfirm: () => ({ ask: () => {}, confirmModal: null }) }))
vi.mock('../../../realtime/hooks', () => ({ useRealtimeRefetch: () => {} }))
vi.mock('../../../hooks/usePoInfoFloorGate', () => ({
  usePoInfoFloorGate: () => ({
    poInfoFor: () => ({ poCode: 'PO-1', piCode: 'PI-1', productionInvoiceId: '1' }),
    activePiIds: new Set(['1']),
    orderRows: () => [dong('SKU-CHAY', 'RELEASED'), dong('SKU-HUY', 'CANCELLED')],
  }),
}))
vi.mock('./IssueSlipCart', () => ({ useIssueSlipCart: () => ({ add: () => {}, lines: [] }) }))
vi.mock('../../../hooks/useCkDgEnabled', () => ({ useCkDgEnabled: () => false }))
vi.mock('./fgEntry/FgBatchEntry', () => ({ default: () => null }))
vi.mock('./SatTraVeChoXacNhan', () => ({ default: () => null }))
vi.mock('./KhungDanDangChuyen', () => ({ default: () => null }))

const TieuHao = () => createElement(XuatVatTuTieuHaoPage, { stage: 'HAN', desc: '' })
const render = (Page: ComponentType, opened: unknown = null) => {
  h.opened = opened
  return renderToStaticMarkup(createElement(Page))
}

beforeEach(() => { h.planError = null; h.loading = false; h.opened = null; h.rows = [] })

describe.each([
  ['xuất vật tư thành phẩm', XuatVatTuThanhPhamPage as ComponentType, 'BOM chưa khai'],
  ['xuất đan', KhoXuatDanPage as ComponentType, 'Chưa có mảnh nào'],
  ['nhập đan', KhoNhapDanPage as ComponentType, 'Chưa có mảnh nào'],
  ['chuyền kiểm', KhoChuyenKiemPage as ComponentType, 'Chưa có mảnh nào'],
])('%s', (_ten, Page, cauRong) => {
  it('tải lỗi: báo lỗi và cho thử lại', () => {
    h.planError = 'mất mạng'
    const out = render(Page, dong('SKU-CHAY', 'RELEASED'))
    expect(out).toContain('Không tải được dữ liệu: mất mạng')
    expect(out).toContain('Thử lại')
    expect(out).not.toContain(cauRong)
  })

  it('đang tải số của SKU vừa mở: không kết luận rỗng', () => {
    h.loading = true
    const out = render(Page, dong('SKU-CHAY', 'RELEASED'))
    expect(out).toContain('Đang tải')
    expect(out).not.toContain(cauRong)
  })

  it('tải xong mà rỗng thật thì vẫn nói rỗng', () => {
    expect(render(Page, dong('SKU-CHAY', 'RELEASED'))).toContain(cauRong)
  })
})

describe.each([
  ['xuất vật tư tiêu hao', TieuHao as ComponentType],
  ['xuất vật tư thành phẩm', XuatVatTuThanhPhamPage as ComponentType],
  ['xuất đan', KhoXuatDanPage as ComponentType],
])('danh sách %s', (_ten, Page) => {
  it('không có SKU đã huỷ', () => {
    const out = render(Page)
    expect(out).toContain('SKU-CHAY')
    expect(out).not.toContain('SKU-HUY')
  })
})

describe('danh sách xuất sắt', () => {
  const lenh = (id: string, sp: string, status: string, floorStage: string) => ({
    id, mfgProductId: sp, quantity: 10, status, floorStage, salesOrderCode: `PO-${sp}`, productionInvoiceId: `pi${id[0]}`, piCode: `LENH-${id[0]}`,
  })

  it('lệnh gộp: không ghi SKU đã huỷ và đơn của nó', () => {
    h.rows = [lenh('1a', '71', 'RELEASED', 'ACTIVE'), lenh('1b', '72', 'CANCELLED', 'ACTIVE')]
    const out = render(XuatSatPage as ComponentType)
    expect(out).toContain('SP #71 ×10')
    expect(out).not.toContain('SP #72')
    expect(out).not.toContain('PO-72')
  })

  it('lệnh huỷ hết SKU thì không nằm trong danh sách', () => {
    h.rows = [lenh('2a', '71', 'CANCELLED', 'ACTIVE')]
    expect(render(XuatSatPage as ComponentType)).not.toContain('LENH-2')
  })
})
