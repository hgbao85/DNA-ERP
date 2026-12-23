import { describe, expect, it } from 'vitest'
import { packableNow, packLimitReason } from './packLimitModel'

const base = { totalQty: 295, packedQty: 23, remainingQty: 272 }

describe('số thùng đóng được ngay', () => {
  it('KCS chuyền kiểm mới duyệt một phần: chặn theo số BE trả, nói rõ lý do', () => {
    const p = { ...base, availableQty: 2, setsPassed: 15, inTransitQty: 0 }
    expect(packableNow(p)).toBe(2)
    expect(packLimitReason(p)).toBe('KCS chuyền kiểm mới duyệt 15/295 bộ')
  })
  it('KCS đã duyệt đủ, chỉ vướng hàng đang chuyển tới: không đổ cho KCS', () => {
    const p = { ...base, availableQty: 270, setsPassed: 295, inTransitQty: 2 }
    expect(packLimitReason(p)).toBe('2 bộ đã đóng gói đang chuyển từ kho khác tới')
  })
  it('vướng cả hai: nêu cả hai', () => {
    expect(packLimitReason({ ...base, availableQty: 2, setsPassed: 15, inTransitQty: 2 })).toMatch(/duyệt 15\/295 bộ; 2 bộ đã đóng gói/)
  })
  it('đóng được hết phần còn lại, hoặc không chặn theo KCS: không có câu giải thích', () => {
    expect(packLimitReason({ ...base, availableQty: 272, setsPassed: null, inTransitQty: 0 })).toBeNull()
  })
  it('BE bản cũ không trả availableQty: giữ như trước', () => {
    expect(packableNow(base)).toBe(272)
    expect(packLimitReason(base)).toBeNull()
    expect(packableNow(null)).toBe(0)
  })
})
