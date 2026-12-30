/**
 * Màn "Nhập bảng cắt" (26/12/2026): thống kê Phôi tải file LENH_CAT… của tool cắt lên, BE đọc và kiểm, rồi lưu thành phương án cắt.
 * Khuôn dữ liệu khớp BE `src/modules/cutting-proposals/cut-import/cut-import.types.ts`. FE chỉ đọc file Excel thành lưới chữ (planFileReader.ts),
 * mọi luật (ghép loại sắt, đủ đoạn, cây lẻ) nằm ở BE: sửa số nào trên màn thì gọi lại `previewCutImport`.
 */
import type { CutPlanSource } from '../types/admin'
import { http } from './core/http'
import type { CuttingProposal } from './cutting-proposals-api'

/** Giới hạn khớp BE. */
export const CUT_IMPORT_MAX_FILES = 10
export const CUT_IMPORT_MAX_SHEETS = 40
export const CUT_IMPORT_MAX_COLS = 200

export type CutMachine = 'LASER' | 'TU_DONG' | 'GAT_GU'

export interface CutImportFileInput {
  /** Khoá FE đặt cho mỗi file (newUuid), giữ nguyên khi thêm / bỏ file khác. */
  key: string
  fileName: string
  sheets: { name: string; rows: string[][] }[]
}

export type CutImportTarget =
  | { productionInvoiceItemIds: string[]; quantities?: { productionInvoiceItemId: string; quantity: number }[] }
  | { productionInvoiceId: string }
  | { productionOrderId: string }

export interface CutImportEdits {
  materialChoices?: Record<string, string>
  /** `CutPatternRow.id` -> số cây. */
  bars?: Record<string, number>
  lengths?: { materialId: string; fileLengthMm: number; stockLengthMm: number }[]
  purchaseLengths?: Record<string, number>
  stockUse?: { segmentSpecId: string; qty: number }[]
  /** Đoạn V14 ngắn tool chừa ra, xưởng cắt tay từ phôi dư (29/12/2026). */
  manualCut?: { segmentSpecId: string; qty: number }[]
}

export interface CutImportPreviewInput {
  target: CutImportTarget
  workshopId: string
  files: CutImportFileInput[]
  edits?: CutImportEdits
}

export type CutBlockCode =
  | 'FILE_UNREADABLE' | 'SHEET_BAD' | 'WELD_JOIN' | 'FILE_DUPLICATE' | 'PATTERN_BAD' | 'PATTERN_TOO_LONG'
  | 'STEEL_UNKNOWN' | 'STEEL_CHOOSE' | 'STEEL_MISSING' | 'SEGMENT_SHORT' | 'SEGMENT_UNKNOWN'
  | 'LENGTH_RANGE' | 'LENGTH_STEP' | 'ODD_BAR_SHORT' | 'WRONG_ITEM'
export type CutWarningCode =
  | 'STEEL_AUTO' | 'BUNDLE' | 'LENGTH_CUSTOM' | 'LENGTH_BOUGHT' | 'LENGTH_ROUNDED' | 'NO_LASER' | 'SEGMENT_EXTRA' | 'PIN' | 'HAS_DRAFT' | 'STOCK_LEFT' | 'PLATE_SKIPPED'

export interface CutIssue<Code extends string = CutBlockCode | CutWarningCode> {
  code: Code
  /** Câu tiếng Việt, hiện thẳng. */
  message: string
  fileKey?: string
  sheetName?: string
  specText?: string
  materialId?: string
  cutLengthMm?: number
  patternId?: string
}

export interface CutFileSummary {
  key: string
  fileName: string
  unreadable: boolean
  sheets: {
    name: string
    status: 'OK' | 'SKIPPED' | 'SHEET_BAD' | 'WELD_JOIN'
    machine: CutMachine | null
    specText: string | null
    stockLengthMm: number | null
    bars: number
  }[]
}

export interface CutPatternRow {
  id: string
  fileKey: string
  sheetName: string
  patternNo: number
  machine: CutMachine
  stockLengthMm: number
  fileLengthMm: number
  bars: number
  barsInFile: number
  /** Âm = các đoạn không vừa cây. */
  offcutMm: number
  bad: boolean
  /** { "42": 2, "1": 3 } = 2 bó 42 + 3 cây lẻ; máy laser = null. */
  bundles: Record<string, number> | null
  note: string
  counts: { columnKey: string; count: number }[]
}

export interface CutLine {
  materialId: string
  label: string
  specTexts: string[]
  chosen: { specText: string; materialIds: string[] } | null
  purchaseLengthMm: number
  lengths: { stockLengthMm: number; fileLengthsMm: number[]; bars: number; fromStock: boolean; stockFree: number | null }[]
  bars: number
  barsByMachine: Partial<Record<CutMachine, number>>
  /** Mọi khúc thừa so với tổng dài cây; chỉ để xem, không so ngưỡng. */
  wastePct: number
  hasBadPattern: boolean
  /** Mỗi chi tiết 1 cột; đoạn dài đứng trước. Các cột cùng `cutLengthMm` nằm liền nhau. */
  columns: { key: string; symbol: string | null; name: string; cutLengthMm: number; pin: boolean; salvage: boolean }[]
  patterns: CutPatternRow[]
}

export type CutSegmentStatus = 'OK' | 'SHORT' | 'EXTRA' | 'UNKNOWN' | 'PIN'

export interface CutSegmentRow {
  materialId: string
  label: string
  cutLengthMm: number
  segmentSpecId: string | null
  names: string[]
  need: number
  cut: number
  fromStock: number
  stockFree: number
  /** Số đoạn đã khai cắt tay từ phôi dư. */
  manualCut: number
  /** Cỡ này khai cắt tay được (BE quyết). */
  canCutByHand: boolean
  /** cut + fromStock + manualCut - need. */
  delta: number
  status: CutSegmentStatus
}

export interface CutImportPreview {
  checkHash: string
  canSave: boolean
  files: CutFileSummary[]
  blocks: CutIssue<CutBlockCode>[]
  warnings: CutIssue<CutWarningCode>[]
  lines: CutLine[]
  segments: CutSegmentRow[]
  unresolved: { specText: string; candidates: { materialId: string; label: string }[] }[]
  summary: {
    bars: number
    wastePct: number
    hasBadPattern: boolean
    /** null = chưa biết (còn loại sắt chưa ghép, hoặc nhầm mã hàng). */
    shortSegments: number | null
  }
}

export interface CutImportMatch {
  files: CutFileSummary[]
  groups: { items: { productionInvoiceItemId: string; quantity: number }[]; by: 'SEGMENTS' | 'NAME' }[]
  /** Vị trí nhóm đủ chắc để chọn sẵn; null = người nhập tự chọn. */
  autoPick: number | null
}

export interface CutImportStatus {
  /** Xưởng đang dùng. */
  workshops: { id: string; code: string; name: string; source: CutPlanSource }[]
  /** Có quyền nhập, và có xưởng trong phạm vi đang nhập từ tool. */
  canImport: boolean
  /** Số bảng cắt còn phải nhập lại (số đỏ). */
  reimportCount: number
  /** Số bảng đã nhập còn chờ tạo lệnh / chưa dùng được mà tài khoản thấy. BE cũ không trả = 0. */
  openCount?: number
}

export interface CutImportItem {
  productionInvoiceItemId: string
  skuCode: string
  skuName: string | null
  orderCode: string | null
  /** Số bộ còn chờ lên lệnh. */
  quantity: number
  /** yyyy-mm-dd. */
  steelNeedDate: string | null
  /** Có thì không chọn được, vd "Chưa có định mức". */
  blockedReason: string | null
  /** Đang có bảng cắt khác chờ tạo lệnh. */
  hasDraft: boolean
  /** Khoá đếm mã trong luật gộp: cùng khoá tính 1 mã. */
  mergeKey: string
}

export interface CutImportReimport {
  /** Lệnh gộp hay lệnh của 1 mã hàng. */
  target: { productionInvoiceId: string } | { productionOrderId: string }
  code: string
  workshopId: string
  workshopName: string
  items: { skuCode: string; skuName: string | null; quantity: number }[]
  reason: string
  /** ISO. */
  at: string
  /** Số cây của bảng đang dùng; null khi lệnh chưa có bảng nào được duyệt. */
  currentBars: number | null
  /** Mã phiếu xuất kho đang chờ ký có sắt của lệnh: thủ kho xác nhận hoặc huỷ xong mới nhập lại được. */
  pendingSlips: string[]
}

export interface CutImportOptions {
  /** Chỉ xưởng đang nhập từ tool, trong phạm vi tài khoản. */
  workshops: { id: string; name: string; hasLaser: boolean }[]
  items: CutImportItem[]
  reimports: CutImportReimport[]
  maxSkus: number
}

/** NOT_APPLIED = bảng nhập lại đã lưu mà chưa duyệt được (lỗi), Admin bấm "Tạo lại" ở Lệnh sản xuất. */
export type CutImportHistoryStatus = 'WAITING' | 'ORDERED' | 'RETURNED' | 'NOT_APPLIED' | 'REPLACED'

export interface CutImportHistoryRow {
  id: string
  /** ISO. */
  createdAt: string
  createdByName: string
  workshopName: string
  items: { skuCode: string; skuName: string | null; quantity: number }[]
  fileNames: string[]
  totalBars: number
  wastePct: number
  /** Số đoạn cắt thừa so với định mức. */
  extraSegments?: number
  status: CutImportHistoryStatus
  /** Mã lệnh khi đã lên lệnh. */
  invoiceCode: string | null
  returnReason: string | null
  canDelete: boolean
}

export interface CutImportSaveResult {
  id: string
  /** WAITING = chờ tạo lệnh; ORDERED = lệnh đã dùng bảng mới. */
  status: CutImportHistoryStatus
}

/** Gửi dưới dạng file JSON trong multipart: thân JSON thường bị BE giới hạn 100 KB. */
function asForm(payload: unknown): FormData {
  const form = new FormData()
  form.append('file', new Blob([JSON.stringify(payload)], { type: 'application/json' }), 'bang-cat.json')
  return form
}
const MULTIPART = { headers: { 'Content-Type': 'multipart/form-data' } }
const enc = encodeURIComponent

export function getCutImportStatus() {
  return http.get<CutImportStatus>('/cutting-imports/status')
}

export function getCutImportOptions() {
  return http.get<CutImportOptions>('/cutting-imports/options')
}

/** Tìm mã hàng khớp với file (không ghi gì). */
export function matchCutImport(files: CutImportFileInput[]) {
  return http.post<CutImportMatch>('/cutting-imports/match', asForm({ files }), MULTIPART)
}

/** Đọc + kiểm (không ghi gì). */
export function previewCutImport(input: CutImportPreviewInput) {
  return http.post<CutImportPreview>('/cutting-imports/preview', asForm(input), MULTIPART)
}

/**
 * Lưu. `idempotencyKey` do màn giữ cho tới khi lưu xong hoặc nội dung đổi: bấm lại sau khi mạng rớt thì BE trả đúng bảng đã lưu.
 * 409 = số liệu vừa đổi (định mức, tồn kho): xem trước lại rồi lưu.
 */
export function saveCutImport(input: CutImportPreviewInput & { checkHash: string }, idempotencyKey: string) {
  return http.post<CutImportSaveResult>('/cutting-imports', asForm(input), {
    headers: { ...MULTIPART.headers, 'Idempotency-Key': idempotencyKey },
  })
}

/** 30 bảng gần nhất. */
export function listCutImports() {
  return http.get<CutImportHistoryRow[]>('/cutting-imports')
}

/** Người nhập xem lại 1 bảng đã nhập (thống kê không có quyền mở phương án cắt). */
export function getCutImport(id: string) {
  return http.get<CuttingProposal>(`/cutting-imports/${enc(id)}`)
}

/** Xoá bảng chưa lên lệnh. */
export function deleteCutImport(id: string) {
  return http.del<void>(`/cutting-imports/${enc(id)}`)
}
