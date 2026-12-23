import { describe, expect, it } from 'vitest'
import { isFractionalForCountable, issueInputMax, issueQtyFromInput, normalizeIssueInput } from './issueQtyModel'

describe('issueInputMax', () => {
  it('hàng đếm: bỏ phần lẻ của trần; hàng khác giữ nguyên', () => {
    expect(issueInputMax(11, true)).toBe(11)
    expect(issueInputMax(0.84, true)).toBe(0)
    expect(issueInputMax(2.5, false)).toBe(2.5)
    expect(issueInputMax(-3, false)).toBe(0)
  })
})

describe('normalizeIssueInput', () => {
  it('hàng đếm: gõ 0,5 hoặc 1,5 bị đưa về số nguyên', () => {
    expect(normalizeIssueInput('0.5', { countable: true, max: 1 })).toBe('0')
    expect(normalizeIssueInput('1.5', { countable: true, max: 5 })).toBe('1')
    expect(normalizeIssueInput('3', { countable: true, max: 5 })).toBe('3')
  })
  it('hàng đếm: vượt trần thì kẹp về trần', () => {
    expect(normalizeIssueInput('9', { countable: true, max: 1 })).toBe('1')
  })
  it('hàng đếm: ô rỗng giữ rỗng, số âm bị bỏ', () => {
    expect(normalizeIssueInput('', { countable: true, max: 1 })).toBe('')
    expect(normalizeIssueInput('-1', { countable: true, max: 1 })).toBeNull()
  })
  it('hàng kg cho 0,5; chặn quá 4 số lẻ', () => {
    expect(normalizeIssueInput('0.5', { countable: false, max: 3 })).toBe('0.5')
    expect(normalizeIssueInput('0.12345', { countable: false, max: 3 })).toBeNull()
    expect(normalizeIssueInput('7', { countable: false, max: 3 })).toBe('3')
  })
})

describe('issueQtyFromInput', () => {
  it('hàng đếm còn 1 (BE đã làm tròn 0,24 -> 1): mặc định 1, gõ 1,5 -> 1, gõ 0,5 -> 0', () => {
    expect(issueQtyFromInput(undefined, 1, true)).toBe(1)
    expect(issueQtyFromInput('1.5', 1, true)).toBe(1)
    expect(issueQtyFromInput('0.5', 1, true)).toBe(0)
  })
  it('kg: giữ số lẻ, kẹp trần', () => {
    expect(issueQtyFromInput('0.5', 3, false)).toBe(0.5)
    expect(issueQtyFromInput('5', 3.2, false)).toBe(3.2)
    expect(issueQtyFromInput(undefined, 0.24, false)).toBe(0.24)
  })
})

describe('isFractionalForCountable', () => {
  it('chỉ báo lẻ với hàng đếm', () => {
    expect(isFractionalForCountable('1.5', true)).toBe(true)
    expect(isFractionalForCountable('2', true)).toBe(false)
    expect(isFractionalForCountable('1.5', false)).toBe(false)
    expect(isFractionalForCountable('', true)).toBe(false)
  })
})
