import { describe, expect, it } from 'vitest'
import { hasUnsaved, trapIndex } from './dialogModel'

describe('hasUnsaved', () => {
  it('chưa sửa hoặc sửa rồi trả về như cũ thì không hỏi', () => {
    expect(hasUnsaved([], false)).toBe(false)
    expect(hasUnsaved([{ initial: 'a', last: 'a' }], false)).toBe(false)
  })
  it('có ô đổi, hoặc đã chọn ngày / ô tick thì hỏi', () => {
    expect(hasUnsaved([{ initial: '', last: '' }, { initial: '', last: 'x' }], false)).toBe(true)
    expect(hasUnsaved([], true)).toBe(true)
  })
})

describe('trapIndex', () => {
  it('chạy vòng ở hai mép', () => {
    expect(trapIndex(3, 2, false)).toBe(0)
    expect(trapIndex(3, 0, true)).toBe(2)
  })
  it('ở giữa để trình duyệt tự xử lý; con trỏ ngoài các ô thì vào ô đầu / cuối', () => {
    expect(trapIndex(3, 1, false)).toBeNull()
    expect(trapIndex(3, -1, false)).toBe(0)
    expect(trapIndex(3, -1, true)).toBe(2)
    expect(trapIndex(0, -1, false)).toBeNull()
  })
})
