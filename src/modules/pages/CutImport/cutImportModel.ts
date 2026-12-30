/**
 * Phần tính thuần của màn "Nhập bảng cắt" (26/12/2026). KHÔNG tự tính luật nào (đủ đoạn, hao, dài cây...) - chỉ xếp số BE trả về lên màn
 * và dựng nội dung gửi đi. Test: cutImportModel.test.ts.
 */
import type {
  CutImportEdits, CutImportFileInput, CutImportItem, CutImportPreview, CutImportPreviewInput, CutImportReimport, CutImportTarget,
  CutFileSummary, CutIssue, CutLine, CutMachine, CutPatternRow, CutSegmentRow, CutImportHistoryRow, CutImportHistoryStatus,
} from '../../../services/cut-import-api'
import { fmtNum, fmtPercent } from '../../../utils/numberFormat'

export const MACHINE_NAME: Record<CutMachine, string> = { LASER: 'MC Laser', TU_DONG: 'MC Tự động', GAT_GU: 'MC Gật gù' }
export const MACHINE_ORDER: CutMachine[] = ['TU_DONG', 'LASER', 'GAT_GU']

export const HISTORY_STATUS: Record<CutImportHistoryStatus, { label: string; tone: 'amber' | 'green' | 'red' | 'gray' }> = {
  WAITING: { label: 'Chờ KHSX tạo lệnh', tone: 'amber' },
  ORDERED: { label: 'Đã lên lệnh', tone: 'green' },
  RETURNED: { label: 'Bị trả lại', tone: 'red' },
  NOT_APPLIED: { label: 'Chưa dùng được', tone: 'red' },
  REPLACED: { label: 'Không còn dùng', tone: 'gray' },
}

export const pct = (n: number) => `${fmtPercent(n)}%`

/**
 * Câu báo sau khi lưu. Bảng nhập lại: lệnh dùng ngay. Bấm lưu lại sau khi rớt mạng thì BE trả bảng đã lưu lần trước, bảng đó có thể
 * chưa duyệt được.
 */
export function savedLines(saved: { bars: number; wastePct: number; reimportCode: string | null; status: CutImportHistoryStatus }): string[] {
  const total = `${fmtNum(saved.bars)} cây, hao hụt ${pct(saved.wastePct)}.`
  if (!saved.reimportCode) return [total, 'KHSX đã có tin để tạo lệnh. Bị trả lại thì lý do hiện ở mục "Đã nhập".']
  if (saved.status !== 'ORDERED') return [total, `Lệnh ${saved.reimportCode} chưa dùng bảng này: xem trạng thái ở mục "Đã nhập".`]
  return [`Lệnh ${saved.reimportCode} đã dùng bảng mới: ${total}`, 'Số sắt giữ kho và số sắt cần mua tính theo bảng mới.']
}

/** Việc cần làm tiếp với 1 bảng đã nhập; rỗng = không có gì. */
export function historyNote(row: Pick<CutImportHistoryRow, 'status' | 'returnReason'>): string {
  if (row.returnReason) return `Lý do trả lại: ${row.returnReason}`
  return row.status === 'NOT_APPLIED' ? 'Admin bấm "Tạo lại" ở Module nghiệp vụ > Lệnh sản xuất để lệnh dùng bảng này.' : ''
}

/** Bỏ dấu, chữ thường - tìm mã hàng gõ không dấu. */
export const noAccent = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase()

/** yyyy-mm-dd -> dd/mm/yyyy (cắt chuỗi, không qua Date để khỏi lệch múi giờ). */
export function dayText(d: string | null): string {
  const [y, m, day] = (d ?? '').slice(0, 10).split('-')
  return y && m && day ? `${day}/${m}/${y}` : ''
}

/** Ô nhập số nguyên: "5.850" -> 5850; trống / không có chữ số -> null. */
export function parseWhole(text: string): number | null {
  const digits = text.replace(/[^\d]/g, '')
  return digits ? Number(digits) : null
}

// ---------- Mã hàng ----------

export function matchesItem(item: CutImportItem, query: string): boolean {
  const q = noAccent(query.trim())
  return !q || noAccent(`${item.skuName ?? ''} ${item.skuCode} ${item.orderCode ?? ''}`).includes(q)
}

/** Lý do không tick thêm được mã này; null = chọn được. Đếm mã theo `mergeKey`. */
export function lockReason(item: CutImportItem, selected: Record<string, number>, items: CutImportItem[], maxSkus: number): string | null {
  if (item.blockedReason) return item.blockedReason
  if (selected[item.productionInvoiceItemId] !== undefined) return null
  const keys = new Set(items.filter((i) => selected[i.productionInvoiceItemId] !== undefined).map((i) => i.mergeKey))
  return !keys.has(item.mergeKey) && keys.size >= maxSkus ? `Gộp tối đa ${maxSkus} mã` : null
}

export const clampQty = (qty: number | null, max: number) => Math.min(max, Math.max(1, qty ?? max))

/** Nhóm ERP tìm được mà mọi mã đều có trong danh sách chọn được -> { id: số bộ }; không thì null. */
export function groupSelection(group: { items: { productionInvoiceItemId: string; quantity: number }[] }, items: CutImportItem[]): Record<string, number> | null {
  const out: Record<string, number> = {}
  for (const g of group.items) {
    const item = items.find((i) => i.productionInvoiceItemId === g.productionInvoiceItemId)
    if (!item || item.blockedReason) return null
    out[g.productionInvoiceItemId] = g.quantity
  }
  return group.items.length ? out : null
}

export function selectionText(selected: Record<string, number>, items: CutImportItem[]): string {
  return items
    .filter((i) => selected[i.productionInvoiceItemId] !== undefined)
    .map((i) => `${i.skuName ?? i.skuCode} ${fmtNum(selected[i.productionInvoiceItemId])} bộ`)
    .join(' + ')
}

// ---------- Nội dung gửi BE ----------

/** Bỏ phần rỗng; không còn gì thì undefined. */
export function compactEdits(e: CutImportEdits): CutImportEdits | undefined {
  const out: CutImportEdits = {}
  if (e.materialChoices && Object.keys(e.materialChoices).length) out.materialChoices = e.materialChoices
  if (e.bars && Object.keys(e.bars).length) out.bars = e.bars
  if (e.lengths?.length) out.lengths = e.lengths
  if (e.purchaseLengths && Object.keys(e.purchaseLengths).length) out.purchaseLengths = e.purchaseLengths
  if (e.stockUse?.length) out.stockUse = e.stockUse
  if (e.manualCut?.length) out.manualCut = e.manualCut
  return Object.keys(out).length ? out : undefined
}

export function buildTarget(selected: Record<string, number>, reimport: CutImportReimport | null): CutImportTarget | null {
  if (reimport) return reimport.target
  const ids = Object.keys(selected)
  if (!ids.length) return null
  return {
    productionInvoiceItemIds: ids,
    quantities: ids.map((id) => ({ productionInvoiceItemId: id, quantity: selected[id] })),
  }
}

/** null = chưa đủ mã hàng / xưởng / file để xem trước. */
export function buildPreviewInput(p: {
  selected: Record<string, number>; reimport: CutImportReimport | null; workshopId: string | null
  files: CutImportFileInput[]; edits: CutImportEdits
}): CutImportPreviewInput | null {
  const target = buildTarget(p.selected, p.reimport)
  if (!target || !p.workshopId || !p.files.length) return null
  const edits = compactEdits(p.edits)
  return { target, workshopId: p.workshopId, files: p.files, ...(edits ? { edits } : null) }
}

// ---------- Sửa số ----------

export function setBars(edits: CutImportEdits, pattern: Pick<CutPatternRow, 'id' | 'barsInFile'>, value: number | null): CutImportEdits {
  const bars = { ...edits.bars }
  if (value === null || value === pattern.barsInFile) delete bars[pattern.id]
  else bars[pattern.id] = value
  return { ...edits, bars }
}

type LineLength = CutLine['lengths'][number]

/**
 * Đổi dài của 1 nhóm cây: mỗi dài ghi trong file (`fileLengthsMm`) của nhóm đó chuyển sang `value`; `value` trùng dài trong file thì bỏ chỗ sửa.
 * `value = null` = trả về đúng dài trong file.
 */
export function setLength(edits: CutImportEdits, line: Pick<CutLine, 'materialId' | 'lengths'>, group: LineLength, value: number | null): CutImportEdits {
  const mine = (l: { materialId: string; fileLengthMm: number }) => l.materialId === line.materialId && group.fileLengthsMm.includes(l.fileLengthMm)
  const lengths = (edits.lengths ?? []).filter((l) => !mine(l))
  if (value !== null) {
    for (const f of group.fileLengthsMm) if (f !== value) lengths.push({ materialId: line.materialId, fileLengthMm: f, stockLengthMm: value })
  }
  const purchaseLengths = { ...edits.purchaseLengths }
  // Có nhiều dài thì giữ đúng nhóm này làm cây mua sau khi đổi số.
  if (value === null) delete purchaseLengths[line.materialId]
  else if (line.lengths.length > 1) purchaseLengths[line.materialId] = value
  return { ...edits, lengths, purchaseLengths }
}

export function setPurchaseLength(edits: CutImportEdits, materialId: string, stockLengthMm: number): CutImportEdits {
  return { ...edits, purchaseLengths: { ...edits.purchaseLengths, [materialId]: stockLengthMm } }
}

export function setStockUse(edits: CutImportEdits, segmentSpecId: string, qty: number | null): CutImportEdits {
  const stockUse = (edits.stockUse ?? []).filter((s) => s.segmentSpecId !== segmentSpecId)
  if (qty !== null) stockUse.push({ segmentSpecId, qty })
  return { ...edits, stockUse }
}

export function setManualCut(edits: CutImportEdits, segmentSpecId: string, qty: number | null): CutImportEdits {
  const manualCut = (edits.manualCut ?? []).filter((s) => s.segmentSpecId !== segmentSpecId)
  if (qty !== null) manualCut.push({ segmentSpecId, qty })
  return { ...edits, manualCut }
}

export function setMaterialChoice(edits: CutImportEdits, specText: string, materialId: string | null): CutImportEdits {
  const materialChoices = { ...edits.materialChoices }
  if (materialId === null) delete materialChoices[specText]
  else materialChoices[specText] = materialId
  return { ...edits, materialChoices }
}

/** Bỏ 1 file: bỏ số cây đã sửa của file đó (mã kiểu cắt bắt đầu bằng "<key file>|") và số đoạn cắt tay đã khai theo bảng cũ. */
export function dropFileEdits(edits: CutImportEdits, fileKey: string): CutImportEdits {
  const rest = { ...edits, manualCut: undefined }
  if (!edits.bars) return rest
  return { ...rest, bars: Object.fromEntries(Object.entries(edits.bars).filter(([id]) => !id.startsWith(`${fileKey}|`))) }
}

/** Số đoạn cần xin lấy từ kho Phôi để hết thiếu; null = không phải chỗ thiếu hoặc kho không đủ bù. */
export function stockOffer(s: CutSegmentRow): number | null {
  if (s.status !== 'SHORT' || !s.segmentSpecId) return null
  const qty = s.fromStock - s.delta
  return qty > s.fromStock && s.stockFree >= qty ? qty : null
}

/** Các đoạn đang thiếu mà khai cắt tay từ phôi dư được; `qty` = tổng số khai để hết thiếu. */
export function handCutOffers(segments: CutSegmentRow[]): { seg: CutSegmentRow; qty: number }[] {
  return segments.filter((s) => s.status === 'SHORT' && s.canCutByHand && s.segmentSpecId).map((seg) => ({ seg, qty: seg.manualCut - seg.delta }))
}

/** Khai một lượt mọi đoạn đang mời. */
export const acceptHandCuts = (edits: CutImportEdits, offers: { seg: CutSegmentRow; qty: number }[]): CutImportEdits =>
  offers.reduce((e, o) => setManualCut(e, o.seg.segmentSpecId!, o.qty), edits)

/** "Cắt tay 40 đoạn 100 mm từ phôi dư"; nhiều cỡ thì gộp một nút. */
export function handCutLabel(offers: { seg: CutSegmentRow }[]): string {
  const missing = fmtNum(offers.reduce((t, o) => t - o.seg.delta, 0))
  return offers.length === 1
    ? `Cắt tay ${missing} đoạn ${fmtNum(offers[0].seg.cutLengthMm)} mm từ phôi dư`
    : `Cắt tay cả ${offers.length} cỡ từ phôi dư (${missing} đoạn)`
}

/** Tổng số đoạn đã khai cắt tay. */
export const handCutTotal = (segments: CutSegmentRow[]) => segments.reduce((t, s) => t + s.manualCut, 0)

// ---------- Đặt lỗi / lưu ý vào đúng chỗ ----------

export const specKey = (specText: string) => `?${specText}`

export interface SplitIssues {
  /** Lỗi không thuộc loại sắt nào đang có trên màn (file, nhầm mã hàng...). */
  general: CutIssue[]
  /** Khoá = materialId hoặc "?<chữ trong file>". */
  bySteel: Record<string, CutIssue[]>
  generalWarnings: CutIssue[]
  warningsBySteel: Record<string, CutIssue[]>
}

/** Loại sắt chưa ghép mà có loại để chọn (không có thì là lỗi chung). */
export const choosable = (preview: CutImportPreview) => preview.unresolved.filter((u) => u.candidates.length > 0)

export interface StockSteel { materialId: string; label: string; segments: CutSegmentRow[] }

/** Loại sắt file không có nhưng kho Phôi còn đủ đoạn: ERP chỉ trả dòng đoạn, không có bảng cắt. */
export function stockOnlySteels(preview: CutImportPreview): StockSteel[] {
  const out = new Map<string, StockSteel>()
  for (const s of preview.segments) {
    if (preview.lines.some((l) => l.materialId === s.materialId)) continue
    const steel = out.get(s.materialId) ?? { materialId: s.materialId, label: s.label, segments: [] }
    steel.segments.push(s)
    out.set(s.materialId, steel)
  }
  return [...out.values()]
}

function steelOf(preview: CutImportPreview, issue: CutIssue): string | null {
  if (issue.materialId) {
    const shown = [...preview.lines, ...stockOnlySteels(preview)].some((l) => l.materialId === issue.materialId)
    return shown ? issue.materialId : null
  }
  if (issue.patternId) {
    const line = preview.lines.find((l) => l.patterns.some((p) => p.id === issue.patternId))
    if (line) return line.materialId
  }
  if (issue.specText && choosable(preview).some((u) => u.specText === issue.specText)) return specKey(issue.specText)
  return null
}

export function splitIssues(preview: CutImportPreview): SplitIssues {
  const out: SplitIssues = { general: [], bySteel: {}, generalWarnings: [], warningsBySteel: {} }
  const seen = new Set<string>()
  const put = (list: CutIssue[], general: CutIssue[], by: Record<string, CutIssue[]>) => {
    for (const issue of list) {
      if (seen.has(issue.message)) continue // không hiện cùng một câu hai chỗ
      seen.add(issue.message)
      // Sắt lệnh đã đặt mua là chuyện của cả lệnh: để khung chung, đang xem loại sắt khác vẫn thấy.
      const key = issue.code === 'LENGTH_BOUGHT' ? null : steelOf(preview, issue)
      if (key === null) general.push(issue)
      else (by[key] ??= []).push(issue)
    }
  }
  put(preview.blocks, out.general, out.bySteel)
  put(preview.warnings, out.generalWarnings, out.warningsBySteel)
  return out
}

/** Tiêu đề khung lời nhắc: còn lỗi chặn ở đâu đó thì chưa lưu được nên không nói "vẫn lưu được". */
export const warningTitle = (canSave: boolean) => (canSave ? 'Lưu ý, vẫn lưu được' : 'Lưu ý')

/** Bỏ tên loại sắt ở đầu câu khi câu hiện ngay trong khung của loại sắt đó. */
export function shortMessage(message: string, label: string): string {
  if (!message.startsWith(label) || !/^[,: ]/.test(message.slice(label.length))) return message
  const rest = message.slice(label.length).replace(/^[,:]?\s*/, '')
  return rest ? rest.charAt(0).toUpperCase() + rest.slice(1) : message
}

/** Các file hiện có mới chỉ của 1 loại máy thì trả loại máy đó. */
export function onlyMachine(files: CutFileSummary[]): CutMachine | null {
  const machines = new Set(files.flatMap((f) => f.sheets.flatMap((s) => (s.status === 'OK' && s.machine ? [s.machine] : []))))
  return machines.size === 1 ? [...machines][0] : null
}

/** Mọi file đều không có bảng cắt nào đọc được (chọn nhầm file). BE chưa trả lời thì chưa kết luận. */
export const nothingReadable = (files: CutFileSummary[]) =>
  files.length > 0 && files.every((f) => f.unreadable || !f.sheets.some((s) => s.status === 'OK'))

/** Số đoạn cắt thừa so với định mức của cả bảng. */
export const extraSegments = (preview: Pick<CutImportPreview, 'segments'>) =>
  preview.segments.reduce((t, s) => t + (s.status === 'EXTRA' ? s.delta : 0), 0)

const EDITED_SHOWN = 6

/** Câu hỏi lại trước khi lưu bảng có đoạn thừa: tổng số cây, số đoạn thừa và các kiểu đã gõ tay (gõ nhầm 38 thành 380 là thấy ngay). */
export function extraConfirmText(preview: CutImportPreview): string {
  const edited = preview.lines.flatMap((l) => l.patterns.filter((p) => p.bars !== p.barsInFile)
    .map((p) => `- ${l.label}, kiểu ${p.patternNo}: ${fmtNum(p.bars)} cây (file ghi ${fmtNum(p.barsInFile)})`))
  const more = edited.length - EDITED_SHOWN
  return [
    `Bảng có ${fmtNum(preview.summary.bars)} cây, cắt thừa ${fmtNum(extraSegments(preview))} đoạn so với định mức.`,
    ...(edited.length ? ['Số cây đã sửa so với file:', ...edited.slice(0, EDITED_SHOWN), ...(more > 0 ? [`- và ${fmtNum(more)} kiểu nữa`] : [])] : []),
  ].join('\n')
}

export const wrongItem = (preview: CutImportPreview) => preview.blocks.some((b) => b.code === 'WRONG_ITEM')

export type SteelTone = 'ok' | 'bad' | 'warn'
export interface SteelEntry { key: string; label: string; sub: string; tone: SteelTone; status: string }

export function lineStatus(preview: CutImportPreview, materialId: string, blocks: CutIssue[]): { tone: SteelTone; status: string } {
  const segs = preview.segments.filter((s) => s.materialId === materialId)
  const total = (status: CutSegmentRow['status']) => segs.filter((s) => s.status === status).reduce((t, s) => t + Math.abs(s.delta), 0)
  const has = (...codes: string[]) => blocks.some((b) => codes.includes(b.code))
  if (blocks.length) {
    const short = total('SHORT')
    const status = has('PATTERN_TOO_LONG') ? 'Không vừa cây'
      : has('LENGTH_RANGE', 'LENGTH_STEP') ? 'Sai dài cây'
        : has('ODD_BAR_SHORT') ? 'Thiếu cây lẻ'
          : short ? `Thiếu ${fmtNum(short)} đoạn`
            : has('SEGMENT_UNKNOWN') ? 'Có đoạn lạ' : 'Cần xử lý'
    return { tone: 'bad', status }
  }
  const extra = total('EXTRA')
  if (extra) return { tone: 'warn', status: `Thừa ${fmtNum(extra)} đoạn` }
  const byHand = handCutTotal(segs)
  return { tone: 'ok', status: byHand ? `Đủ, cắt tay ${fmtNum(byHand)} đoạn` : 'Đủ' }
}

/** Danh sách loại sắt bên trái: loại phải chọn đứng trước, rồi tới các dòng sắt theo thứ tự BE trả. */
export function steelEntries(preview: CutImportPreview, split: SplitIssues): SteelEntry[] {
  return [
    ...choosable(preview).map((u) => ({ key: specKey(u.specText), label: u.specText, sub: 'Chưa rõ loại sắt', tone: 'bad' as const, status: 'Chọn loại sắt' })),
    ...preview.lines.map((l) => ({
      key: l.materialId, label: l.label, sub: `${fmtNum(l.bars)} cây`,
      ...lineStatus(preview, l.materialId, split.bySteel[l.materialId] ?? []),
    })),
    ...stockOnlySteels(preview).map((s) => ({
      key: s.materialId, label: s.label, sub: 'File không có',
      ...lineStatus(preview, s.materialId, split.bySteel[s.materialId] ?? []),
    })),
  ]
}

const hasError = (e: SteelEntry) => e.tone === 'bad'

/** Giữ loại đang xem nếu còn; không thì loại đầu tiên có lỗi, rồi loại đầu tiên. */
export function resolveSteel(entries: SteelEntry[], current: string | null): string | null {
  if (current && entries.some((e) => e.key === current)) return current
  return (entries.find(hasError) ?? entries[0])?.key ?? null
}

/** Chỗ kế tiếp phải xử lý: null = lỗi chung phía trên bảng. */
export function nextErrorPlace(entries: SteelEntry[], split: SplitIssues, current: string | null): string | null {
  const bad = entries.filter(hasError).map((e) => e.key)
  if (split.general.length || !bad.length) return null
  return bad[(bad.indexOf(current ?? '') + 1) % bad.length]
}

// ---------- Bảng số ----------

export interface ColumnGroup {
  cutLengthMm: number
  columns: CutLine['columns']
  segment: CutSegmentRow | null
}

/** Các cột cùng chiều dài (BE trả liền nhau) gộp chung 1 nhóm đầu bảng. */
export function columnGroups(line: CutLine, segments: CutSegmentRow[]): ColumnGroup[] {
  const out: ColumnGroup[] = []
  for (const column of line.columns) {
    const last = out[out.length - 1]
    if (last && last.cutLengthMm === column.cutLengthMm) last.columns.push(column)
    else {
      out.push({
        cutLengthMm: column.cutLengthMm, columns: [column],
        segment: segments.find((s) => s.materialId === line.materialId && s.cutLengthMm === column.cutLengthMm) ?? null,
      })
    }
  }
  return out
}

export function segmentText(s: CutSegmentRow | null): { count: string; status: string } {
  if (!s) return { count: '–', status: '' }
  const d = fmtNum(Math.abs(s.delta))
  return {
    count: s.status === 'PIN' ? fmtNum(s.cut) : `${fmtNum(s.cut + s.fromStock + s.manualCut)} / ${fmtNum(s.need)}`,
    status: s.status === 'OK' ? 'Đủ' : s.status === 'SHORT' ? `Thiếu ${d}` : s.status === 'EXTRA' ? `Thừa ${d}` : s.status === 'PIN' ? 'Chốt' : 'Lạ',
  }
}

export interface PatternGroup { key: string; machine: CutMachine; stockLengthMm: number; fromStock: boolean; bars: number; patterns: CutPatternRow[] }

/** Dòng nhóm theo máy rồi theo dài cây (cây mua trước, cây lẻ sau). */
export function patternGroups(line: CutLine): PatternGroup[] {
  const out: PatternGroup[] = []
  for (const machine of MACHINE_ORDER) {
    const ofMachine = line.patterns.filter((p) => p.machine === machine)
    const known = line.lengths.map((l) => l.stockLengthMm)
    // Kiểu 0 cây có thể mang dài không nằm trong `lengths`: vẫn phải hiện để người nhập sửa lại được.
    const lengths = [...known, ...new Set(ofMachine.map((p) => p.stockLengthMm).filter((l) => !known.includes(l)))]
    for (const stockLengthMm of lengths) {
      const patterns = ofMachine.filter((p) => p.stockLengthMm === stockLengthMm)
      if (!patterns.length) continue
      out.push({
        key: `${machine}|${stockLengthMm}`, machine, stockLengthMm, patterns,
        fromStock: !!line.lengths.find((l) => l.stockLengthMm === stockLengthMm)?.fromStock,
        bars: patterns.reduce((t, p) => t + p.bars, 0),
      })
    }
  }
  return out
}

/** { "42": 2, "1": 3 } -> "2 bó 42 + 3 cây lẻ". */
export function bundleText(bundles: Record<string, number> | null): string {
  return Object.entries(bundles ?? {})
    .filter(([, n]) => n > 0)
    .sort(([a], [b]) => Number(b) - Number(a))
    .map(([size, n]) => (size === '1' ? `${fmtNum(n)} cây lẻ` : `${fmtNum(n)} bó ${size}`))
    .join(' + ')
}

/** Ghi chú của tool viết HOA cả câu: đổi sang câu thường, giữ ký hiệu đoạn (A1, B2'). */
export function noteText(note: string): string {
  const s = note.trim().toLowerCase().replace(/(^|\s)([a-z])(\d+'*)(?=[\s,.;]|$)/g, (_, a: string, b: string, c: string) => a + b.toUpperCase() + c)
  return s.charAt(0).toUpperCase() + s.slice(1)
}

// ---------- File ----------

/** 1 dòng mô tả file theo phần BE đã đọc: "MC Laser: V15x0.6, V18x0.7 · 100 cây". */
export function fileText(summary: CutFileSummary | undefined): { text: string; bad: boolean } {
  if (!summary) return { text: '', bad: false }
  if (summary.unreadable) return { text: 'Không phải file lệnh cắt của tool', bad: true }
  if (summary.sheets.some((s) => s.status === 'WELD_JOIN')) return { text: 'Lệnh cắt kiểu hàn nối đuôi, chưa nhập được', bad: true }
  const broken = summary.sheets.filter((s) => s.status === 'SHEET_BAD')
  if (broken.length) return { text: `Không đọc được sheet: ${broken.map((s) => s.name).join(', ')}`, bad: true }
  const text = MACHINE_ORDER.map((m) => {
    const sheets = summary.sheets.filter((s) => s.status === 'OK' && s.machine === m)
    if (!sheets.length) return ''
    const specs = [...new Set(sheets.map((s) => s.specText).filter(Boolean))].join(', ')
    return `${MACHINE_NAME[m]}: ${specs} · ${fmtNum(sheets.reduce((t, s) => t + s.bars, 0))} cây`
  }).filter(Boolean).join(' · ')
  return { text, bad: false }
}

/** ?tab= của đường dẫn (tin báo) -> tab của màn; giá trị khác thì null. */
export function tabFromUrl(param: string | null): 'reimport' | 'history' | null {
  if (param === 'can-nhap-lai') return 'reimport'
  return param === 'da-nhap' ? 'history' : null
}
