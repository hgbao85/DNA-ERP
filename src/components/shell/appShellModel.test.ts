import { describe, expect, it } from 'vitest'
import { MODULE_META, displayName, findNavItem, hasAnyBadge, initialsOf } from './appShellModel'

describe('appShellModel', () => {
  it('mỗi phân hệ một màu nhấn riêng, chỉ dùng biến màu', () => {
    const metas = Object.values(MODULE_META)
    expect(new Set(metas.map(m => m.fg)).size).toBe(metas.length)
    for (const m of metas) {
      expect(m.fg).toMatch(/^var\(--fg-[0-9a-f]{6}\)$/)
      expect(m.bg).toMatch(/^var\(--bg-[0-9a-f]{6}\)$/)
    }
  })

  it('hasAnyBadge chỉ bật khi có số > 0', () => {
    expect(hasAnyBadge([{ key: 'a', items: [{ id: 'x', label: 'X' }, { id: 'y', label: 'Y', badge: 0 }] }])).toBe(false)
    expect(hasAnyBadge([{ key: 'a', items: [{ id: 'x', label: 'X' }] }, { key: 'b', items: [{ id: 'y', label: 'Y', badge: 3 }] }])).toBe(true)
  })

  it('findNavItem tìm qua mọi nhóm', () => {
    const groups = [{ key: 'a', items: [{ id: 'x', label: 'X' }] }, { key: 'b', label: 'B', items: [{ id: 'y', label: 'Y' }] }]
    expect(findNavItem(groups, 'y')?.label).toBe('Y')
    expect(findNavItem(groups, 'z')).toBeUndefined()
  })

  it('displayName bỏ phần lặp khi họ và tên đặt trùng nhau', () => {
    expect(displayName('qlsx qlsx')).toBe('qlsx')
    expect(displayName('boss boss')).toBe('boss')
    expect(displayName('Nguyễn Văn An')).toBe('Nguyễn Văn An')
    expect(displayName('An An An')).toBe('An An An')
    expect(displayName(undefined)).toBe('')
  })

  it('initialsOf lấy 2 chữ đầu của từ cuối', () => {
    expect(initialsOf('qlsx qlsx')).toBe('QL')
    expect(initialsOf('Nguyễn Văn An')).toBe('AN')
    expect(initialsOf(undefined)).toBe('')
  })
})
