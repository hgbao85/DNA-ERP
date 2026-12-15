import { describe, expect, it } from 'vitest'
import { gopPhieuDaXuat, issueSlipContent, khoDangXem, khoThat } from './chonKhoModel'
import { fmtQty } from './slipPrintTemplate'
import type { IssueSlip } from '../../../services/issue-slips-api'
import type { ShippedBooking } from '../../../services/booking-shipments-api'

const slip = (id: string, code: string, issuedAt: string | null) => ({
  id, code, issuedAt, recipientName: 'An', signedSlipUrls: ['u1'],
  lines: [{ materialCode: 'VT1', qty: 2, unit: 'cái', lenhCode: null, kind: 'MATERIAL' }],
}) as unknown as IssueSlip

const bk = (id: string, shippedAt: string): ShippedBooking => ({
  id, bookingNo: 'BK-' + id, customerName: 'Khách A', warehouseCode: 'thanh-pham', shipSlipCode: 'XK-' + id,
  shipSlipUrls: ['a', 'b'], shippedAt, shippedByName: null, totalQty: 30,
})

describe('gopPhieuDaXuat', () => {
  it('gộp và sắp mới nhất trước', () => {
    const rows = gopPhieuDaXuat(
      [slip('1', 'XK-S1', '2026-12-01T08:00:00Z'), slip('2', 'XK-S2', '2026-12-03T08:00:00Z')],
      [bk('9', '2026-12-02T08:00:00Z')],
    )
    expect(rows.map(r => r.code)).toEqual(['XK-S2', 'XK-9', 'XK-S1'])
    expect(rows[1].content).toBe('Booking BK-9 · Khách A · 30 sản phẩm')
    expect(rows[1].signedUrls).toEqual(['a', 'b'])
  })
  it('route booking lỗi (null) vẫn còn phiếu vật tư', () => {
    expect(gopPhieuDaXuat([slip('1', 'XK-S1', null)], null).map(r => r.code)).toEqual(['XK-S1'])
  })
  it('cắt theo limit', () => {
    const many = Array.from({ length: 5 }, (_, i) => bk(String(i), `2026-12-0${i + 1}T00:00:00Z`))
    expect(gopPhieuDaXuat([], many, 3)).toHaveLength(3)
  })
})

describe('khoThat / khoDangXem', () => {
  const list = [
    { id: '1', code: 'a', name: 'A' },
    { id: '2', code: 'SCRAP', name: 'Phế', isVirtual: true },
    { id: '3', code: 'c', name: 'C', isActive: false },
  ]
  it('bỏ kho ảo và kho tắt', () => {
    expect(khoThat(list).map(w => w.code)).toEqual(['a'])
  })
  it('có scope thì dùng scope, bỏ qua lựa chọn', () => {
    expect(khoDangXem('a', khoThat(list), 'zzz')?.code).toBe('a')
  })
  it('không scope: chưa chọn -> null; chọn kho không còn -> null; chọn đúng -> kho đó', () => {
    expect(khoDangXem(null, khoThat(list), '')).toBeNull()
    expect(khoDangXem(null, khoThat(list), 'SCRAP')).toBeNull()
    expect(khoDangXem(null, khoThat(list), 'a')?.id).toBe('1')
  })
})

describe('số kiểu Việt ở nội dung phiếu và bản in', () => {
  it('nội dung phiếu: 2.22 -> 2,22; 1518 -> 1.518', () => {
    const s = { lines: [
      { materialCode: 'DAY-010', qty: 2.22, unit: 'Kg', lenhCode: null, kind: 'MATERIAL' },
      { materialCode: 'VT1', qty: 1518, unit: 'cái', lenhCode: null, kind: 'MATERIAL' },
    ] } as unknown as IssueSlip
    expect(issueSlipContent(s)).toBe('DAY-010 2,22 Kg; VT1 1.518 cái')
  })
  it('bản in: fmtQty có dấu nghìn và dấu phẩy thập phân', () => {
    expect(fmtQty(2.22)).toBe('2,22')
    expect(fmtQty(1518)).toBe('1.518')
  })
})
