import { describe, it, expect } from 'vitest'
import { pickSubTab } from './pickSubTab'

describe('pickSubTab', () => {
  const allowed = ['son', 'pallet', 'dan'] as const
  it('lấy sub hợp lệ', () => expect(pickSubTab('pallet', allowed)).toBe('pallet'))
  it('sub không được phép thì tab đầu', () => expect(pickSubTab('sat', allowed)).toBe('son'))
  it('không có sub thì tab đầu', () => {
    expect(pickSubTab(null, allowed)).toBe('son')
    expect(pickSubTab('', allowed)).toBe('son')
  })
})
