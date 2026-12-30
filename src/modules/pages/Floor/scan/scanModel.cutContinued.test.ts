import { describe, expect, it } from 'vitest'
import { orderReportable } from './scanModel'

// Lỗi 2 (báo 28/11/2026): SKU đã huỷ mà QLSX cho cắt tiếp có floorStage FINISHED - màn quét hiện nhầm "quản lý chưa cho làm".
describe('orderReportable', () => {
  it('SKU đang chạy hoặc SKU cắt tiếp thì báo được; tạm dừng / kết thúc thường thì không', () => {
    expect(orderReportable({ floorStage: 'ACTIVE' })).toBe(true)
    expect(orderReportable({ floorStage: 'FINISHED', cutContinued: true })).toBe(true)
    expect(orderReportable({ floorStage: 'FINISHED' })).toBe(false)
    expect(orderReportable({ floorStage: 'PAUSED' })).toBe(false)
  })
})

