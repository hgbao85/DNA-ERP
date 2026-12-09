import { describe, expect, it } from 'vitest'
import type { BeMyOutputRow } from '../../../../services/floor-api'
import {
  doneByKindLines, enteredByText, isExtraOutputKind, kcsLabelRowIds, outputKindText, outputLineName, outputLineQtyText, outputPlaceText,
  totalableRows,
} from './scanModel'

const row = (p: Partial<BeMyOutputRow>): BeMyOutputRow => ({
  id: '1', kind: 'CUT', createdAt: '2026-12-09T03:00:00.000Z', piCode: 'PI-1', step: null, workstation: null, state: 'OPEN', reversed: null,
  lines: [{ qty: 5, segment: null, piece: null }], ...p,
})

describe('nhập tay: pat theo lệnh / mảnh vật tư TP (PIECE_STEP)', () => {
  const r = row({
    id: 'PSB:7', kind: 'PIECE_STEP', step: 'CAT', enteredByName: 'Thống Kê A', enteredById: '9', batchKey: 'PSBUNDLE:3',
    lines: [{ qty: 12, segment: null, piece: { code: 'P1', name: 'Pat góc' } }],
  })
  it('tên mảnh, số + "mảnh", công đoạn tiếng Việt, người nhập', () => {
    expect(outputLineName(r.lines[0])).toBe('Pat góc')
    expect(outputLineQtyText(r.lines[0])).toBe('12 mảnh')
    expect(outputKindText(r)).toBe(' · Cắt')
    expect(outputPlaceText(r)).toBe('')
    expect(enteredByText(r, 'Công Nhân B', '5')).toBe('nhập bởi Thống Kê A')
  })
})

describe('nhập tay: chân nhôm / pat / chốt theo công thức (MATERIAL_YIELD)', () => {
  const r = row({
    id: 'MYB:4', kind: 'MATERIAL_YIELD', piCode: null, step: 'CAT', pool: 'TON_CHUNG', batchKey: 'MYBUNDLE:2',
    lines: [{ qty: 40, segment: null, piece: null, material: { code: 'CN1', name: 'Chân nhôm', unit: 'cái' } }],
  })
  it('hiện tên vật tư + đơn vị của vật tư, ghi "Tồn chung"', () => {
    expect(outputLineName(r.lines[0])).toBe('Chân nhôm')
    expect(outputLineQtyText(r.lines[0])).toBe('40 cái')
    expect(outputPlaceText(r)).toBe(' · Tồn chung')
  })
  it('không cộng vào tổng đoạn / mảnh', () => {
    expect(isExtraOutputKind(r.kind)).toBe(true)
    expect(totalableRows([r, row({ id: '2' }), row({ id: '3', kind: 'PIECE' })]).map((x) => x.id)).toEqual(['2', '3'])
  })
  it('KCS cả đợt vẫn gom theo batchKey', () => {
    const k = { failedQty: 1, shortQty: 0 }
    const a = row({ id: 'MYB:1', kind: 'MATERIAL_YIELD', batchKey: 'MYBUNDLE:2', kcs: k, createdAt: '2026-12-09T03:00:00.000Z' })
    const b = row({ id: 'MYB:2', kind: 'MATERIAL_YIELD', batchKey: 'MYBUNDLE:2', kcs: k, createdAt: '2026-12-09T04:00:00.000Z' })
    expect([...kcsLabelRowIds([a, b])]).toEqual(['MYB:2'])
  })
})

describe('nhập tay: loại lạ không vỡ màn', () => {
  it('loại lạ hiện chung bằng tên mảnh / "Mảnh", không có đơn vị vật tư thì "mảnh"', () => {
    const r = row({ kind: 'KHAC' as BeMyOutputRow['kind'], lines: [{ qty: 3, segment: null, piece: null }] })
    expect(isExtraOutputKind(r.kind)).toBe(true)
    expect(outputLineName(r.lines[0])).toBe('Mảnh')
    expect(outputLineQtyText(r.lines[0])).toBe('3 mảnh')
    expect(outputKindText(r)).toBe('')
    expect(outputPlaceText(r)).toBe('')
  })
  it('dòng cũ giữ nguyên chữ', () => {
    expect(outputPlaceText(row({}))).toBe(' · báo trên máy tính')
    expect(outputLineQtyText({ qty: 2, segment: { cutLengthMm: 1200, materialCode: 'S' }, piece: null })).toBe('2 đoạn')
    expect(outputLineName({ qty: 2, segment: { cutLengthMm: 1200, materialCode: 'S' }, piece: null })).toBe('1.200 mm')
  })
  it('số đã làm: mục mới dùng label / qty / unit của BE', () => {
    expect(doneByKindLines([
      { label: 'Pat theo lệnh · Cắt', unit: 'mảnh', qty: 12 },
      { label: 'Chốt (tồn chung) · Cắt', unit: 'cái', qty: 300 },
    ])).toEqual(['Pat theo lệnh · Cắt: 12 mảnh', 'Chốt (tồn chung) · Cắt: 300 cái'])
  })
})
