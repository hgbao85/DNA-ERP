import { describe, expect, it } from 'vitest'
import { approvalQtyText } from './attachmentMeta'

// 26/12/2026 (lỗi E1): trang tệp đính kèm ghi số ĐẶT THỰC, không phải số còn cần mua.
describe('approvalQtyText', () => {
  it('dòng đã ký mà nhu cầu về 0 vẫn ghi số đã đặt', () => {
    expect(approvalQtyText({ purchaseQty: 100, unit: 'Cái' })).toBe('100 Cái')
  })

  it('số lẻ viết kiểu Việt', () => {
    expect(approvalQtyText({ purchaseQty: 1250.5, unit: 'Kg' })).toBe('1.250,5 Kg')
  })
})
