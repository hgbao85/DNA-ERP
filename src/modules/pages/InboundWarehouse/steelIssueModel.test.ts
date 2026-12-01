import { describe, expect, it } from 'vitest'
import { effectiveBarLen, lengthGuard, otherStockText, stockPendingHint } from './steelIssueModel'

const item = (lengths?: { lengthMm: number; requiredBars: number; issuedBars: number; physicalStockQty: number | null }[]) => ({ lengths })

describe('lengthGuard', () => {
  const one = item([{ lengthMm: 6050, requiredBars: 5, issuedBars: 0, physicalStockQty: 0 }])
  it('phương án 1 chiều dài 6050, nhập 6000 thì chặn', () => {
    const msg = lengthGuard(one, 6000)
    expect(msg).toContain('6050mm')
    expect(msg).toContain('không thêm cây 6000mm')
  })
  it('đúng chiều dài thì null', () => {
    expect(lengthGuard(one, 6050)).toBeNull()
  })
  it('phương án cũ không có chiều dài thì cho qua', () => {
    expect(lengthGuard(item(undefined), 6000)).toBeNull()
    expect(lengthGuard(item([]), 6000)).toBeNull()
  })
  it('2 chiều dài: cả hai đều được', () => {
    const two = item([
      { lengthMm: 5000, requiredBars: 1, issuedBars: 0, physicalStockQty: 1 },
      { lengthMm: 6050, requiredBars: 4, issuedBars: 0, physicalStockQty: 0 },
    ])
    expect(lengthGuard(two, 5000)).toBeNull()
    expect(lengthGuard(two, 6050)).toBeNull()
    expect(lengthGuard(two, 6000)).not.toBeNull()
  })
})

describe('stockPendingHint', () => {
  it('tồn 0 còn phải xuất thì báo chờ mua về', () => {
    expect(stockPendingHint({ lengthMm: 6050, requiredBars: 5, issuedBars: 1, physicalStockQty: 0 })).toBe('chưa có cây 6050mm, chờ mua về')
  })
  it('đã xuất đủ hoặc có tồn thì không báo', () => {
    expect(stockPendingHint({ lengthMm: 6050, requiredBars: 5, issuedBars: 5, physicalStockQty: 0 })).toBeNull()
    expect(stockPendingHint({ lengthMm: 6050, requiredBars: 5, issuedBars: 0, physicalStockQty: 3 })).toBeNull()
    expect(stockPendingHint({ lengthMm: 6050, requiredBars: 5, issuedBars: 0, physicalStockQty: null })).toBeNull()
  })
})

describe('otherStockText', () => {
  it('có otherStock thì liệt kê', () => {
    const t = otherStockText({ otherStock: [{ lengthMm: 6000, qty: 4 }] })
    expect(t).toContain('4 cây 6.000mm')
    expect(t).toContain('không dùng cho lệnh này')
  })
  it('rỗng / thiếu / qty 0 thì null', () => {
    expect(otherStockText({})).toBeNull()
    expect(otherStockText({ otherStock: [] })).toBeNull()
    expect(otherStockText({ otherStock: [{ lengthMm: 6000, qty: 0 }] })).toBeNull()
  })
})

describe('cây lẻ', () => {
  it('stockPendingHint cây lẻ không ghi chờ mua về', () => {
    const t = stockPendingHint({ lengthMm: 5000, requiredBars: 2, issuedBars: 0, physicalStockQty: 0 }, true)
    expect(t).toContain('trong kho Phôi')
    expect(t).toContain('tính lại phương án')
    expect(t).not.toContain('chờ mua về')
  })
  it('lengthGuard phương án chỉ có cây lẻ không ghi chờ mua về', () => {
    const msg = lengthGuard({ bestStockLengthMm: 6050, lengths: [{ lengthMm: 5000, requiredBars: 1, issuedBars: 0, physicalStockQty: 0 }] }, 6000)
    expect(msg).toContain('chưa có trong kho Phôi')
    expect(msg).not.toContain('chờ Mua hàng')
  })
})

describe('effectiveBarLen', () => {
  const two = item([
    { lengthMm: 5000, requiredBars: 1, issuedBars: 0, physicalStockQty: 1 },
    { lengthMm: 6050, requiredBars: 4, issuedBars: 0, physicalStockQty: 0 },
  ])
  const one = item([{ lengthMm: 6050, requiredBars: 5, issuedBars: 0, physicalStockQty: 0 }])
  it('chưa chọn thì dùng đề xuất', () => {
    expect(effectiveBarLen(two, undefined, 6050)).toBe('6050')
  })
  it('đã chọn và có trong phương án thì giữ', () => {
    expect(effectiveBarLen(two, '5000', 6050)).toBe('5000')
  })
  it('đã chọn ở lệnh khác, không có trong phương án này thì dùng đề xuất', () => {
    expect(effectiveBarLen(one, '5000', 6050)).toBe('6050')
  })
  it('phương án cũ không có chiều dài thì giữ giá trị nhập tay', () => {
    expect(effectiveBarLen(item(undefined), '6100', 6000)).toBe('6100')
  })
})
