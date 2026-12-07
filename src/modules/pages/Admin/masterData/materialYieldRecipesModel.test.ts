import { describe, expect, it } from 'vitest'
import {
  backendErrorText, formatSharedPoolSince, isSharedPoolOn, recomputeResultLines, sharedPoolColumnText, sharedPoolPatchValue,
} from './materialYieldRecipesModel'

describe('giờ bật tồn chung (AC1)', () => {
  it('định dạng theo giờ VN: 2026-12-07T01:30:00Z → 07/12/2026 08:30', () => {
    expect(formatSharedPoolSince('2026-12-07T01:30:00Z')).toBe('07/12/2026 08:30')
  })
  it('qua nửa đêm UTC sang ngày VN kế tiếp: 17:30Z → 00:30 ngày sau', () => {
    expect(formatSharedPoolSince('2026-12-31T17:30:00Z')).toBe('01/01/2027 00:30')
  })
  it('null / rỗng / sai → rỗng', () => {
    expect(formatSharedPoolSince(null)).toBe('')
    expect(formatSharedPoolSince('')).toBe('')
    expect(formatSharedPoolSince('không phải ngày')).toBe('')
  })
  it('cột bảng: chưa bật → "Theo lệnh"; đã bật → "Bật từ <giờ VN>"', () => {
    expect(sharedPoolColumnText(null)).toBe('Theo lệnh')
    expect(sharedPoolColumnText(undefined)).toBe('Theo lệnh')
    expect(sharedPoolColumnText('2026-12-07T01:30:00Z')).toBe('Bật từ 07/12/2026 08:30')
  })
})

describe('sharedPoolPatchValue (chỉ gửi khi Admin đổi ô)', () => {
  it('chưa bật + ô không đổi (false) → không gửi', () => {
    expect(sharedPoolPatchValue(false, null)).toBeUndefined()
  })
  it('đã bật + ô không đổi (true) → không gửi', () => {
    expect(sharedPoolPatchValue(true, '2026-12-07T01:30:00Z')).toBeUndefined()
  })
  it('chưa bật + Admin tick → gửi true', () => {
    expect(sharedPoolPatchValue(true, null)).toBe(true)
  })
  it('đã bật + Admin bỏ tick → gửi false', () => {
    expect(sharedPoolPatchValue(false, '2026-12-07T01:30:00Z')).toBe(false)
  })
  it('giá trị không phải boolean (ô không có trong form) → không gửi', () => {
    expect(sharedPoolPatchValue(undefined, null)).toBeUndefined()
    expect(sharedPoolPatchValue('true', null)).toBeUndefined()
    expect(isSharedPoolOn('2026-12-07T01:30:00Z')).toBe(true)
    expect(isSharedPoolOn(null)).toBe(false)
  })
})

describe('câu lỗi BE (AC1, AC2)', () => {
  it('hiện nguyên văn câu 400 của BE; không có thì dùng câu dự phòng', () => {
    expect(backendErrorText(new Error('Vật tư ra đang tick "đi kèm đan" ở SKU X'), 'Lưu lỗi')).toBe('Vật tư ra đang tick "đi kèm đan" ở SKU X')
    expect(backendErrorText(new Error(''), 'Lưu lỗi')).toBe('Lưu lỗi')
    expect(backendErrorText('chuỗi', 'Lưu lỗi')).toBe('Lưu lỗi')
  })
})

describe('recomputeResultLines ("Tính mua tồn chung" từng xưởng)', () => {
  it('không có xưởng → một câu thông báo', () => {
    expect(recomputeResultLines({ workshops: [] })).toEqual(['Không có xưởng nào cần tính mua tồn chung.'])
  })
  it('mỗi xưởng một dòng đầu + mỗi vật tư một dòng; thêm / giảm / không đổi', () => {
    const lines = recomputeResultLines({
      workshops: [
        {
          workshopName: 'Phú An',
          inputs: [
            { materialCode: 'SAT-PHI-6', need: 45.45, available: 5, incoming: 0, added: 36 },
            { materialCode: 'LA-TAM', need: 12.12, available: 2, incoming: 10, added: 0 },
            { materialCode: 'SAT-PHI-8', need: 1, available: 0, incoming: 46, added: -10 },
          ],
        },
        { workshopName: 'Phước An', inputs: [] },
      ],
    })
    expect(lines).toEqual([
      'Phú An:',
      '  SAT-PHI-6: cần 45,45, có sẵn 5, đang về 0 → thêm 36 vào đề xuất mua',
      '  LA-TAM: cần 12,12, có sẵn 2, đang về 10 → không đổi',
      '  SAT-PHI-8: cần 1, có sẵn 0, đang về 46 → giảm 10',
      'Phước An: không có vật tư nào cần mua.',
    ])
  })
})
