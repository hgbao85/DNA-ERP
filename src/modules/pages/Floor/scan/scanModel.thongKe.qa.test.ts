/**
 * UF2 - màn công nhân (`scanModel.ts`) khi xưởng bật thống kê nhập thay.
 * AC4: my-mode `canReport=false` thì khoá form báo + hiện câu lý do (BE trả lý do thì dùng, không có thì câu mặc định);
 * AC36: "Sản lượng của tôi" ghi "nhập bởi …" khi người lưu khác công nhân; Q9 / D9: ở xưởng bật không còn câu
 * "Đây là số được tính cho bạn".
 * Hàm mới chưa có (bản nền) thì ca đỏ vì "hàm chưa có", không vì lỗi biên dịch.
 */
import { describe, expect, it } from 'vitest'
import * as scanModel from './scanModel'

interface Contract {
  isStatsLocked: (mode: { canReport: boolean } | null | undefined) => boolean
  lockedReasonText: (reason: string | null | undefined) => string
  kcsCardNote: (statsLocked: boolean) => string
  doneByKindLines: (list: readonly { label: string; unit: string; qty: number }[] | null | undefined) => string[]
  kcsRowLabel: (kcs: { failedQty: number; shortQty: number } | null, isTeam: boolean | undefined) => string | null
  enteredByText: (r: { enteredByName?: string | null }, selfName: string | null | undefined) => string | null
}

const model = scanModel as unknown as Partial<Contract>

function need<K extends keyof Contract>(name: K): Contract[K] {
  const f = model[name]
  if (typeof f !== 'function') throw new Error(`scanModel.${String(name)} is not a function (hàm chưa có)`)
  return f as Contract[K]
}

describe('UF2 AC4 - my-mode: công nhân xưởng bật chỉ xem', () => {
  it('AC4: canReport=false → khoá form; canReport=true → form như cũ', () => {
    const locked = need('isStatsLocked')
    expect(locked({ canReport: false })).toBe(true)
    expect(locked({ canReport: true })).toBe(false)
  })

  it('AC4: chưa tải xong / lỗi tải my-mode → KHÔNG khoá (form như cũ, BE vẫn chặn ở route)', () => {
    const locked = need('isStatsLocked')
    expect(locked(null)).toBe(false)
    expect(locked(undefined)).toBe(false)
  })

  it('AC4: lý do BE trả thì hiện đúng câu đó; thiếu / trắng thì có câu mặc định nói rõ "thống kê"', () => {
    const reason = need('lockedReasonText')
    const bec = 'Xưởng Xưởng A đã chuyển sang thống kê nhập sản lượng; công nhân chỉ xem số của mình'
    expect(reason(bec)).toBe(bec)
    for (const empty of [null, undefined, '', '   ']) {
      const t = reason(empty)
      expect(t.trim()).not.toBe('')
      expect(t).toMatch(/thống kê/)
    }
  })
})

describe('UF2 AC36 - "nhập bởi" ở Sản lượng của tôi', () => {
  it('AC36: TK gộp nhập thay cho A1 → dòng của A1 ghi "nhập bởi <TK gộp>"', () => {
    expect(need('enteredByText')({ enteredByName: 'TK gộp' }, 'Nguyễn Văn An')).toBe('nhập bởi TK gộp')
  })

  it('AC36: tự báo (người lưu = chính mình, khác hoa thường / khoảng trắng) → không ghi "nhập bởi"', () => {
    const by = need('enteredByText')
    expect(by({ enteredByName: 'Nguyễn Văn An' }, 'Nguyễn Văn An')).toBeNull()
    expect(by({ enteredByName: ' nguyễn văn an ' }, 'Nguyễn Văn An')).toBeNull()
  })

  it('AC36: dữ liệu cũ (không có người lưu / trắng) → không ghi gì, không in "null"', () => {
    const by = need('enteredByText')
    expect(by({}, 'Nguyễn Văn An')).toBeNull()
    expect(by({ enteredByName: null }, 'Nguyễn Văn An')).toBeNull()
    expect(by({ enteredByName: '  ' }, 'Nguyễn Văn An')).toBeNull()
  })

  it('AC36: chưa biết tên mình thì vẫn ghi người lưu (không nuốt thông tin)', () => {
    expect(need('enteredByText')({ enteredByName: 'TK gộp' }, null)).toBe('nhập bởi TK gộp')
  })
})

describe('UF2 Q9 / D9 - câu số KCS và số đã làm ở xưởng bật', () => {
  it('Q9: xưởng bật → KHÔNG còn câu "Đây là số được tính cho bạn"; xưởng tắt giữ câu cũ', () => {
    const note = need('kcsCardNote')
    expect(note(true)).not.toMatch(/được tính cho bạn/)
    expect(note(true).trim()).not.toBe('')
    expect(note(false)).toBe('Đây là số được tính cho bạn.')
  })

  it('V3: số đã làm theo từng loại việc - 3 loại ra 3 dòng riêng, đúng đơn vị, KHÔNG có dòng tổng gộp đoạn + mảnh', () => {
    const lines = need('doneByKindLines')([
      { label: 'Cắt', unit: 'đoạn', qty: 12 },
      { label: 'Uốn', unit: 'đoạn', qty: 6 },
      { label: 'Mảnh Hàn', unit: 'mảnh', qty: 8 },
    ])
    expect(lines).toHaveLength(3)
    expect(lines[0]).toContain('12')
    expect(lines[0]).toContain('đoạn')
    expect(lines[1]).toContain('6')
    expect(lines[2]).toContain('8')
    expect(lines[2]).toContain('mảnh')
    expect(lines.join(' ')).not.toMatch(/26|18|tổng/i)
  })

  it('V3: BE cũ chưa trả (undefined / null / rỗng) hoặc loại việc 0 → không hiện dòng nào', () => {
    const f = need('doneByKindLines')
    expect(f(undefined)).toEqual([])
    expect(f(null)).toEqual([])
    expect(f([])).toEqual([])
    expect(f([{ label: 'Cắt', unit: 'đoạn', qty: 0 }])).toEqual([])
  })

  it('V3: số lớn có dấu phân cách vi-VN', () => {
    const [line] = need('doneByKindLines')([{ label: 'Cắt', unit: 'đoạn', qty: 12345 }])
    expect(line).toContain((12345).toLocaleString('vi-VN'))
  })

  it('AC36 / Q9: dòng của đợt cả tổ ghi số KCS là của tổ; dòng thường giữ nhãn "cả đợt"; chưa chấm thì không có nhãn', () => {
    const label = need('kcsRowLabel')
    const kcs = { failedQty: 1, shortQty: 2 }
    expect(label(kcs, true)).toMatch(/^Tổ:/)
    expect(label(kcs, true)).not.toMatch(/cả đợt/)
    expect(label(kcs, false)).toMatch(/^KCS chấm cả đợt:/)
    expect(label(kcs, undefined)).toMatch(/^KCS chấm cả đợt:/)
    expect(label(null, true)).toBeNull()
  })
})
