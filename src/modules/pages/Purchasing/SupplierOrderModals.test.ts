import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('../../../hooks/useFetch', () => ({ useFetch: () => ({ data: [], isLoading: false }) }))
vi.mock('../../../services/api', () => ({ getSuppliers: vi.fn() }))
vi.mock('../../../services/supplier-orders-api', () => ({ printSupplierOrder: vi.fn() }))

import { BossApproveModal } from './SupplierOrderModals'

// 26/12/2026 (lỗi E7): màn thấp (điện thoại xoay ngang) phải cuộn được trong hộp để tới nút Xác nhận.
describe('BossApproveModal', () => {
  it('hộp không cao quá màn và thân hộp cuộn được', () => {
    const out = renderToStaticMarkup(createElement(BossApproveModal, {
      itemCount: 1, orderLabel: 'NCC – Số 1/2026', onClose: () => {}, onConfirm: async () => {},
    }))
    expect(out).toContain('max-height:100%')
    expect(out).toContain('overflow-y:auto')
  })
})
