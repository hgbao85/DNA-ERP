import { describe, expect, it } from 'vitest'
import {
  computeContainerLoad, contEquivalent, contHintText, fmtCont, fmtM3, isLoadContBlocking, isLoadContMissing, showLoadContMissingTag,
  type ContainerLoadInput,
} from './containerLoad'

const input = (l: number | null, w: number | null, h: number | null, boxesPerSet = 1, loadContManual: number | null = null): ContainerLoadInput => ({
  boxLengthCm: l, boxWidthCm: w, boxHeightCm: h, boxesPerSet, loadContManual,
})

describe('computeContainerLoad - bộ ví dụ dùng chung với BE', () => {
  const cases: Array<[string, number, number, number, number, number, number | null, number]> = [
    // [tên, dài, rộng, cao, số thùng/bộ, m³ cont, thể tích thùng mong đợi, load cont mong đợi]
    ['J55 thùng 90x75x125', 90, 75, 125, 1, 68, 0.8438, 80],
    ['85x80x100 (không bị lỗi số thực 99,999)', 85, 80, 100, 1, 68, 0.68, 100],
    ['50x40x85', 50, 40, 85, 1, 68, 0.17, 400],
    ['J55 bộ 2 thùng', 90, 75, 125, 2, 68, 0.8438, 40],
    ['kích thước lẻ 60,5x40,2x30,1', 60.5, 40.2, 30.1, 1, 68, 0.0732, 928],
    ['thùng 200x200x200', 200, 200, 200, 1, 68, 8, 8],
    ['thùng lớn hơn cont', 500, 500, 500, 1, 68, 125, 0],
  ]
  it.each(cases)('%s', (_name, l, w, h, n, cont, vol, load) => {
    const r = computeContainerLoad(input(l, w, h, n), cont)
    expect(r.boxVolumeM3).toBe(vol)
    expect(r.loadContFormula).toBe(load)
    expect(r.loadCont).toBe(load)
    expect(r.source).toBe('FORMULA')
  })

  it('số nhập tay thắng công thức nhưng công thức vẫn được tính', () => {
    const r = computeContainerLoad(input(90, 75, 125, 1, 75), 68)
    expect(r.loadCont).toBe(75)
    expect(r.source).toBe('MANUAL')
    expect(r.loadContFormula).toBe(80)
  })

  it('có số nhập tay mà chưa có kích thước thì vẫn dùng số nhập tay', () => {
    const r = computeContainerLoad(input(null, null, null, 1, 60), 68)
    expect(r.loadCont).toBe(60)
    expect(r.source).toBe('MANUAL')
    expect(r.loadContFormula).toBeNull()
  })

  it('thiếu một kích thước và không nhập tay thì chưa tính được', () => {
    const r = computeContainerLoad(input(90, 75, null), 68)
    expect(r.boxVolumeM3).toBeNull()
    expect(r.loadContFormula).toBeNull()
    expect(r.loadCont).toBeNull()
    expect(r.source).toBeNull()
  })

  it('thể tích cont 67,5 m³', () => {
    expect(computeContainerLoad(input(90, 75, 125), 67.5).loadCont).toBe(80)
    expect(computeContainerLoad(input(85, 80, 100), 67.5).loadCont).toBe(99)
  })
})

describe('contEquivalent / định dạng', () => {
  it('cont tương đương = số bộ ÷ load cont', () => {
    expect(contEquivalent(200, 80)).toBe(2.5)
    expect(contEquivalent(200, null)).toBeNull()
    expect(contEquivalent(200, 0)).toBeNull()
  })

  it('fmtCont dùng dấu phẩy, tối đa 2 số lẻ, số nhỏ không hiện thành 0', () => {
    expect(fmtCont(2.5)).toBe('2,5')
    expect(fmtCont(3)).toBe('3')
    expect(fmtCont(20 / 477)).toBe('0,04')
    expect(fmtCont(1 / 477)).toBe('< 0,01')
    expect(fmtCont(4 / 3)).toBe('1,33')
    expect(fmtCont(0.096)).toBe('0,1')
  })

  it('contHintText: "≈ N cont", số rất nhỏ thì "< 0,01 cont"', () => {
    expect(contHintText(20 / 477)).toBe('≈ 0,04 cont')
    expect(contHintText(1 / 477)).toBe('< 0,01 cont')
    expect(contHintText(2.5)).toBe('≈ 2,5 cont')
  })

  it('fmtM3 dùng dấu phẩy, tối đa 4 số lẻ', () => {
    expect(fmtM3(0.8438)).toBe('0,8438')
  })
})

describe('Việc 6 - thiếu số bộ / cont', () => {
  const full = { boxLengthCm: 120, boxWidthCm: 80, boxHeightCm: 60 }
  it('isLoadContMissing: null, 0, dưới 1 là thiếu; từ 1 trở lên là đủ', () => {
    expect(isLoadContMissing(null)).toBe(true)
    expect(isLoadContMissing(undefined)).toBe(true)
    expect(isLoadContMissing({ loadCont: null })).toBe(true)
    expect(isLoadContMissing({ loadCont: 0 })).toBe(true)
    expect(isLoadContMissing({ loadCont: 0.4 })).toBe(true)
    expect(isLoadContMissing({ loadCont: 1 })).toBe(false)
    expect(isLoadContMissing({ loadCont: 40 })).toBe(false)
  })
  it('isLoadContBlocking: khoá khi trống và thiếu kích thước (số thùng / bộ mặc định không tính)', () => {
    expect(isLoadContBlocking(null)).toBe(true)
    expect(isLoadContBlocking({ loadCont: null, boxLengthCm: 120, boxWidthCm: 80, boxHeightCm: null })).toBe(true)
    expect(isLoadContBlocking({ loadCont: 0, loadContManual: 0, boxLengthCm: null })).toBe(true)
  })
  it('isLoadContBlocking: đủ 3 kích thước mà load cont trống thì không khoá (để BE tính lại / báo lỗi)', () => {
    expect(isLoadContBlocking({ loadCont: null, ...full })).toBe(false)
    expect(isLoadContBlocking({ loadCont: 0, ...full })).toBe(false)
  })
  it('isLoadContBlocking: đã có số bộ / cont thì không khoá', () => {
    expect(isLoadContBlocking({ loadCont: 40 })).toBe(false)
  })
  it('showLoadContMissingTag: chỉ SKU đã duyệt / chờ Giám đốc mà còn trống', () => {
    expect(showLoadContMissingTag('APPROVED', { loadCont: null })).toBe(true)
    expect(showLoadContMissingTag('WAITING_BOSS_APPROVAL', null)).toBe(true)
    expect(showLoadContMissingTag('APPROVED', { loadCont: 80 })).toBe(false)
    expect(showLoadContMissingTag('IN_PROGRESS', { loadCont: null })).toBe(false)
  })
})
