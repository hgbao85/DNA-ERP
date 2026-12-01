import { describe, expect, it } from 'vitest'
import { cancelChipText, cancelHistoryLine } from './cancelHistoryModel'

const rec = (over = {}) => ({
  requestId: '1', lenhCode: 'LSX-01', cancelledAt: '2026-11-30T05:00:00.000Z', reason: 'Khách đổi mẫu', decisionNote: null, quantity: 50, ...over,
})

describe('cancelChipText', () => {
  it('không có lịch sử thì null', () => {
    expect(cancelChipText(undefined)).toBeNull()
    expect(cancelChipText([])).toBeNull()
  })
  it('một lần: lệnh, ngày, lý do', () => {
    expect(cancelChipText([rec()])).toMatch(/^Từng huỷ lệnh LSX-01 · \d{2}\/\d{2}\/2026 · Khách đổi mẫu$/)
  })
  it('nhiều lần: lấy lần đầu + "+N lần khác"', () => {
    const t = cancelChipText([rec(), rec({ lenhCode: 'LSX-00' }), rec({ lenhCode: 'LSX-99' })])
    expect(t).toContain('LSX-01')
    expect(t).toMatch(/ · \+2 lần khác$/)
  })
})

describe('cancelHistoryLine', () => {
  it('có ghi chú Sếp thì thêm', () => {
    expect(cancelHistoryLine(rec({ decisionNote: 'Đồng ý' }))).toContain('Ghi chú Sếp: Đồng ý')
  })
  it('không ghi chú thì bỏ', () => {
    expect(cancelHistoryLine(rec())).not.toContain('Ghi chú Sếp')
    expect(cancelHistoryLine(rec())).toContain('SL 50')
  })
})
