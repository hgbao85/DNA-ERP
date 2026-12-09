import { describe, expect, it } from 'vitest'
import { STOPPED_EXPLAIN, stoppedSummary, stoppedViewLabel } from './floorStoppedSummary'

describe('băng lệnh tạm dừng', () => {
  it('tóm tắt 1 dòng ngắn theo số lệnh', () => {
    expect(stoppedSummary(1)).toBe('1 lệnh đang tạm dừng')
    expect(stoppedSummary(7)).toBe('7 lệnh đang tạm dừng')
  })
  it('nút Xem / Ẩn theo trạng thái mở', () => {
    expect(stoppedViewLabel(false)).toBe('Xem')
    expect(stoppedViewLabel(true)).toBe('Ẩn')
  })
  it('câu giải thích nhắc QLSX bấm Tiếp tục', () => {
    expect(STOPPED_EXPLAIN).toContain('Tiếp tục')
  })
})
