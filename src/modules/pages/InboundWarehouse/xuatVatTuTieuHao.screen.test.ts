// G5 (26/12/2026): người gắn 1 kho mà danh sách rỗng thì đừng bảo "BOM chưa khai" - có thể vật tư thuộc kho khác.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import XuatVatTuTieuHaoPage from './XuatVatTuTieuHaoPage'

const h = vi.hoisted(() => ({ scope: null as string | null, planError: null as string | null, loading: false, keys: [] as unknown[], states: [] as unknown[] }))

vi.mock('react', async (orig) => {
  const actual = await orig<typeof import('react')>()
  const useState = (init: unknown) => actual.useState(h.states.length ? h.states.shift() : init)
  return { ...actual, useState, default: { ...actual, useState } }
})
vi.mock('../../../hooks/useFetch', () => ({
  useFetch: () => ({ data: [], isLoading: false, error: null, refetch: () => {} }),
}))
vi.mock('../../../hooks/useKeyedFetch', () => ({
  useKeyedFetch: (key: unknown) => {
    h.keys.push(key)
    return { data: h.planError || h.loading ? null : [], isLoading: h.loading, error: h.planError, refetch: () => {} }
  },
}))
vi.mock('../../../services/api', () => ({ getSkus: vi.fn(), getMaterialIssuePlan: vi.fn() }))
vi.mock('../../../context/AuthContext', () => ({ useAuth: () => ({ user: { warehouseScope: h.scope } }) }))
vi.mock('../../../hooks/useMediaQuery', () => ({ useIsMobile: () => false }))
vi.mock('../../../realtime/hooks', () => ({ useRealtimeRefetch: () => {} }))
vi.mock('../../../hooks/usePoInfoFloorGate', () => ({
  usePoInfoFloorGate: () => ({ poInfoFor: () => ({ poCode: 'PO-1' }), activePiIds: new Set(), orderRows: () => [] }),
}))
vi.mock('./IssueSlipCart', () => ({ useIssueSlipCart: () => ({ add: () => {} }) }))

const html = () => {
  h.states = [{ id: '1', mfgProduct: { factoryCode: 'SKU-1' } }]
  return renderToStaticMarkup(createElement(XuatVatTuTieuHaoPage, { stage: 'HAN', desc: '' }))
}
const CAU_KHO = 'Không có vật tư tiêu hao nào thuộc kho của bạn cho SKU này. Vật tư kho khác do kho đó xuất; thấy thiếu thì báo KHSX kiểm định mức.'

beforeEach(() => { h.scope = null; h.planError = null; h.loading = false; h.keys = [] })

describe('Xuất vật tư tiêu hao: danh sách rỗng', () => {
  it('người gắn 1 kho: câu theo kho', () => {
    h.scope = 'phoi-son-han'
    const out = html()
    expect(out).toContain(CAU_KHO)
    expect(out).not.toContain('BOM chưa khai')
  })

  it('người không gắn kho: giữ câu cũ', () => {
    expect(html()).toContain('BOM chưa khai định mức vật tư tiêu hao')
  })

  it('đang tải số của SKU vừa mở: hiện đang tải, không kết luận là không có vật tư', () => {
    h.scope = 'phoi-son-han'
    h.loading = true
    const out = html()
    expect(out).toContain('Đang tải')
    expect(out).not.toContain(CAU_KHO)
    // Khoá theo SKU + tổ: đổi SKU hoặc đổi tổ đều phải chờ số mới.
    expect(String(h.keys[0])).toContain('HAN')
  })

  it('tải lỗi: báo lỗi, không kết luận là không có vật tư', () => {
    h.scope = 'phoi-son-han'
    h.planError = 'mất mạng'
    const out = html()
    expect(out).toContain('Không tải được dữ liệu')
    expect(out).not.toContain(CAU_KHO)
  })
})
