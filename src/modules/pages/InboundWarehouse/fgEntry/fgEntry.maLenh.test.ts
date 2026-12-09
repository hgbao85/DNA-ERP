/**
 * Hộp "Kiểm lại trước khi lưu" và "Lần nhập gần đây" của kho chuyền kiểm / đóng gói phải hiện MÃ LỆNH
 * (như tiêu đề màn), không hiện mã PI (quy ước 05/11).
 */
import { describe, expect, it, vi } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

vi.mock('../../../../components/LenhCode', () => ({
  useLenhCodeLookup: () => (c: string | null | undefined) => (c === 'PI-2026-001' ? 'PBA-1' : (c ?? '')),
}))
vi.mock('../../../../hooks/useFetch', () => ({
  useFetch: () => ({
    data: [{ id: '1', at: '2026-12-09T08:05:00', piCode: 'PI-2026-001', sku: 'SKU-A', pieceName: null, qty: 5, workerName: 'Hoa', enteredByName: 'Kho' }],
    isLoading: false,
    error: null,
  }),
}))
vi.mock('../../../../services/fg-entry-api', () => ({ getFgEntryRecent: vi.fn(), getFgWorkers: vi.fn() }))

import { FgConfirmDialog, FgRecentList } from './FgEntryParts'

describe('mã lệnh thay mã PI', () => {
  it('hộp xác nhận hiện mã lệnh', () => {
    const html = renderToStaticMarkup(createElement(FgConfirmDialog, {
      input: { workerName: 'Hoa', piCode: 'PI-2026-001', sku: 'SKU-A', qty: 3, unit: 'thùng' },
      busy: false, onConfirm: () => {}, onBack: () => {},
    }))
    expect(html).toContain('PBA-1')
    expect(html).not.toContain('PI-2026-001')
  })
  it('lần nhập gần đây hiện mã lệnh', () => {
    const html = renderToStaticMarkup(createElement(FgRecentList, { kind: 'PACKAGING', reloadKey: 0 }))
    expect(html).toContain('PBA-1')
    expect(html).not.toContain('PI-2026-001')
  })
})
