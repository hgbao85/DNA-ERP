import { describe, expect, it } from 'vitest'
import type { BossDeliveryRow, BossRejectionRow } from '../../../services/boss-api'
import {
  BOSS_NAV, buildBossQuery, buildRejectionQuery, digestResendText, pendingLines, pendingTotal, rejectionLenhText,
  rejectionRangeError, rejectionReasonText, rejectionSourceLabel, resolveBossPage, sortDeliveryRows,
} from './bossModel'

const pending = { skuNew: 2, productionOrders: { lenh: 2, sku: 4 }, deadlineChange: 1, orderCancel: 3, total: 999 }

describe('bossModel QA', () => {
  it('AC-5.1: menu đúng 10 mục, đúng thứ tự', () => {
    expect(BOSS_NAV.map((n) => n.label)).toEqual([
      'Xem nhanh', 'Tổng hợp chờ duyệt', 'Tổng hợp lệnh SX', 'Tiến độ theo ngày', 'Danh sách SKU',
      'Tổng hợp vật tư', 'Thiếu theo ngày', 'Tổng hợp kho', 'Lỗi KCS Phôi', 'Đã từ chối',
    ])
  })

  it('AC-3.1 + AC-5.4: ?p= sai, rỗng, null, viết hoa -> Xem nhanh; ?p= đúng giữ nguyên', () => {
    for (const bad of ['abc', '', null, undefined, 'XEM-NHANH']) expect(resolveBossPage(bad)).toBe('xem-nhanh')
    expect(resolveBossPage('da-tu-choi')).toBe('da-tu-choi')
  })

  it('AC-3.3: link thẻ 1 tới đúng trang chờ duyệt + đúng filter, không sót param trang trước', () => {
    const lines = pendingLines(pending)
    expect(lines.map((l) => l.target.filter)).toEqual(['sku-moi', 'lenh-sx', 'doi-moc', 'huy-lenh'])
    const q = new URLSearchParams(buildBossQuery('p=thong-ke&view=moc&filter=huy-lenh', lines[0].target))
    expect(q.get('p')).toBe('cho-duyet')
    expect(q.get('filter')).toBe('sku-moi')
    expect(q.has('view')).toBe(false)
  })

  it('AC-3.2: tổng thẻ 1 = số badge menu, tự cộng từ 4 số (không tin total của BE)', () => {
    expect(pendingTotal(pending)).toBe(2 + 4 + 1 + 3)
    expect(pendingTotal({ skuNew: 0, productionOrders: { lenh: 0, sku: 0 }, deadlineChange: 0, orderCancel: 0, total: 0 })).toBe(0)
  })

  it('AC-3.4: thẻ 2 xếp trễ trước kể cả khi sắp trễ đứng đầu mảng; cùng nhóm theo ngày tăng', () => {
    const r = (id: string, status: BossDeliveryRow['status'], daysLeft: number): BossDeliveryRow =>
      ({ piId: id, displayCode: id, skuCodes: [], deadline: '2026-12-10', daysLeft, status })
    const out = sortDeliveryRows([r('soon1', 'DUE_SOON', 0), r('late1', 'LATE', -1), r('soon2', 'DUE_SOON', 2), r('late3', 'LATE', -3)])
    expect(out.map((x) => x.piId)).toEqual(['late3', 'late1', 'soon1', 'soon2'])
  })

  it('AC-7.4: lý do rỗng / khoảng trắng -> "Không ghi lý do"; lý do có chữ được cắt khoảng trắng đầu cuối', () => {
    expect(rejectionReasonText('   ')).toBe('Không ghi lý do')
    expect(rejectionReasonText(null)).toBe('Không ghi lý do')
    expect(rejectionReasonText('  sai giá ')).toBe('sai giá')
  })

  it('ca biên: lệnh lấy từ nhật ký không mã (lấy từ nhật ký) -> "không còn"; mã toàn khoảng trắng cũng vậy', () => {
    expect(rejectionLenhText({ lenhDisplayCode: null })).toBe('không còn')
    expect(rejectionLenhText({ lenhDisplayCode: '  ' })).toBe('không còn')
    expect(rejectionLenhText({ lenhDisplayCode: 'LSX-1' })).toBe('LSX-1')
  })

  it('ca biên: nhãn "lấy từ nhật ký" chỉ có ở NHAT_KY', () => {
    expect(rejectionSourceLabel({ source: 'NHAT_KY' } as Pick<BossRejectionRow, 'source'>)).toBe('lấy từ nhật ký')
    expect(rejectionSourceLabel({ source: 'GHI_MOI' } as Pick<BossRejectionRow, 'source'>)).toBeNull()
  })

  it('AC-7.10: khoảng ngày sai báo lỗi; bắt đầu = kết thúc hoặc bỏ trống 1 đầu thì không lỗi', () => {
    expect(rejectionRangeError('2026-12-10', '2026-12-09')).toBe('Ngày bắt đầu phải trước ngày kết thúc')
    expect(rejectionRangeError('2026-12-10', '2026-12-10')).toBeNull()
    expect(rejectionRangeError('', '2026-12-10')).toBeNull()
  })

  it('AC-7.8: "Xem thêm" gửi cursor; trang đầu không có cursor; chuỗi cursor rỗng bị bỏ', () => {
    expect(buildRejectionQuery('SKU', '', '')).toEqual({ kind: 'SKU' })
    expect(buildRejectionQuery('LENH', '2026-12-01', '2026-12-10', 'abc')).toEqual({ kind: 'LENH', from: '2026-12-01', to: '2026-12-10', cursor: 'abc' })
    expect(buildRejectionQuery('LENH', '', '', '')).toEqual({ kind: 'LENH' })
  })

  it('ca biên: gửi lại tin sáng - đã gửi nêu số người + số mục; không gửi không để thủng câu', () => {
    expect(digestResendText({ sent: true, dayKey: '2026-12-10', recipients: 2, itemCount: 5 } as Parameters<typeof digestResendText>[0]))
      .toBe('Đã gửi lại tin sáng ngày 10/12 cho 2 người, 5 mục để biết.')
    expect(digestResendText({ sent: false, dayKey: '2026-12-10', recipients: 0, itemCount: 0, reason: '' } as Parameters<typeof digestResendText>[0]))
      .toBe('Chưa gửi tin sáng ngày 10/12: Không có gì để báo hôm nay.')
  })
})
