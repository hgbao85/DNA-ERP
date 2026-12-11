import { describe, expect, it } from 'vitest'
import type { BossDeliveryRow, BossRejectionRow } from '../../../services/boss-api'
import {
  BOSS_NAV,
  BOSS_NAV_GROUPS,
  BOSS_OTHER_MODULES,
  overviewSubtitle,
  pendingRowParts,
  bossMenuQuery,
  buildBossQuery,
  MATERIALS_DUE_TARGET,
  buildRejectionQuery,
  deliveryDaysText,
  deliveryHeadline,
  deliveryUnknownText,
  digestResendText,
  isBossPage,
  materialDaysText,
  materialsHeadline,
  mergeRejectionPages,
  pendingLines,
  pendingSummaryText,
  pendingTotal,
  rejectionLenhText,
  rejectionRangeError,
  rejectionReasonText,
  rejectionSkuMeta,
  rejectionSkuTitle,
  rejectionSourceLabel,
  resolveBossPage,
  sortDeliveryRows,
} from './bossModel'
import { canOpenModule, isModuleImplemented } from '../../../components/moduleSelectorAccess'

const pending = { skuNew: 2, productionOrders: { lenh: 2, sku: 4 }, deadlineChange: 1, orderCancel: 0, total: 7 }

describe('menu Giám đốc', () => {
  it('Xem nhanh đứng đầu, 6 mục cũ giữ thứ tự, đủ 10 mục', () => {
    const ids = BOSS_NAV.map(n => n.id)
    expect(ids[0]).toBe('xem-nhanh')
    const old = ['cho-duyet', 'thong-ke', 'tien-do-theo-ngay', 'sku-list', 'vat-tu', 'kho']
    expect(ids.filter(i => old.includes(i))).toEqual(old)
    expect(ids).toEqual(expect.arrayContaining(['thieu-theo-ngay', 'loi-kcs-phoi', 'da-tu-choi']))
    expect(ids).toHaveLength(10)
    expect(BOSS_NAV[0].label).toBe('Xem nhanh')
  })

  it('không có ?p= hoặc p lạ thì vào Xem nhanh; link mới mở đúng trang', () => {
    expect(resolveBossPage(null)).toBe('xem-nhanh')
    expect(resolveBossPage('abc')).toBe('xem-nhanh')
    expect(resolveBossPage('xem-nhanh')).toBe('xem-nhanh')
    expect(resolveBossPage('thieu-theo-ngay')).toBe('thieu-theo-ngay')
    expect(resolveBossPage('loi-kcs-phoi')).toBe('loi-kcs-phoi')
    expect(resolveBossPage('da-tu-choi')).toBe('da-tu-choi')
    expect(isBossPage('cho-duyet')).toBe(true)
    expect(isBossPage(null)).toBe(false)
  })

  it('buildBossQuery đặt p + đúng filter / view, bỏ mọi param của trang trước (chỉ giữ m)', () => {
    expect(buildBossQuery('m=boss&p=xem-nhanh', { page: 'cho-duyet', filter: 'lenh-sx' })).toBe('m=boss&p=cho-duyet&filter=lenh-sx')
    expect(buildBossQuery('m=boss&p=cho-duyet&filter=huy-lenh', { page: 'thong-ke', view: 'moc' })).toBe('m=boss&p=thong-ke&view=moc')
    expect(buildBossQuery('m=boss&p=thong-ke&view=moc', { page: 'vat-tu' })).toBe('m=boss&p=vat-tu')
    expect(buildBossQuery('m=boss&p=cho-duyet&focus=SKU:1', { page: 'thong-ke' })).toBe('m=boss&p=thong-ke')
  })

  it('bossMenuQuery chỉ giữ m và p', () => {
    expect(bossMenuQuery('m=boss&p=cho-duyet&filter=lenh-sx&view=moc&focus=SKU:1', 'vat-tu')).toBe('m=boss&p=vat-tu')
    expect(bossMenuQuery('', 'kho')).toBe('p=kho')
  })

  it('thẻ vật tư mở màn Vật tư cần về của Kế hoạch SX', () => {
    expect(MATERIALS_DUE_TARGET.href).toBe('/?m=production_plan&p=vat-tu-can-ve&view=all')
  })

  it('dòng SKU bỏ tên khi trùng mã (không phân biệt hoa thường, bỏ khoảng trắng)', () => {
    expect(rejectionSkuTitle({ skuCode: 'MY-313', skuName: ' my-313 ' } as never)).toBe('MY-313')
    expect(rejectionSkuTitle({ skuCode: 'MY-313', skuName: 'Bàn tròn' } as never)).toBe('MY-313 · Bàn tròn')
  })
})

describe('thẻ 1: chờ duyệt', () => {
  it('chữ đúng theo AC-3.2', () => {
    expect(pendingSummaryText(pending)).toBe('SKU mới 2 · Lệnh SX 2 lệnh (4 SKU) · Đổi mốc 1 · Huỷ lệnh 0')
    expect(pendingTotal(pending)).toBe(7)
  })

  it('mỗi dòng trỏ đúng nút lọc của Tổng hợp chờ duyệt', () => {
    const lines = pendingLines(pending)
    expect(lines.map(l => l.target)).toEqual([
      { page: 'cho-duyet', filter: 'sku-moi' },
      { page: 'cho-duyet', filter: 'lenh-sx' },
      { page: 'cho-duyet', filter: 'doi-moc' },
      { page: 'cho-duyet', filter: 'huy-lenh' },
    ])
    expect(lines.map(l => l.count)).toEqual([2, 4, 1, 0])
  })
})

describe('thẻ 2: hạn giao', () => {
  const row = (over: Partial<BossDeliveryRow>): BossDeliveryRow => ({
    piId: 'p', displayCode: 'LSX-1', skuCodes: ['A'], deadline: '2026-12-10', daysLeft: 0, status: 'DUE_SOON', ...over,
  })

  it('tiêu đề và Không có', () => {
    expect(deliveryHeadline({ late: 1, dueSoon: 1, unknown: 0, rows: [] })).toBe('Trễ 1 lệnh · Sắp trễ 1 lệnh')
    expect(deliveryHeadline({ late: 0, dueSoon: 0, unknown: 0, rows: [] })).toBe('Không có')
  })

  it('câu "chưa biết" chỉ khi unknown > 0', () => {
    expect(deliveryUnknownText({ late: 0, dueSoon: 0, unknown: 1, rows: [] })).toBe('Chưa biết tình trạng đóng gói của 1 lệnh')
    expect(deliveryUnknownText({ late: 0, dueSoon: 0, unknown: 0, rows: [] })).toBeNull()
  })

  it('xếp trễ trước, trễ nhiều lên đầu, không đổi mảng gốc', () => {
    const rows = [
      row({ displayCode: 'B', status: 'DUE_SOON', daysLeft: 2 }),
      row({ displayCode: 'A1', status: 'LATE', daysLeft: -1 }),
      row({ displayCode: 'A3', status: 'LATE', daysLeft: -3 }),
      row({ displayCode: 'C', status: 'DUE_SOON', daysLeft: 1 }),
    ]
    expect(sortDeliveryRows(rows).map(r => r.displayCode)).toEqual(['A3', 'A1', 'C', 'B'])
    expect(rows[0].displayCode).toBe('B')
  })

  it('chữ số ngày', () => {
    expect(deliveryDaysText({ status: 'LATE', daysLeft: -1 })).toBe('Trễ 1 ngày')
    expect(deliveryDaysText({ status: 'DUE_SOON', daysLeft: 2 })).toBe('Còn 2 ngày')
    expect(deliveryDaysText({ status: 'DUE_SOON', daysLeft: 0 })).toBe('Hạn giao hôm nay')
  })
})

describe('thẻ 3: vật tư', () => {
  it('tiêu đề và Không có', () => {
    expect(materialsHeadline({ overdue: 1, deadlineToday: 1, rows: [] })).toBe('Quá hạn 1 · Hạn hôm nay 1')
    expect(materialsHeadline({ overdue: 0, deadlineToday: 0, rows: [] })).toBe('Không có')
  })
  it('chữ số ngày', () => {
    expect(materialDaysText({ daysLeft: -2 })).toBe('Quá hạn 2 ngày')
    expect(materialDaysText({ daysLeft: 0 })).toBe('Hạn chót hôm nay')
  })
})

describe('Đã từ chối', () => {
  const sku = { skuCode: 'MY-313', skuName: 'Bàn tròn', quantity: 120, poCode: 'PO-01', customerName: 'Khách A' }
  const r = (over: Partial<BossRejectionRow>): BossRejectionRow => ({
    id: '1', kind: 'SKU', rejectedAt: '2026-12-10T02:15:00Z', reason: 'Sai màu', rejectedByName: 'G', lenhDisplayCode: null, skus: [sku], source: 'GHI_MOI', ...over,
  })

  it('lý do trống / khoảng trắng / null -> Không ghi lý do', () => {
    expect(rejectionReasonText('Sai màu')).toBe('Sai màu')
    expect(rejectionReasonText('   ')).toBe('Không ghi lý do')
    expect(rejectionReasonText('')).toBe('Không ghi lý do')
    expect(rejectionReasonText(null)).toBe('Không ghi lý do')
    expect(rejectionReasonText(undefined)).toBe('Không ghi lý do')
  })

  it('mã lệnh cũ không có mã -> không còn', () => {
    expect(rejectionLenhText(r({ lenhDisplayCode: 'LSX-A + LSX-B' }))).toBe('LSX-A + LSX-B')
    expect(rejectionLenhText(r({ lenhDisplayCode: null }))).toBe('không còn')
  })

  it('dòng SKU: tên + phần phụ bỏ ô trống', () => {
    expect(rejectionSkuTitle(sku)).toBe('MY-313 · Bàn tròn')
    expect(rejectionSkuTitle({ ...sku, skuName: '' })).toBe('MY-313')
    expect(rejectionSkuMeta(sku)).toBe('SL 120 · PO-01 · Khách A')
    expect(rejectionSkuMeta({ ...sku, quantity: null, poCode: null, customerName: null })).toBe('')
  })

  it('nhãn lấy từ nhật ký', () => {
    expect(rejectionSourceLabel({ source: 'NHAT_KY' })).toBe('lấy từ nhật ký')
    expect(rejectionSourceLabel({ source: 'GHI_MOI' })).toBeNull()
  })

  it('khoảng ngày: từ sau đến thì báo; trống 1 đầu hoặc bằng nhau thì được', () => {
    expect(rejectionRangeError('2026-12-10', '2026-12-01')).toBe('Ngày bắt đầu phải trước ngày kết thúc')
    expect(rejectionRangeError('2026-12-01', '2026-12-10')).toBeNull()
    expect(rejectionRangeError('2026-12-10', '2026-12-10')).toBeNull()
    expect(rejectionRangeError('', '2026-12-10')).toBeNull()
    expect(rejectionRangeError('', '')).toBeNull()
  })

  it('tham số gọi API bỏ phần trống', () => {
    expect(buildRejectionQuery('SKU', '', '')).toEqual({ kind: 'SKU' })
    expect(buildRejectionQuery('LENH', '2026-12-01', '2026-12-10', 'abc')).toEqual({ kind: 'LENH', from: '2026-12-01', to: '2026-12-10', cursor: 'abc' })
    expect(buildRejectionQuery('LENH', '', '2026-12-10', null)).toEqual({ kind: 'LENH', to: '2026-12-10' })
  })

  it('nối trang bỏ dòng trùng id, giữ thứ tự', () => {
    const merged = mergeRejectionPages([r({ id: '1' }), r({ id: '2' })], [r({ id: '2' }), r({ id: '3' })])
    expect(merged.map(x => x.id)).toEqual(['1', '2', '3'])
  })
})

describe('gửi lại tin sáng', () => {
  it('đã gửi', () => {
    expect(digestResendText({ dayKey: '2026-12-10', recipients: 2, itemCount: 3, sent: true, reason: null }))
      .toBe('Đã gửi lại tin sáng ngày 10/12 cho 2 người, 3 mục để biết.')
  })
  it('không gửi: nêu lý do của BE, thiếu thì câu mặc định', () => {
    expect(digestResendText({ dayKey: '2026-12-10', recipients: 0, itemCount: 0, sent: false, reason: 'Không có gì để báo hôm nay' }))
      .toBe('Chưa gửi tin sáng ngày 10/12: Không có gì để báo hôm nay.')
    expect(digestResendText({ dayKey: '2026-12-10', recipients: 0, itemCount: 0, sent: false, reason: null }))
      .toBe('Chưa gửi tin sáng ngày 10/12: Không có gì để báo hôm nay.')
  })
})

describe('nhóm menu Giám đốc', () => {
  it('mỗi mục đúng 1 nhóm, nhóm liền nhau theo thứ tự, đủ 4 nhóm', () => {
    const keys = BOSS_NAV_GROUPS.map(g => g.key)
    expect(keys).toHaveLength(4)
    expect(BOSS_NAV.every(n => keys.includes(n.group))).toBe(true)
    const order = BOSS_NAV.map(n => keys.indexOf(n.group))
    expect(order).toEqual([...order].sort((a, b) => a - b))
    expect(BOSS_NAV.filter(n => n.group === 'dieu-hanh').map(n => n.id)).toEqual(['xem-nhanh', 'cho-duyet'])
    expect(BOSS_NAV.filter(n => n.group === 'chat-luong').map(n => n.id)).toEqual(['loi-kcs-phoi', 'da-tu-choi'])
  })
})

describe('dòng chờ duyệt tách nhãn / số + phụ đề Xem nhanh', () => {
  it('Lệnh SX có chi tiết "N lệnh (M SKU)", số = số SKU', () => {
    const rows = pendingRowParts(pending)
    expect(rows.map(r => [r.label, r.count])).toEqual([['SKU mới', 2], ['Lệnh SX', 4], ['Đổi mốc', 1], ['Huỷ lệnh', 0]])
    expect(rows[1].detail).toBe('2 lệnh (4 SKU)')
    expect(rows[0].detail).toBeNull()
  })
  it('phụ đề có thứ, ngày và giờ', () => {
    expect(overviewSubtitle(new Date(2026, 11, 11, 8, 5))).toBe('Tình hình hôm nay, Thứ Sáu 11/12/2026 · cập nhật lúc 08:05')
  })
})

describe('BOSS_OTHER_MODULES (11/12/2026 bỏ trang chọn phân hệ)', () => {
  it('đủ 5 phân hệ, đúng thứ tự cũ, Giám đốc thuần mở được hết', () => {
    expect(BOSS_OTHER_MODULES.map(m => m.id)).toEqual(['sales', 'production_plan', 'purchasing', 'inbound_warehouse', 'production'])
    const boss = { role: 'BOSS', mfgRole: null }
    for (const m of BOSS_OTHER_MODULES) {
      expect(isModuleImplemented(m.id)).toBe(true)
      expect(canOpenModule(m.id, boss)).toBe(true)
    }
  })
})
