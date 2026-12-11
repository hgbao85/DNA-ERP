import { describe, expect, it } from 'vitest'
import { LOAD_CONT_MISSING_LABEL, computeContainerLoad, isLoadContBlocking, isLoadContMissing, showLoadContMissingTag } from './containerLoad'

describe('containerLoad QA (việc 6)', () => {
  it('AC-6.12: nhập tay 0,4 -> lưu thành 0 -> thiếu; nhập tay 0 -> thiếu; 1 -> đủ', () => {
    const r = computeContainerLoad({ boxLengthCm: null, boxWidthCm: null, boxHeightCm: null, boxesPerSet: 1, loadContManual: 0.4 }, 68)
    expect(isLoadContMissing({ loadCont: r.loadCont })).toBe(true)
    expect(isLoadContMissing({ loadCont: 0 })).toBe(true)
    expect(isLoadContMissing({ loadCont: 1 })).toBe(false)
    expect(isLoadContMissing(null)).toBe(true)
    expect(isLoadContMissing({ loadCont: Number.NaN })).toBe(true)
  })

  it('AC-6.8: nhãn "Thiếu số bộ / cont"', () => {
    expect(LOAD_CONT_MISSING_LABEL).toBe('Thiếu số bộ / cont')
  })

  it('AC-6.4: thùng thiếu 1 kích thước (dài / rộng / cao) và không nhập tay -> khoá', () => {
    const full = { loadCont: null, boxLengthCm: 90, boxWidthCm: 75, boxHeightCm: 125 }
    expect(isLoadContBlocking(full)).toBe(false)
    expect(isLoadContBlocking({ ...full, boxLengthCm: null })).toBe(true)
    expect(isLoadContBlocking({ ...full, boxWidthCm: 0 })).toBe(true)
    expect(isLoadContBlocking({ ...full, boxHeightCm: null })).toBe(true)
  })

  it('AC-6.2: thiếu kích thước nhưng đã nhập tay >= 1 -> không khoá', () => {
    expect(isLoadContBlocking({ loadCont: 12, loadContManual: 12, boxLengthCm: null })).toBe(false)
  })

  it('AC-6.8: nhãn ở danh sách chỉ cho SKU chờ Giám đốc / đã duyệt trống số; đang làm định mức thì không', () => {
    expect(showLoadContMissingTag('WAITING_BOSS_APPROVAL', { loadCont: null })).toBe(true)
    expect(showLoadContMissingTag('APPROVED', { loadCont: 0 })).toBe(true)
    expect(showLoadContMissingTag('APPROVED', { loadCont: 5 })).toBe(false)
    expect(showLoadContMissingTag('DRAFT', { loadCont: null })).toBe(false)
    expect(showLoadContMissingTag('PENDING_NORM', { loadCont: null })).toBe(false)
    expect(showLoadContMissingTag(null, { loadCont: null })).toBe(false)
    expect(showLoadContMissingTag(undefined, undefined)).toBe(false)
  })

  it('AC-6.11: thùng lớn hơn cont (công thức ra 0) -> thiếu', () => {
    const r = computeContainerLoad({ boxLengthCm: 500, boxWidthCm: 500, boxHeightCm: 500, boxesPerSet: 1, loadContManual: null }, 68)
    expect(isLoadContMissing({ loadCont: r.loadCont })).toBe(true)
  })
})
