import * as XLSX from 'xlsx'
import { describe, expect, it } from 'vitest'
import type { CutFileSummary, CutImportItem, CutImportPreview, CutLine, CutPatternRow, CutSegmentRow } from '../../../services/cut-import-api'
import { readCutWorkbook, CUT_IMPORT_MAX_ROWS } from './cutFileReader'
import {
  acceptHandCuts, buildPreviewInput, bundleText, columnGroups, compactEdits, dayText, dropFileEdits, extraConfirmText, extraSegments, fileText, groupSelection, handCutLabel, handCutOffers, handCutTotal, HISTORY_STATUS, historyNote, lockReason, matchesItem,
  nextErrorPlace, noteText, nothingReadable, onlyMachine, parseWhole, pct, patternGroups, resolveSteel, savedLines, segmentText, setBars, setLength, setManualCut, setStockUse, shortMessage, splitIssues, steelEntries, stockOffer, stockOnlySteels,
  tabFromUrl,
} from './cutImportModel'

const item = (id: string, mergeKey: string, over: Partial<CutImportItem> = {}): CutImportItem => ({
  productionInvoiceItemId: id, skuCode: `MA-${id}`, skuName: `Ghế đẩu ${id}`, orderCode: 'DH-1', quantity: 100, steelNeedDate: '2027-01-08',
  blockedReason: null, hasDraft: false, mergeKey, ...over,
})

const pattern = (id: string, over: Partial<CutPatternRow> = {}): CutPatternRow => ({
  id, fileKey: 'f1', sheetName: 'S', patternNo: 1, machine: 'LASER', stockLengthMm: 6000, fileLengthMm: 6000, bars: 10, barsInFile: 10,
  offcutMm: 20, bad: false, bundles: null, note: '', counts: [], ...over,
})

const column = (key: string, cutLengthMm: number) => ({ key, symbol: key, name: '', cutLengthMm, pin: false, salvage: false })

const line = (materialId: string, over: Partial<CutLine> = {}): CutLine => ({
  materialId, label: materialId, specTexts: ['V15'], chosen: null, purchaseLengthMm: 6000,
  lengths: [{ stockLengthMm: 6000, fileLengthsMm: [6000], bars: 10, fromStock: false, stockFree: null }],
  bars: 10, barsByMachine: { LASER: 10 }, wastePct: 0, hasBadPattern: false,
  columns: [], patterns: [], ...over,
})

const segment = (materialId: string, over: Partial<CutSegmentRow> = {}): CutSegmentRow => ({
  materialId, label: materialId, cutLengthMm: 800, segmentSpecId: 'seg-1', names: [], need: 100, cut: 100, fromStock: 0, stockFree: 0, manualCut: 0, canCutByHand: false, delta: 0,
  status: 'OK', ...over,
})

const preview = (over: Partial<CutImportPreview> = {}): CutImportPreview => ({
  checkHash: 'h', canSave: false, files: [], blocks: [], warnings: [], lines: [], segments: [], unresolved: [],
  summary: { bars: 0, wastePct: 0, hasBadPattern: false, shortSegments: 0 },
  ...over,
})

describe('hỏi lại trước khi lưu, chọn nhầm file', () => {
  it('đủ đoạn thì không có số thừa; đoạn chốt, đoạn thiếu không tính là thừa', () => {
    expect(extraSegments(preview({ segments: [segment('a'), segment('a', { delta: -5, status: 'SHORT' }), segment('a', { delta: 40, status: 'PIN' })] }))).toBe(0)
  })

  it('gõ nhầm 38 thành 380: câu hỏi nêu tổng số cây, số đoạn thừa và đúng kiểu đã sửa', () => {
    const p = preview({
      segments: [segment('a', { delta: 1710, status: 'EXTRA' }), segment('a', { cutLengthMm: 450, delta: 2394, status: 'EXTRA' })],
      lines: [line('V15', { label: 'Sắt vuông 15', patterns: [pattern('f1|1', { bars: 380, barsInFile: 38 }), pattern('f1|2', { patternNo: 2 })] })],
    })
    p.summary.bars = 537
    expect(extraConfirmText(p)).toBe(
      'Bảng có 537 cây, cắt thừa 4.104 đoạn so với định mức.\nSố cây đã sửa so với file:\n- Sắt vuông 15, kiểu 1: 380 cây (file ghi 38)',
    )
  })

  it('sửa nhiều kiểu thì chỉ kể 6 kiểu đầu; không sửa gì thì chỉ 1 câu', () => {
    const many = Array.from({ length: 9 }, (_, i) => pattern(`f1|${i}`, { patternNo: i + 1, bars: 11 }))
    const text = extraConfirmText(preview({ segments: [segment('a', { delta: 9, status: 'EXTRA' })], lines: [line('a', { patterns: many })] }))
    expect(text.split('\n')).toHaveLength(9)
    expect(text).toMatch(/- và 3 kiểu nữa$/)
    expect(extraConfirmText(preview({ lines: [line('a', { patterns: [pattern('x')] })] })).split('\n')).toHaveLength(1)
  })

  it('mọi file đều không đọc được thì chưa hỏi mã hàng; có 1 file đọc được thì hỏi', () => {
    const sheet = (status: CutFileSummary['sheets'][number]['status']) => ({ name: 'S', status, machine: null, specText: null, stockLengthMm: null, bars: 0 })
    const file = (over: Partial<CutFileSummary>): CutFileSummary => ({ key: 'f', fileName: 'f.xlsx', unreadable: false, sheets: [], ...over })
    expect(nothingReadable([])).toBe(false)
    expect(nothingReadable([file({ unreadable: true })])).toBe(true)
    expect(nothingReadable([file({ sheets: [sheet('SHEET_BAD'), sheet('SKIPPED')] })])).toBe(true)
    expect(nothingReadable([file({ unreadable: true }), file({ sheets: [sheet('OK')] })])).toBe(false)
  })

  it('tên máy và phần trăm viết như các màn khác', () => {
    const sheets = [{ name: 'S', status: 'OK' as const, machine: 'LASER' as const, specText: 'V15x0.6', stockLengthMm: 6000, bars: 100 }]
    expect(fileText({ key: 'f', fileName: 'f.xlsx', unreadable: false, sheets }).text).toBe('MC Laser: V15x0.6 · 100 cây')
    expect(pct(1.76)).toBe('1,76%')
  })
})

describe('mã hàng', () => {
  it('tìm không dấu theo mã, tên, đơn', () => {
    expect(matchesItem(item('a', 'k'), 'ghe dau')).toBe(true)
    expect(matchesItem(item('a', 'k'), 'ma-a')).toBe(true)
    expect(matchesItem(item('a', 'k'), 'dh-1')).toBe(true)
    expect(matchesItem(item('a', 'k'), 'bàn')).toBe(false)
  })

  it('đếm mã theo mergeKey: đủ số mã thì khoá mã khác khoá, cùng khoá vẫn chọn được', () => {
    const items = [item('a', 'k1'), item('b', 'k2'), item('c', 'k1'), item('d', 'k3'), item('e', 'k4', { blockedReason: 'Chưa có định mức' })]
    const selected = { a: 100, b: 50 }
    expect(lockReason(items[2], selected, items, 2)).toBeNull()
    expect(lockReason(items[3], selected, items, 2)).toBe('Gộp tối đa 2 mã')
    expect(lockReason(items[0], selected, items, 2)).toBeNull()
    expect(lockReason(items[4], {}, items, 2)).toBe('Chưa có định mức')
  })

  it('nhóm ERP tìm được: có mã không chọn được thì bỏ cả nhóm', () => {
    const items = [item('a', 'k1')]
    expect(groupSelection({ items: [{ productionInvoiceItemId: 'a', quantity: 60 }] }, items)).toEqual({ a: 60 })
    expect(groupSelection({ items: [{ productionInvoiceItemId: 'a', quantity: 60 }, { productionInvoiceItemId: 'x', quantity: 1 }] }, items)).toBeNull()
  })

  it('chữ ngày và ô số', () => {
    expect(dayText('2027-01-08')).toBe('08/01/2027')
    expect(dayText(null)).toBe('')
    expect(parseWhole('5.850')).toBe(5850)
    expect(parseWhole('')).toBeNull()
  })
})

describe('nội dung gửi BE', () => {
  const files = [{ key: 'f1', fileName: 'a.xlsx', sheets: [] }]

  it('thiếu mã hàng / xưởng / file thì chưa gửi', () => {
    expect(buildPreviewInput({ selected: {}, reimport: null, workshopId: 'w', files, edits: {} })).toBeNull()
    expect(buildPreviewInput({ selected: { a: 1 }, reimport: null, workshopId: null, files, edits: {} })).toBeNull()
    expect(buildPreviewInput({ selected: { a: 1 }, reimport: null, workshopId: 'w', files: [], edits: {} })).toBeNull()
  })

  it('mã hàng kèm số bộ; chỗ sửa rỗng thì không gửi edits', () => {
    expect(buildPreviewInput({ selected: { a: 100 }, reimport: null, workshopId: 'w', files, edits: { bars: {}, lengths: [] } })).toEqual({
      target: { productionInvoiceItemIds: ['a'], quantities: [{ productionInvoiceItemId: 'a', quantity: 100 }] }, workshopId: 'w', files,
    })
  })

  it('nhập lại gửi target của lệnh', () => {
    const reimport = { target: { productionInvoiceId: 'pi' }, code: 'L', workshopId: 'w', workshopName: 'X', items: [], reason: '', at: '', currentBars: null, pendingSlips: [] }
    expect(buildPreviewInput({ selected: {}, reimport, workshopId: 'w', files, edits: {} })?.target).toEqual({ productionInvoiceId: 'pi' })
  })
})

describe('sửa số', () => {
  it('số cây: trùng file thì bỏ chỗ sửa; bỏ file thì bỏ số cây của file đó', () => {
    const edited = setBars({}, { id: 'f1|0|3', barsInFile: 10 }, 12)
    expect(edited.bars).toEqual({ 'f1|0|3': 12 })
    expect(compactEdits(setBars(edited, { id: 'f1|0|3', barsInFile: 10 }, 10))).toBeUndefined()
    expect(dropFileEdits({ bars: { 'f1|0|3': 1, 'f2|0|3': 2 } }, 'f1').bars).toEqual({ 'f2|0|3': 2 })
    // Số cắt tay khai theo bảng cũ: đổi file thì phải khai lại.
    expect(compactEdits(dropFileEdits({ manualCut: [{ segmentSpecId: 's', qty: 80 }] }, 'f1'))).toBeUndefined()
  })

  it('dài cây: đổi mọi dài trong file của nhóm, đổi lại đúng file thì bỏ', () => {
    const l = line('m', { lengths: [{ stockLengthMm: 6000, fileLengthsMm: [6000, 5850], bars: 10, fromStock: false, stockFree: null }] })
    const edited = setLength({}, l, l.lengths[0], 6000)
    expect(edited.lengths).toEqual([{ materialId: 'm', fileLengthMm: 5850, stockLengthMm: 6000 }])
    expect(edited.purchaseLengths).toEqual({})
    expect(compactEdits(setLength(edited, l, l.lengths[0], null))).toBeUndefined()
  })

  it('dài cây khi có cây lẻ: giữ nhóm vừa sửa làm cây mua', () => {
    const l = line('m', {
      lengths: [
        { stockLengthMm: 6000, fileLengthsMm: [6000], bars: 10, fromStock: false, stockFree: null },
        { stockLengthMm: 5700, fileLengthsMm: [5700], bars: 2, fromStock: true, stockFree: 6 },
      ],
    })
    expect(setLength({}, l, l.lengths[0], 5900).purchaseLengths).toEqual({ m: 5900 })
  })

  it('lấy kho Phôi: chỉ mời khi kho đủ bù', () => {
    expect(stockOffer(segment('m', { status: 'SHORT', delta: -5, stockFree: 5 }))).toBe(5)
    expect(stockOffer(segment('m', { status: 'SHORT', delta: -5, stockFree: 3 }))).toBeNull()
    expect(stockOffer(segment('m', { status: 'SHORT', delta: -2, fromStock: 3, stockFree: 5 }))).toBe(5)
    expect(stockOffer(segment('m'))).toBeNull()
    expect(setStockUse(setStockUse({}, 's', 5), 's', null).stockUse).toEqual([])
  })

  const ngan = (over: Partial<CutSegmentRow> = {}) =>
    segment('m', { cutLengthMm: 100, segmentSpecId: 'n1', need: 40, cut: 0, status: 'SHORT', delta: -40, canCutByHand: true, ...over })

  it('cắt tay từ phôi dư: chỉ mời ở đoạn đang thiếu mà BE cho khai', () => {
    expect(handCutOffers([ngan(), segment('m', { status: 'SHORT', delta: -5 }), ngan({ status: 'OK', delta: 0, manualCut: 40 })])).toEqual([{ seg: ngan(), qty: 40 }])
    // Đã khai 30 mà còn thiếu 10 thì khai lại thành 40.
    expect(handCutOffers([ngan({ manualCut: 30, delta: -10 })])[0].qty).toBe(40)
  })

  it('cắt tay: một nút cho mọi cỡ, bỏ từng cỡ, có gửi lên máy chủ', () => {
    const offers = handCutOffers([ngan(), ngan({ cutLengthMm: 80, segmentSpecId: 'n2', delta: -20 })])
    expect(handCutLabel(offers)).toBe('Cắt tay cả 2 cỡ từ phôi dư (60 đoạn)')
    expect(handCutLabel(offers.slice(0, 1))).toBe('Cắt tay 40 đoạn 100 mm từ phôi dư')
    const edits = acceptHandCuts({}, offers)
    expect(compactEdits(edits)).toEqual({ manualCut: [{ segmentSpecId: 'n1', qty: 40 }, { segmentSpecId: 'n2', qty: 20 }] })
    expect(compactEdits(setManualCut(setManualCut(edits, 'n1', null), 'n2', null))).toBeUndefined()
  })

  it('cắt tay: đếm vào số đã đủ, danh sách loại sắt ghi rõ', () => {
    const done = ngan({ status: 'OK', delta: 0, cut: 10, manualCut: 30 })
    expect(segmentText(done)).toEqual({ count: '40 / 40', status: 'Đủ' })
    expect(handCutTotal([done, segment('m')])).toBe(30)
    const p = preview({ canSave: true, lines: [line('m')], segments: [done] })
    expect(steelEntries(p, splitIssues(p))[0]).toMatchObject({ tone: 'ok', status: 'Đủ, cắt tay 30 đoạn' })
  })
})

describe('lỗi và loại sắt', () => {
  const data = preview({
    lines: [line('m1'), line('m2', { patterns: [pattern('p9')] })],
    unresolved: [{ specText: 'V16', candidates: [{ materialId: 'x', label: 'X' }] }, { specText: 'V99', candidates: [] }],
    segments: [segment('m2', { status: 'SHORT', delta: -5 })],
    blocks: [
      { code: 'FILE_UNREADABLE', message: 'file sai', fileKey: 'f9' },
      { code: 'STEEL_MISSING', message: 'thiếu sắt', materialId: 'khong-co' },
      { code: 'STEEL_CHOOSE', message: 'chọn V16', specText: 'V16' },
      { code: 'STEEL_UNKNOWN', message: 'chưa có V99', specText: 'V99' },
      { code: 'SEGMENT_SHORT', message: 'thiếu 5', materialId: 'm2' },
      { code: 'PATTERN_BAD', message: 'ô trống', patternId: 'p9' },
    ],
    warnings: [{ code: 'PIN', message: 'thiếu 5', materialId: 'm2' }, { code: 'NO_LASER', message: 'không có laser' }],
  })
  const split = splitIssues(data)
  const entries = steelEntries(data, split)

  it('đặt lỗi vào đúng loại sắt, còn lại là lỗi chung; không lặp câu', () => {
    expect(split.general.map((b) => b.message)).toEqual(['file sai', 'thiếu sắt', 'chưa có V99'])
    expect(split.bySteel['?V16'].map((b) => b.message)).toEqual(['chọn V16'])
    expect(split.bySteel.m2.map((b) => b.message)).toEqual(['thiếu 5', 'ô trống'])
    expect(split.generalWarnings.map((w) => w.message)).toEqual(['không có laser'])
    expect(split.warningsBySteel.m2).toBeUndefined()
  })

  it('cây lệnh đã mua hiện ở khung chung, đang xem loại sắt khác vẫn thấy', () => {
    const bought = { code: 'LENGTH_BOUGHT' as const, message: 'm2: lệnh này đã mua 104 cây 6.000 mm', materialId: 'm2' }
    const custom = { code: 'LENGTH_CUSTOM' as const, message: 'm2: cây 6.100 mm phải đặt riêng', materialId: 'm2' }
    const out = splitIssues(preview({ lines: [line('m1'), line('m2')], warnings: [custom, bought] }))
    expect(out.generalWarnings).toEqual([bought])
    expect(out.warningsBySteel.m2).toEqual([custom])
  })

  it('danh sách bên trái và nhãn', () => {
    expect(entries.map((e) => [e.key, e.status])).toEqual([['?V16', 'Chọn loại sắt'], ['m1', 'Đủ'], ['m2', 'Thiếu 5 đoạn']])
  })

  it('mở loại đầu tiên có lỗi, sau đó giữ loại đang xem', () => {
    expect(resolveSteel(entries, null)).toBe('?V16')
    expect(resolveSteel(entries, 'm1')).toBe('m1')
    expect(resolveSteel(entries, 'đã mất')).toBe('?V16')
    expect(resolveSteel([], null)).toBeNull()
  })

  it('chỗ kế tiếp phải xử lý', () => {
    expect(nextErrorPlace(entries, split, 'm2')).toBeNull()
    const onlySteel = { ...split, general: [] }
    expect(nextErrorPlace(entries, onlySteel, 'm1')).toBe('?V16')
    expect(nextErrorPlace(entries, onlySteel, '?V16')).toBe('m2')
    expect(nextErrorPlace(entries, onlySteel, 'm2')).toBe('?V16')
  })
})

describe('loại sắt file không có, kho Phôi còn đủ đoạn', () => {
  const short = segment('m3', { label: 'Hộp 20', status: 'SHORT', cut: 0, delta: -100, stockFree: 120 })
  const load = (row: CutSegmentRow, blocks: CutImportPreview['blocks']) => {
    const data = preview({ lines: [line('m1')], segments: [segment('m1'), row], blocks })
    return { data, split: splitIssues(data) }
  }

  it('vẫn đứng trong danh sách, lỗi nằm ở đúng loại sắt đó để bấm lấy kho', () => {
    const { data, split } = load(short, [{ code: 'SEGMENT_SHORT', message: 'thiếu 100', materialId: 'm3' }])
    expect(split.general).toEqual([])
    const entries = steelEntries(data, split)
    expect(entries.map((e) => [e.key, e.sub, e.status])).toEqual([['m1', '10 cây', 'Đủ'], ['m3', 'File không có', 'Thiếu 100 đoạn']])
    expect(nextErrorPlace(entries, split, 'm1')).toBe('m3')
    expect(stockOnlySteels(data).map((s) => s.materialId)).toEqual(['m3'])
  })

  it('khai lấy kho đủ thì hết lỗi', () => {
    const { data, split } = load({ ...short, status: 'OK', fromStock: 100, delta: 0 }, [])
    expect(steelEntries(data, split)[1]).toMatchObject({ key: 'm3', tone: 'ok', status: 'Đủ' })
  })
})

describe('bảng số', () => {
  it('các cột cùng chiều dài chung 1 nhóm', () => {
    const l = line('m', { columns: [column('A1', 800), column('B1', 800), column('C1', 600)] })
    const groups = columnGroups(l, [segment('m')])
    expect(groups.map((g) => [g.cutLengthMm, g.columns.length, !!g.segment])).toEqual([[800, 2, true], [600, 1, false]])
  })

  it('dòng nhóm theo máy rồi dài cây, không mất kiểu nào', () => {
    const l = line('m', {
      lengths: [
        { stockLengthMm: 6000, fileLengthsMm: [6000], bars: 10, fromStock: false, stockFree: null },
        { stockLengthMm: 5700, fileLengthsMm: [5700], bars: 2, fromStock: true, stockFree: 6 },
      ],
      patterns: [pattern('a'), pattern('b', { machine: 'TU_DONG' }), pattern('c', { stockLengthMm: 5700, bars: 2 }), pattern('d', { stockLengthMm: 5000, bars: 0 })],
    })
    expect(patternGroups(l).map((g) => [g.key, g.bars, g.fromStock])).toEqual([
      ['TU_DONG|6000', 10, false], ['LASER|6000', 10, false], ['LASER|5700', 2, true], ['LASER|5000', 0, false],
    ])
  })

  it('chữ số bó và ghi chú', () => {
    expect(bundleText({ '1': 3, '42': 2 })).toBe('2 bó 42 + 3 cây lẻ')
    expect(bundleText({ '1': 3 })).toBe('3 cây lẻ')
    expect(bundleText(null)).toBe('')
    expect(noteText('CHỪA ĐOẠN A1 600')).toBe('Chừa đoạn A1 600')
  })
})

describe('readCutWorkbook', () => {
  function workbook(aoa: unknown[][]): ArrayBuffer {
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), 'LAZE')
    return XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer
  }

  it('giữ đủ cột quá 80, số thành chữ', () => {
    const row = Array.from({ length: 150 }, (_, i) => i)
    const [sheet] = readCutWorkbook(XLSX, workbook([row]), 'a.xlsx')
    expect(sheet.rows[0]).toHaveLength(150)
    expect(sheet.rows[0][149]).toBe('149')
  })

  it('quá 200 cột hoặc quá 500 dòng có chữ thì báo lỗi nêu tên file', () => {
    expect(() => readCutWorkbook(XLSX, workbook([Array.from({ length: 201 }, () => 1)]), 'rong.xlsx')).toThrow('rong.xlsx')
    const long = Array.from({ length: CUT_IMPORT_MAX_ROWS + 1 }, () => [1])
    expect(() => readCutWorkbook(XLSX, workbook(long), 'dai.xlsx')).toThrow('dai.xlsx: có sheet dài quá 500 dòng')
  })

  it('giới hạn dòng tính riêng từng sheet', () => {
    const wb = XLSX.utils.book_new()
    const aoa = Array.from({ length: 400 }, () => [1])
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), 'a')
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), 'b')
    const sheets = readCutWorkbook(XLSX, XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer, 'a.xlsx')
    expect(sheets.map((s) => s.rows.length)).toEqual([400, 400])
  })
})

describe('câu lỗi trong khung loại sắt', () => {
  it('bỏ tên loại sắt đứng đầu câu, viết hoa chữ đầu', () => {
    expect(shortMessage('Sắt vuông 15, đoạn 600 mm: thiếu 3 đoạn', 'Sắt vuông 15')).toBe('Đoạn 600 mm: thiếu 3 đoạn')
    expect(shortMessage('Sắt vuông 15: cây 5.850 mm phải đặt riêng', 'Sắt vuông 15')).toBe('Cây 5.850 mm phải đặt riêng')
    expect(shortMessage('Sắt vuông 15 cây lẻ 5.400 mm: cần 4 cây', 'Sắt vuông 15')).toBe('Cây lẻ 5.400 mm: cần 4 cây')
  })

  it('giữ nguyên khi câu không mở đầu bằng đúng tên đó', () => {
    expect(shortMessage('Sắt vuông 150: cây 5.850 mm phải đặt riêng', 'Sắt vuông 15')).toBe('Sắt vuông 150: cây 5.850 mm phải đặt riêng')
    expect(shortMessage('V15 trong file không ghi độ dày', 'Sắt vuông 15')).toBe('V15 trong file không ghi độ dày')
  })
})

describe('sau khi lưu và mục "Đã nhập"', () => {
  const saved = { bars: 1200, wastePct: 3.5, reimportCode: null, status: 'WAITING' as const }

  it('bảng mới: chờ KHSX tạo lệnh; hao cao vẫn chỉ là 1 con số', () => {
    expect(savedLines(saved)).toEqual(['1.200 cây, hao hụt 3,50%.', 'KHSX đã có tin để tạo lệnh. Bị trả lại thì lý do hiện ở mục "Đã nhập".'])
  })

  it('bảng nhập lại: báo lệnh đã dùng bảng mới, không nhắc ai phải duyệt', () => {
    const text = savedLines({ ...saved, reimportCode: 'L-01', status: 'ORDERED' }).join(' ')
    expect(text).toContain('Lệnh L-01 đã dùng bảng mới: 1.200 cây, hao hụt 3,50%.')
    expect(text).not.toMatch(/KHSX|Sếp|duyệt/)
  })

  it('bấm lưu lại mà BE trả bảng chưa duyệt được: không báo nhầm là đã dùng', () => {
    const text = savedLines({ ...saved, reimportCode: 'L-01', status: 'NOT_APPLIED' }).join(' ')
    expect(text).toContain('Lệnh L-01 chưa dùng bảng này')
    expect(text).not.toContain('đã dùng')
  })

  it('bảng chưa dùng được có nhãn riêng và chỉ chỗ bấm "Tạo lại"; bảng bị trả thì hiện lý do', () => {
    expect(HISTORY_STATUS.NOT_APPLIED.label).toBe('Chưa dùng được')
    // Sếp / QLSX trả lệnh cũng về trạng thái này nên nhãn không nêu ai trả.
    expect(HISTORY_STATUS.RETURNED.label).toBe('Bị trả lại')
    expect(historyNote({ status: 'NOT_APPLIED', returnReason: null })).toContain('Admin bấm "Tạo lại"')
    expect(historyNote({ status: 'RETURNED', returnReason: 'Sai số bộ' })).toBe('Lý do trả lại: Sai số bộ')
    expect(historyNote({ status: 'ORDERED', returnReason: null })).toBe('')
  })
})

it('tin báo dẫn tới đúng tab; đường dẫn khác thì mở "Nhập mới"', () => {
  expect([tabFromUrl('can-nhap-lai'), tabFromUrl('da-nhap'), tabFromUrl('khac'), tabFromUrl(null)]).toEqual(['reimport', 'history', null, null])
})

describe('file mới có của 1 loại máy', () => {
  const file = (...sheets: Partial<CutFileSummary['sheets'][number]>[]) => ({ key: 'f', fileName: 'f.xlsx', sheets }) as CutFileSummary

  it('chỉ đếm sheet đọc được', () => {
    expect(onlyMachine([file({ status: 'OK', machine: 'LASER' }, { status: 'SKIPPED' })])).toBe('LASER')
    expect(onlyMachine([file({ status: 'OK', machine: 'LASER' }), file({ status: 'OK', machine: 'TU_DONG' })])).toBeNull()
    expect(onlyMachine([file({ status: 'SKIPPED' })])).toBeNull()
  })
})
