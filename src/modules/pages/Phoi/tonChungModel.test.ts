import { describe, expect, it } from 'vitest'
import {
  activeWorkshopId, buildReportBody, buildSubmitBody, isNegativeStock, needsWorkshopPick, parseReportQty, remainingNeed, summaryLine,
  withoutTonChung, workshopParam, type TonChungRecipe, type TonChungSummaryRow,
} from './tonChungModel'

const row = (over: Partial<TonChungSummaryRow>): TonChungSummaryRow => ({
  recipeId: 'r1', outputMaterialCode: 'SAT-042', outputMaterialName: 'Chốt Fi6', unit: 'kg', workshopId: 'w1', workshopName: 'Xưởng A',
  stock: 0, demand: 0, steps: [], ...over,
})

describe('withoutTonChung (AC15: tách khỏi danh sách theo lệnh)', () => {
  const recipes = new Map<string, TonChungRecipe>([
    ['r-on', { id: 'r-on', sharedPoolSince: '2026-12-07T01:30:00Z' }],
    ['r-off', { id: 'r-off', sharedPoolSince: null }],
  ])
  it('bỏ dòng của công thức đã bật, giữ công thức chưa bật và công thức không có trong map', () => {
    const items = [{ recipeId: 'r-on' }, { recipeId: 'r-off' }, { recipeId: 'r-lạ' }]
    expect(withoutTonChung(items, recipes).map(i => i.recipeId)).toEqual(['r-off', 'r-lạ'])
  })
  it('rỗng → rỗng', () => {
    expect(withoutTonChung([], recipes)).toEqual([])
  })
})

describe('remainingNeed / summaryLine (AC16)', () => {
  it('còn cần = nhu cầu − tồn (50 − 5 = 45)', () => {
    expect(remainingNeed({ stock: 5, demand: 50 })).toBe(45)
  })
  it('tồn dư → 0, không âm', () => {
    expect(remainingNeed({ stock: 80, demand: 50 })).toBe(0)
  })
  it('tồn ÂM làm số cần lớn hơn nhu cầu (tồn −5, nhu cầu 50 → 55)', () => {
    expect(remainingNeed({ stock: -5, demand: 50 })).toBe(55)
    expect(isNegativeStock({ stock: -5 })).toBe(true)
    expect(isNegativeStock({ stock: 0 })).toBe(false)
  })
  it('nhu cầu 0 → còn cần 0', () => {
    expect(remainingNeed({ stock: 0, demand: 0 })).toBe(0)
  })
  it('summaryLine ghi tồn, nhu cầu, còn cần kèm đơn vị', () => {
    expect(summaryLine(row({ stock: 5, demand: 50 }))).toBe('Tồn 5 kg · Nhu cầu 50 kg · Còn cần 45 kg')
  })
  it('summaryLine tồn âm: "Còn cần" lớn hơn nhu cầu; đơn vị cái', () => {
    expect(summaryLine(row({ stock: -5, demand: 50, unit: 'cái' }))).toBe('Tồn -5 cái · Nhu cầu 50 cái · Còn cần 55 cái')
  })
})

describe('parseReportQty (AC16: số cần 0 vẫn cho nhập, số báo phải nguyên ≥ 1)', () => {
  it('số nguyên hợp lệ', () => {
    expect(parseReportQty('100')).toBe(100)
    expect(parseReportQty('  7 ')).toBe(7)
  })
  it('số lẻ → bỏ phần lẻ; dấu phẩy thập phân', () => {
    expect(parseReportQty('2.9')).toBe(2)
    expect(parseReportQty('2,9')).toBe(2)
  })
  it('rỗng, 0, âm, chữ, 0,5 → null', () => {
    expect(parseReportQty('')).toBeNull()
    expect(parseReportQty('   ')).toBeNull()
    expect(parseReportQty('0')).toBeNull()
    expect(parseReportQty('0,5')).toBeNull()
    expect(parseReportQty('-3')).toBeNull()
    expect(parseReportQty('abc')).toBeNull()
  })
  it('báo được khi nhu cầu = 0: việc nhập không phụ thuộc remainingNeed', () => {
    expect(remainingNeed({ stock: 0, demand: 0 })).toBe(0)
    expect(parseReportQty('10')).toBe(10)
  })
})

describe('xưởng của lần báo (AC15, K4)', () => {
  it('BE trả "Chọn xưởng …" → cần chọn xưởng; lỗi khác / rỗng → không', () => {
    expect(needsWorkshopPick('Chọn xưởng để xem tồn chung')).toBe(true)
    expect(needsWorkshopPick('Không đủ quyền')).toBe(false)
    expect(needsWorkshopPick(null)).toBe(false)
    expect(needsWorkshopPick(undefined)).toBe(false)
    expect(needsWorkshopPick('')).toBe(false)
  })
  it('tài khoản có xưởng → không gửi workshopId (kể cả khi đã chọn)', () => {
    expect(workshopParam('w1', 'w2')).toBeUndefined()
  })
  it('tài khoản không xưởng → gửi xưởng đã chọn; chưa chọn → undefined', () => {
    expect(workshopParam(null, 'w2')).toBe('w2')
    expect(workshopParam(undefined, '')).toBeUndefined()
  })
  it('body báo / gửi KCS không có lệnh; workshopId chỉ có khi truyền', () => {
    expect(buildReportBody('r1', 'CAT' as never, 10)).toEqual({ recipeId: 'r1', step: 'CAT', qty: 10 })
    expect(buildReportBody('r1', 'CAT' as never, 10, 'w2')).toEqual({ recipeId: 'r1', step: 'CAT', qty: 10, workshopId: 'w2' })
    expect(buildSubmitBody('r1', 'CAT' as never)).toEqual({ recipeId: 'r1', step: 'CAT' })
    expect(buildSubmitBody('r1', 'CAT' as never, 'w2')).toEqual({ recipeId: 'r1', step: 'CAT', workshopId: 'w2' })
    expect('productionInvoiceId' in buildReportBody('r1', 'CAT' as never, 10)).toBe(false)
  })
  it('xưởng đang chọn: xưởng của tài khoản trước, rồi xưởng đã chọn, rồi rỗng', () => {
    expect(activeWorkshopId('w1', 'w2')).toBe('w1')
    expect(activeWorkshopId(null, 'w2')).toBe('w2')
    expect(activeWorkshopId(undefined, '')).toBe('')
  })
})
