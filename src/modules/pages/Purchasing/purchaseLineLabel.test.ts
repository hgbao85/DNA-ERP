import { describe, expect, it } from 'vitest'
import { purchaseLineLabel, SHARED_POOL_LABEL } from './purchaseLineLabel'

describe('purchaseLineLabel (AC4, AC9)', () => {
  it('dòng sharedPool = true → "Mua tồn chung"', () => {
    expect(SHARED_POOL_LABEL).toBe('Mua tồn chung')
    expect(purchaseLineLabel({ sharedPool: true })).toBe('Mua tồn chung')
  })
  it('sharedPool false / thiếu / null → không nhãn (dòng thường, BE cũ)', () => {
    expect(purchaseLineLabel({ sharedPool: false })).toBeNull()
    expect(purchaseLineLabel({})).toBeNull()
    expect(purchaseLineLabel({ sharedPool: null })).toBeNull()
    expect(purchaseLineLabel(null)).toBeNull()
    expect(purchaseLineLabel(undefined)).toBeNull()
  })
})
