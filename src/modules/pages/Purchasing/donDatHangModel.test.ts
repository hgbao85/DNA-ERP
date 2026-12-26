import { describe, expect, it } from 'vitest'
import { orderItemSpecText } from './donDatHangModel'

// 26/12/2026 (lỗi E2): 2 cỡ cùng tên vật tư phải phân biệt được ở tab "Đơn của tôi".
describe('orderItemSpecText', () => {
  it('nệm 2 cỡ ra 2 chữ khác nhau', () => {
    expect(orderItemSpecText({ spec: '500x500x50', stockLengthMm: null })).toBe('500x500x50')
    expect(orderItemSpecText({ spec: '600x600x50', stockLengthMm: null })).toBe('600x600x50')
  })

  it('sắt cây ghép quy cách và chiều dài cây', () => {
    expect(orderItemSpecText({ spec: '10x29x0.8', stockLengthMm: 6000 })).toBe('10x29x0.8 · cây 6.000 mm')
    expect(orderItemSpecText({ spec: null, stockLengthMm: 6000 })).toBe('cây 6.000 mm')
  })

  it('không có quy cách thì chuỗi rỗng', () => {
    expect(orderItemSpecText({ spec: null, stockLengthMm: null })).toBe('')
  })
})
