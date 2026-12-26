import { describe, expect, it } from 'vitest'
import { packsText, packsToQty, suggestPacks } from './issueQtyModel'

describe('cấp kèm đan theo hộp (đinh F10, 3358 cây / hộp)', () => {
  it('gợi ý làm tròn lên hộp chẵn', () => {
    expect(suggestPacks(821_280, 3358)).toBe(245)
    expect(suggestPacks(3358, 3358)).toBe(1)
    expect(suggestPacks(0, 3358)).toBe(0)
  })
  it('đổi số hộp ra cây, nhận nửa hộp, ô trống là 0', () => {
    expect(packsToQty('2', 3358)).toBe(6716)
    expect(packsToQty('0.5', 3358)).toBe(1679)
    expect(packsToQty('', 3358)).toBe(0)
    expect(packsToQty('-1', 3358)).toBe(0)
  })
  it('chữ số hộp', () => {
    expect(packsText(6716, 3358)).toBe('2 hộp')
    expect(packsText(1679, 3358)).toBe('0,5 hộp')
  })
})
