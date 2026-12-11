import { describe, expect, it } from 'vitest';
import { fmtBars, fmtMm, fmtNum, fmtPct, fmtPercent, fmtQty } from './numberFormat';

describe('numberFormat - ghi số kiểu Việt dùng chung', () => {
  it('fmtNum: dấu chấm ngăn nghìn, dấu phẩy thập phân, không ICU', () => {
    expect(fmtNum(5030)).toBe('5.030');
    expect(fmtNum(6000)).toBe('6.000');
    expect(fmtNum(427.5)).toBe('427,5');
    expect(fmtNum(1234567)).toBe('1.234.567');
    expect(fmtNum(-1200)).toBe('-1.200');
    expect(fmtNum(0)).toBe('0');
    expect(fmtNum('5850')).toBe('5.850');
  });

  it('fmtNum: số lẻ cố định và làm tròn', () => {
    expect(fmtNum(0.3, 2)).toBe('0,30');
    expect(fmtNum(16.746, 2)).toBe('16,75');
    expect(fmtNum(2.5, 0)).toBe('3');
    expect(fmtNum(1.23456)).toBe('1,235');
    expect(fmtNum(-0.001, 2)).toBe('0,00');
  });

  it('thiếu số -> "—"', () => {
    expect(fmtNum(null)).toBe('—');
    expect(fmtNum(undefined)).toBe('—');
    expect(fmtNum('')).toBe('—');
    expect(fmtNum('abc')).toBe('—');
    expect(fmtMm(null)).toBe('—');
    expect(fmtBars(undefined)).toBe('—');
    expect(fmtPct(null)).toBe('—');
  });

  it('fmtMm / fmtBars', () => {
    expect(fmtMm(5030)).toBe('5.030 mm');
    expect(fmtMm(2.5)).toBe('2,5 mm');
    expect(fmtBars(6)).toBe('6 cây');
    expect(fmtBars(1200)).toBe('1.200 cây');
  });

  it('fmtPercent / fmtPct giữ cách cũ (vi-VN)', () => {
    expect(fmtPercent(0.38)).toBe('0,38');
    expect(fmtPct(0.38)).toBe('0,38%');
    expect(fmtPct(1, 0)).toBe('1%');
    expect(fmtPct(16.75)).toBe('16,75%');
  });
});
describe('fmtQty (rà giao diện 11/12/2026)', () => {
  it('dấu phẩy thập phân, dấu chấm ngăn nghìn, tối đa 4 số lẻ', () => {
    expect(fmtQty(1.1978)).toBe('1,1978');
    expect(fmtQty(1318.2)).toBe('1.318,2');
    expect(fmtQty(1129)).toBe('1.129');
    expect(fmtQty(1200)).toBe('1.200');
    expect(fmtQty(0.085)).toBe('0,085');
    expect(fmtQty(2.123456)).toBe('2,1235');
    expect(fmtQty('392.5')).toBe('392,5');
  });
  it('thiếu số -> gạch, số âm, đơn vị, số lẻ tuỳ chọn', () => {
    expect(fmtQty(null)).toBe('—');
    expect(fmtQty('')).toBe('—');
    expect(fmtQty(-1500.5)).toBe('-1.500,5');
    expect(fmtQty(-0.00001)).toBe('0');
    expect(fmtQty(20.2, 4, 'Kg')).toBe('20,2 Kg');
    expect(fmtQty(2.666, 1)).toBe('2,7');
  });
});
