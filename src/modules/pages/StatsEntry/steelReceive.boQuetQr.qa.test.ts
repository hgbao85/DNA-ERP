/**
 * QA 09/12/2026 - mục "Nhận sắt" của màn "Nhập sản lượng" thay tem "Khu nhận sắt" (tầng model, môi trường node).
 * AC49 / AC50 (nhận đúng số, nhận lệch), AC53 (số cây không hợp lệ không gõ / gửi được), AC54 (hộp xác nhận).
 * Lead chốt 09/12: tab BẮT nhập số cây đếm được, có nút "Đủ N cây", gõ 0 bị chặn bằng ZERO_RECEIVE_MESSAGE như màn cũ.
 * Không có bản nền cho FE: kiểm theo AC. Không lặp lại các ca đã có ở steelReceiveModel.test.ts.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { receiveVerdict, ZERO_RECEIVE_MESSAGE } from '../Floor/floorUi'
import { digitsOnly, receiveConfirm, receiveCountOf } from './steelReceiveModel'

describe('AC54: hộp xác nhận nhận sắt', () => {
  it('nhận đúng số xuất: câu nêu số xuất, không cảnh báo, không nhắc thiếu / thừa', () => {
    const v = receiveConfirm(10, 10)
    expect(v).toMatchObject({ count: 10, diff: 0, warn: false })
    expect(v.text).toContain('10 cây')
    expect(v.text).not.toMatch(/thiếu|thừa/)
  })

  it('nhận thiếu: nêu số đếm, số kho xuất, chênh lệch và cảnh báo báo kho + quản lý', () => {
    const v = receiveConfirm(8, 10)
    expect(v).toMatchObject({ count: 8, diff: -2, warn: true })
    expect(v.text).toContain('Nhận 8 cây')
    expect(v.text).toContain('kho xuất 10 cây')
    expect(v.text).toContain('thiếu 2 cây')
    expect(v.text).toMatch(/Kho và quản lý sẽ được báo/)
  })

  it('nhận thừa: chênh lệch dương, cảnh báo', () => {
    const v = receiveConfirm(11, 10)
    expect(v).toMatchObject({ count: 11, diff: 1, warn: true })
    expect(v.text).toContain('thừa 1 cây')
  })

  it('chênh lệch 1 cây ở số xuất rất nhỏ (xuất 1, nhận 2) vẫn cảnh báo, không làm tròn mất', () => {
    expect(receiveConfirm(2, 1)).toMatchObject({ diff: 1, warn: true })
  })
})

describe('AC49 / AC50: tab BẮT nhập số cây đếm được (không còn "để trống = đúng số xuất")', () => {
  it('nút "Đủ N cây" điền N: số này gửi được ngay và được xếp là đúng số xuất', () => {
    const issued = 12
    const filled = String(issued)
    expect(receiveCountOf(filled, issued)).toMatchObject({ count: 12, verdict: { kind: 'exact' } })
  })

  it('để trống: KHÔNG gửi được (count null), không tự coi là đúng số xuất', () => {
    expect(receiveCountOf('', 12).count).toBeNull()
    expect(receiveCountOf('   ', 12).count).toBeNull()
  })

  it('gõ 0 (kể cả 00, 000): chặn, hiện đúng câu cũ; câu nhắc báo thủ kho', () => {
    for (const t of ['0', '00', '000']) {
      const r = receiveCountOf(t, 12)
      expect(r.count).toBeNull()
      expect(r.verdict.kind).toBe('zero')
    }
    expect(ZERO_RECEIVE_MESSAGE).toBe('Không nhận được cây nào thì báo thủ kho, đừng xác nhận 0.')
  })

  it('số có 0 đứng đầu hiểu theo giá trị ("012" = 12 cây), gửi đúng số 12', () => {
    expect(receiveCountOf('012', 12)).toMatchObject({ count: 12, verdict: { kind: 'exact' } })
  })

  it('nhận lệch: gõ 11 khi xuất 12 là "short" gửi 11; gõ 13 là "over" gửi 13 (BE ghi đúng số gõ)', () => {
    expect(receiveCountOf('11', 12)).toMatchObject({ count: 11, verdict: { kind: 'short', diff: -1 } })
    expect(receiveCountOf('13', 12)).toMatchObject({ count: 13, verdict: { kind: 'over', diff: 1 } })
  })

  it('phán quyết dùng chung với màn cũ: cùng đầu vào, cùng kết quả', () => {
    for (const t of ['', '0', '5', '12', '20']) {
      expect(receiveCountOf(t, 12).verdict).toEqual(receiveVerdict(t, 12))
    }
  })
})

describe('AC53: số cây không hợp lệ không gõ được vào ô', () => {
  it('-1, 2.5, chữ: dấu trừ / dấu chấm / chữ bị bỏ khi gõ, nên không có đường gửi số âm hoặc lẻ', () => {
    expect(digitsOnly('-1')).toBe('1')
    expect(digitsOnly('2.5')).toBe('25')
    expect(digitsOnly('2,5')).toBe('25')
    expect(digitsOnly('abc')).toBe('')
    expect(receiveCountOf(digitsOnly('abc'), 10).count).toBeNull()
  })

  it('mọi số gửi được đều là số nguyên dương', () => {
    for (const t of ['1', '7', '012', '99999']) {
      const { count } = receiveCountOf(digitsOnly(t), 10)
      expect(Number.isInteger(count)).toBe(true)
      expect(count).toBeGreaterThan(0)
    }
  })

  it('ô giới hạn 5 chữ số: không dán được số quá lớn', () => {
    expect(digitsOnly('123456789')).toHaveLength(5)
  })
})

describe('AC54 (soát mã): hộp xác nhận ở màn có đủ mã lệnh, tên sắt, số xuất và nút "Đủ N cây"', () => {
  const src = readFileSync(resolve(__dirname, 'SteelReceiveTab.tsx'), 'utf8')

  it('hiện mã lệnh, loại sắt, số cây kho xuất; có nút "Đủ {số} cây"; có chống bấm 2 lần', () => {
    expect(src).toContain('issue.piCode')
    expect(src).toContain('issue.materialName')
    expect(src).toContain('issue.barCount')
    expect(src).toMatch(/Đủ \{issue\.barCount\} cây/)
    expect(src).toMatch(/lock\.current/)
  })

  it('gõ 0 hiện ZERO_RECEIVE_MESSAGE', () => {
    expect(src).toMatch(/ZERO_RECEIVE_MESSAGE/)
  })
})
