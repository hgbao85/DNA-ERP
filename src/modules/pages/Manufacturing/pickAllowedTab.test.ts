import { describe, it, expect } from 'vitest'
import { pickAllowedTab } from './pickAllowedTab'

describe('pickAllowedTab', () => {
  it('tab hợp lệ giữ nguyên', () => {
    expect(pickAllowedTab('b', ['a', 'b'], 'a')).toBe('b')
  })
  it('tab lạ rơi về tab mặc định của vai', () => {
    expect(pickAllowedTab('x', ['a', 'b'], 'b')).toBe('b')
  })
  it('tab mặc định không có trong menu thì lấy tab đầu', () => {
    expect(pickAllowedTab('x', ['a', 'b'], 'z')).toBe('a')
  })
})
