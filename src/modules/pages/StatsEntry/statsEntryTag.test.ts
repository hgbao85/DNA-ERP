import { describe, expect, it } from 'vitest'
import type { User } from '../../../context/AuthContext'
import type { BeEntryTag } from '../../../services/floor-entry-api'
import { statsEntryUrlForTag, tagTarget, TAG_NOT_ALLOWED_TEXT, urlWithoutParam } from './statsEntryModel'

const u = (p: Record<string, unknown>) => p as unknown as User

const tag = (p: Partial<BeEntryTag> = {}): BeEntryTag => ({
  workstationId: 'm1', workshopId: 'x1', stage: 'HAN', kind: 'PIECE', name: 'Bàn hàn 2', ...p,
})

describe('statsEntryUrlForTag (quét tem ở /floor)', () => {
  it('tài khoản có tổ (statsStages + mfgRole) -> phân hệ Sản xuất', () => {
    const url = statsEntryUrlForTag(u({ role: 'USER', mfgRole: 'THONG_KE', statsStages: ['HAN'] }), 'AB 12')
    expect(url).toBe('/?m=production&p=nhap-san-luong&ws=AB%2012')
  })

  it('thủ kho có statsStages -> phân hệ Kho đầu vào', () => {
    const url = statsEntryUrlForTag(u({ role: 'WAREHOUSE_STAFF', statsStages: ['PHOI'] }), 'T1')
    expect(url).toBe('/?m=inbound_warehouse&p=nhap-san-luong&ws=T1')
  })

  it('Admin (kể cả chưa có statsStages) -> phân hệ Admin', () => {
    expect(statsEntryUrlForTag(u({ role: 'ADMIN', statsStages: [] }), 'T1')).toBe('/?m=admin&p=nhap-san-luong&ws=T1')
  })

  it('không chuyển: công nhân, không có mã tem, không dùng được Nhập sản lượng', () => {
    expect(statsEntryUrlForTag(u({ mfgRole: 'HAN', isFloorWorker: true, statsStages: ['HAN'] }), 'T1')).toBeNull()
    expect(statsEntryUrlForTag(u({ mfgRole: 'THONG_KE', statsStages: ['HAN'] }), null)).toBeNull()
    expect(statsEntryUrlForTag(u({ role: 'WAREHOUSE_STAFF', statsStages: [] }), 'T1')).toBeNull()
    expect(statsEntryUrlForTag(null, 'T1')).toBeNull()
  })
})

describe('tagTarget', () => {
  it('tem máy / điểm: mở tab theo máy, chọn xưởng, tổ, máy; xoá công nhân, lệnh, SKU', () => {
    const t = tagTarget(tag(), ['machine', 'steel'])
    expect(t).toEqual({
      tab: 'machine', notice: 'Đã chọn theo tem: Bàn hàn 2',
      selection: { workshopId: 'x1', stage: 'HAN', workstationId: 'm1', workerId: null, productionInvoiceId: null, productionOrderId: null },
    })
  })

  it('tem Khu nhận sắt: mở tab Nhận sắt với xưởng chọn sẵn', () => {
    const t = tagTarget(tag({ kind: 'STEEL_RECEIVE', stage: 'PHOI', name: 'Khu nhận sắt' }), ['machine', 'steel'])
    expect(t).toEqual({ tab: 'steel', workshopId: 'x1', notice: 'Đã chọn theo tem: Khu nhận sắt' })
  })

  it('tài khoản không có tab tương ứng: báo lỗi, không đổi gì', () => {
    expect(tagTarget(tag({ kind: 'STEEL_RECEIVE' }), ['machine'])).toEqual({ tab: null, error: TAG_NOT_ALLOWED_TEXT })
    expect(tagTarget(tag({ kind: 'CUT' }), ['steel'])).toEqual({ tab: null, error: TAG_NOT_ALLOWED_TEXT })
  })
})

describe('urlWithoutParam', () => {
  it('bỏ ws, giữ tham số khác', () => {
    expect(urlWithoutParam('/', '?m=production&p=nhap-san-luong&ws=T1', 'ws')).toBe('/?m=production&p=nhap-san-luong')
    expect(urlWithoutParam('/', '?ws=T1', 'ws')).toBe('/')
  })
})
