import { describe, expect, it } from 'vitest'
import { distinctSkuName } from './skuLabel'

describe('distinctSkuName', () => {
  it('trùng mã thì null', () => {
    expect(distinctSkuName('I3 MỚI GP', 'I3 MỚI GP')).toBeNull()
  })

  it('trùng mã sau trim, không phân biệt hoa thường thì null', () => {
    expect(distinctSkuName('J55.C3 MỚI (3 GHẾ) GP', ' j55.c3 mới (3 ghế) gp ')).toBeNull()
  })

  it('tên rỗng / khoảng trắng / null / undefined thì null', () => {
    expect(distinctSkuName('I3', '')).toBeNull()
    expect(distinctSkuName('I3', '   ')).toBeNull()
    expect(distinctSkuName('I3', null)).toBeNull()
    expect(distinctSkuName('I3', undefined)).toBeNull()
  })

  it('tên dài hơn mã nhưng bắt đầu bằng mã vẫn trả tên', () => {
    expect(distinctSkuName('I3', 'I3 MỚI GP')).toBe('I3 MỚI GP')
  })

  it('tên khác hẳn thì trả tên đã trim', () => {
    expect(distinctSkuName('I3', '  Ghế xếp  ')).toBe('Ghế xếp')
  })
})
