/**
 * Logic thuần của các màn KCS (P1, 18/11/2026) - tách khỏi giao diện để test được (vitest môi trường node).
 *
 * 1) Trạng thái dòng (UF2, AC10-AC12): dòng ĐANG MỞ xám theo `blockedReason` của BE; dòng ĐÃ CHỐT (AWAITING_QC) xám theo
 *    `stoppedPis` của GET /floor/review (MF2). KHÔNG tự suy từ order = null.
 * 2) Hộp chấm: Đã báo / Thực có / Lỗi (Cắt) / Làm lại + Bỏ (công đoạn phụ) / Không đạt (mảnh, pat, chân nhôm) -> số thiếu,
 *    kiểm số liệu (không kẹp im lặng) và dựng body gửi BE.
 */
import type { BeClosedTeam, BeReviewBlockedReason, BeReviewReport } from '../../../services/floor-api'
import type { QcReviewSegmentInput } from '../../../services/steel-issues-api'

// ── Chữ người dùng thấy (bảng chữ chung hợp đồng v2, mục 16) ─────────────────────────────────────────────────────
export const MSG_LENH_DUNG = 'Lệnh đang tạm dừng / đã kết thúc - chưa chấm được'
export const MSG_CHUA_GAN_SKU = 'Dữ liệu cũ chưa gắn SKU - chưa chấm được, báo IT'
export const MSG_FORBIDDEN = 'Chưa có quyền xem các đợt đang mở - tải lại trang sau ít phút hoặc đăng nhập lại.'
export const MSG_ACTUAL_CLAMPED = 'Dư thật thì công nhân báo thêm (nếu còn số cần)'

// ── 1) Trạng thái dòng ─────────────────────────────────────────────────────────────────────────────────────────
export type KcsRowPhase = 'OPEN' | 'AWAITING_QC'

export interface KcsRowState {
  /** Tô xám. */
  muted: boolean
  /** Khoá nút Chấm. */
  locked: boolean
  /** Câu hiện trên dòng xám; null = dòng bình thường. */
  message: string | null
  /** Có tính vào số "chờ chấm" của màn hay không (dòng xám không tính, khớp số đỏ menu). */
  counted: boolean
}

export interface StoppedPi { productionInvoiceId: string; code: string }

/** Tra PI dừng theo id (KcsPhoiPage: có productionInvoiceId) hoặc theo mã PI (KcsStagePage: lô / pat chỉ có piCode). */
export function isPiStopped(
  stoppedPis: readonly StoppedPi[] | null | undefined,
  pi: { productionInvoiceId?: string | null; code?: string | null },
): boolean {
  if (!stoppedPis || stoppedPis.length === 0) return false
  return stoppedPis.some(
    (s) =>
      (pi.productionInvoiceId != null && pi.productionInvoiceId !== '' && s.productionInvoiceId === pi.productionInvoiceId) ||
      (pi.code != null && pi.code !== '' && s.code === pi.code),
  )
}

export function blockedMessage(reason: BeReviewBlockedReason | null | undefined): string | null {
  if (reason === 'LENH_DUNG') return MSG_LENH_DUNG
  if (reason === 'CHUA_GAN_SKU') return MSG_CHUA_GAN_SKU
  return null
}

/**
 * Chọn trạng thái 1 dòng.
 *  - OPEN: theo `blockedReason` của dòng (BE đã tính). null / thiếu (BE cũ) = chấm được.
 *  - AWAITING_QC: `piStopped` (PI nằm trong stoppedPis) -> xám, khoá. Ngoài ra chấm được.
 * Đợt đã chấm xong (QC_PASSED / QC_DONE) không qua hàm này.
 */
export function pickRowState(input: {
  phase: KcsRowPhase
  blockedReason?: BeReviewBlockedReason | null
  piStopped?: boolean
}): KcsRowState {
  const message =
    input.phase === 'OPEN'
      ? blockedMessage(input.blockedReason)
      : input.piStopped
        ? MSG_LENH_DUNG
        : null
  const blocked = message !== null
  return { muted: blocked, locked: blocked, message, counted: !blocked }
}

// ── 2) Hộp chấm ────────────────────────────────────────────────────────────────────────────────────────────────
/**
 *  'CAT'  : Cắt - ô "Lỗi - cắt lại" (lỗi nào cũng phải cắt lại, không có Bỏ).
 *  'STEP' : công đoạn phụ - ô "Làm lại" + "Bỏ, cắt lại".
 *  'FLAT' : mảnh Hàn / Sơn / Vật tư TP, pat, chân nhôm - ô "Không đạt".
 */
export type ReviewKind = 'CAT' | 'STEP' | 'FLAT'

/** Số nguyên không âm từ ô nhập; rỗng / chữ / âm -> 0. */
export function parseQty(raw: string | number | null | undefined): number {
  const n = Math.floor(Number(raw))
  return Number.isFinite(n) && n > 0 ? n : 0
}

/**
 * Ô "Thực có": không cho lớn hơn Đã báo (S2 / AC28). Gõ lớn hơn thì tự về Đã báo và báo `clamped` để hiện câu nhắc.
 * Ô rỗng giữ rỗng (= bằng Đã báo).
 */
export function clampActual(raw: string, reported: number): { value: string; clamped: boolean } {
  if (raw.trim() === '') return { value: '', clamped: false }
  const n = parseQty(raw)
  if (n > reported) return { value: String(reported), clamped: true }
  return { value: String(n), clamped: false }
}

export interface RowInput {
  /** Đã báo (số công nhân báo trong đợt). */
  reported: number
  /** Thực có (chuỗi ô nhập); rỗng = bằng Đã báo. */
  actual: string
  /** CAT / FLAT: ô lỗi (Lỗi - cắt lại / Không đạt). */
  failed?: string
  /** STEP: Làm lại. */
  rework?: string
  /** STEP: Bỏ, cắt lại. */
  scrap?: string
}

export interface RowCalc {
  reported: number
  actual: number
  /** Thiếu = Đã báo - Thực có. */
  short: number
  /** Lỗi (CAT / FLAT: ô lỗi; STEP: làm lại + bỏ). */
  failed: number
  rework: number
  scrap: number
  /** Đạt = Đã báo - thiếu - lỗi. */
  passed: number
  /** Câu báo đỏ của dòng (rỗng = hợp lệ). */
  error: string | null
}

const FAILED_WORD: Record<ReviewKind, string> = { CAT: 'lỗi', STEP: 'lỗi', FLAT: 'không đạt' }

/** Tính 1 dòng chấm + kiểm số liệu. Không kẹp im lặng: số sai thì giữ nguyên và trả `error` (màn báo đỏ + khoá nút). */
export function calcRow(kind: ReviewKind, input: RowInput): RowCalc {
  const reported = Math.max(0, Math.floor(input.reported) || 0)
  const actualRaw = input.actual.trim() === '' ? reported : parseQty(input.actual)
  const actual = Math.min(actualRaw, reported)
  const short = reported - actual
  let rework = 0
  let scrap = 0
  let failed = 0
  if (kind === 'STEP') {
    rework = parseQty(input.rework)
    scrap = parseQty(input.scrap)
    failed = rework + scrap
  } else {
    failed = parseQty(input.failed)
  }
  let error: string | null = null
  if (actualRaw > reported) {
    error = `Thực có không được lớn hơn số đã báo (${reported})`
  } else if (short + failed > reported) {
    // Cùng chữ câu 400 của BE. Đợt cắt / công đoạn: màn tự thêm "Cỡ …mm: " phía trước.
    if (kind === 'FLAT') {
      error = short > 0
        ? `Thiếu (${short}) + ${FAILED_WORD[kind]} (${failed}) vượt số đã báo (${reported})`
        : `Số ${FAILED_WORD[kind]} (${failed}) không được vượt số lượng đã báo (${reported})`
    } else {
      error = `${short > 0 ? `thiếu ${short} + lỗi ${failed}` : `lỗi ${failed}`} vượt số đã báo trong đợt (${reported})`
    }
  }
  return { reported, actual, short, failed, rework, scrap, passed: reported - short - failed, error }
}

/** Tổng SL ở tiêu đề nhóm = số đã báo của MỌI dòng đang chờ; lệnh dừng chỉ làm dòng xám, KHÔNG làm tổng về 0. */
export function sumPendingQty(lines: readonly { pendingQty: number }[]): number {
  return lines.reduce((s, l) => s + l.pendingQty, 0)
}

export interface ReviewTotals {
  reported: number
  passed: number
  failed: number
  rework: number
  scrap: number
  short: number
}

export function sumRows(rows: readonly RowCalc[]): ReviewTotals {
  const t: ReviewTotals = { reported: 0, passed: 0, failed: 0, rework: 0, scrap: 0, short: 0 }
  for (const r of rows) {
    t.reported += r.reported
    t.passed += r.passed
    t.failed += r.failed
    t.rework += r.rework
    t.scrap += r.scrap
    t.short += r.short
  }
  return t
}

export function hasBlockingError(rows: readonly RowCalc[]): boolean {
  return rows.some((r) => r.error !== null)
}

/** Dòng tổng hộp chấm: "Đạt · Lỗi (bỏ a, làm lại b) · Thiếu c" (công đoạn phụ có phần trong ngoặc). */
export function totalsText(kind: ReviewKind, t: ReviewTotals): string {
  const failedWord = kind === 'FLAT' ? 'Không đạt' : 'Lỗi'
  const detail = kind === 'STEP' ? ` (bỏ ${t.scrap}, làm lại ${t.rework})` : ''
  return `Đạt ${t.passed} · ${failedWord} ${t.failed}${detail} · Thiếu ${t.short}`
}

/** Câu báo xong (toast): "120 đạt · 3 lỗi · thiếu 5" - chỉ hiện phần khác 0, luôn có "đạt". */
export function doneText(kind: ReviewKind, t: ReviewTotals): string {
  const parts = [`${t.passed} đạt`]
  if (t.failed > 0) parts.push(`${t.failed} ${kind === 'FLAT' ? 'không đạt' : 'lỗi'}`)
  if (t.short > 0) parts.push(`thiếu ${t.short}`)
  return parts.join(' · ')
}

/** Body `segments` của Cắt / công đoạn phụ. Bỏ dòng lỗi 0 và thiếu 0; scrapQty chỉ gửi với công đoạn phụ (và khi có lỗi). */
export function buildSegmentsPayload(
  kind: 'CAT' | 'STEP',
  rows: readonly { segmentSpecId: string; calc: RowCalc }[],
): QcReviewSegmentInput[] {
  const out: QcReviewSegmentInput[] = []
  for (const { segmentSpecId, calc } of rows) {
    if (calc.failed === 0 && calc.short === 0) continue
    const seg: QcReviewSegmentInput = { segmentSpecId, failedQty: calc.failed }
    if (calc.short > 0) seg.shortQty = calc.short
    if (kind === 'STEP' && calc.failed > 0) seg.scrapQty = calc.scrap
    out.push(seg)
  }
  return out
}

/** Body của mảnh Hàn / Sơn / Vật tư TP, pat, chân nhôm: failedQty = không đạt; shortQty chỉ gửi khi > 0. */
export function buildFlatPayload(calc: RowCalc): { failedQty: number; shortQty?: number } {
  return calc.short > 0 ? { failedQty: calc.failed, shortQty: calc.short } : { failedQty: calc.failed }
}

/** Kết quả ĐÃ chấm của 1 đợt (từ qc_review.segments): lỗi, thiếu, bỏ (cắt lại), làm lại. Dùng cho nhãn "đạt (lỗi …)" ở danh sách. */
export function reviewOutcome(
  segments: readonly { failedQty: number; shortQty?: number; scrapQty?: number }[],
): { failed: number; short: number; scrap: number; rework: number } {
  let failed = 0
  let short = 0
  let scrap = 0
  for (const s of segments) {
    failed += s.failedQty
    short += s.shortQty ?? 0
    scrap += s.scrapQty ?? 0
  }
  return { failed, short, scrap, rework: Math.max(0, failed - scrap) }
}

// ── 3) Đợt TỒN CHUNG của xưởng (lỗi C, 07/12/2026): chốt / pat báo theo xưởng, không thuộc lệnh nào ─────────────────
/** Đợt / nhóm không gắn lệnh (productionInvoiceId null hoặc rỗng) = tồn chung của xưởng. */
export function isTonChungGroup(g: { productionInvoiceId?: string | null }): boolean {
  return g.productionInvoiceId == null || g.productionInvoiceId === ''
}

/** Nhãn cột "Lệnh": đợt tồn chung ghi "Tồn chung" kèm tên xưởng; đợt theo lệnh giữ mã lệnh. */
export function tonChungLabel(workshopName: string | null | undefined): string {
  const w = (workshopName ?? '').trim()
  return w ? `Tồn chung · ${w}` : 'Tồn chung'
}

/** Đợt tồn chung KHÔNG bao giờ là "lệnh dừng" (không có lệnh); đợt theo lệnh tra như cũ qua `isPiStopped`. */
export function isGroupStopped(
  stoppedPis: readonly StoppedPi[] | null | undefined,
  g: { productionInvoiceId?: string | null; code?: string | null },
): boolean {
  if (isTonChungGroup(g)) return false
  return isPiStopped(stoppedPis, g)
}

/** Body chốt nhóm: gửi ĐÚNG MỘT trong `productionInvoiceId` (theo lệnh) hoặc `warehouseId` (tồn chung). */
export function closeGroupBody(g: {
  productionInvoiceId: string | null
  warehouseId?: string | null
  recipeId: string
  step: string
}): { productionInvoiceId?: string; warehouseId?: string; recipeId: string; step: string } {
  return isTonChungGroup(g) && g.warehouseId
    ? { warehouseId: g.warehouseId, recipeId: g.recipeId, step: g.step }
    : { productionInvoiceId: g.productionInvoiceId ?? undefined, recipeId: g.recipeId, step: g.step }
}

// ── Gói 2 (08/12/2026): đợt "Cả tổ" của thống kê nhập thay ─────────────────────────────────────────────────────────

/** Nhãn thay tên 1 người ở đợt do thống kê nhập thay (BE cũng trả `ownerName = "Cả tổ"`). */
export const TEAM_LABEL = 'Cả tổ'

/** Tên hiện ở cột "Người báo" của đợt đang mở: đợt cả tổ luôn là "Cả tổ" (không phải tên tài khoản nhập). */
export function ownerText(g: {
  isTeam?: boolean | null
  ownerName?: string | null
  workerName?: string | null
  openedByName?: string | null
}): string | null {
  if (g.isTeam) return TEAM_LABEL
  return g.ownerName ?? g.workerName ?? g.openedByName ?? null
}

/** Phần khoá nhóm công đoạn phụ: đợt cả tổ khác đợt "chưa biết người" (cả hai đều workerId = null). */
export function stepGroupWorkerKey(g: { isTeam?: boolean | null; workerId: string | null }): string {
  return g.isTeam ? 'team' : (g.workerId ?? 'null')
}

/** Chỗ trống khi không rõ tên người (không để chữ "null" lên màn). */
export const NO_NAME = '—'

/** Tên chủ đợt luôn là chữ: đợt cả tổ "Cả tổ", đợt thường tên người mở / người làm, thiếu hết thì gạch. */
export function reviewOwnerName(g: Parameters<typeof ownerText>[0]): string {
  return ownerText(g) ?? NO_NAME
}

/** Chốt nhóm công đoạn phụ: đợt cả tổ gửi `isTeam: true` và KHÔNG gửi `workerId`; đợt thường gửi `workerId` như cũ. */
export function closeStepGroupBody(
  g: { isTeam?: boolean | null; workerId: string | null; material: { materialId: string }; step: string; order?: { productionOrderId: string } | null },
  productionInvoiceId: string,
): {
  productionInvoiceId: string; materialId: string; step: string; productionOrderId: string | null; workerId?: string | null; isTeam?: boolean
} {
  const base = { productionInvoiceId, materialId: g.material.materialId, step: g.step, productionOrderId: g.order?.productionOrderId ?? null }
  return g.isTeam ? { ...base, isTeam: true } : { ...base, workerId: g.workerId }
}

/** Người LÀM của 1 lần nhập (không phải tài khoản nhập); BE cũ chưa trả `workerName` thì lấy `reportedByName`; thiếu hết thì gạch. */
export function reportWorkerName(rep: { workerName?: string | null; reportedByName?: string | null }): string {
  return (rep.workerName ?? rep.reportedByName ?? '').trim() || NO_NAME
}

/** "nhập bởi {tên}" khi người bấm lưu khác người làm (thống kê nhập thay); công nhân tự báo hoặc BE cũ chưa trả thì null. */
export function reportEnteredByText(rep: { workerName?: string | null; reportedByName?: string | null; enteredByName?: string | null }): string | null {
  const by = (rep.enteredByName ?? '').trim()
  if (!by) return null
  const worker = reportWorkerName(rep)
  return worker !== NO_NAME && worker.toLowerCase() === by.toLowerCase() ? null : `nhập bởi ${by}`
}

/** "Nguyễn A" hoặc "Nguyễn A · nhập bởi Hòa"; null = không có thông tin gì. */
export function reportWhoText(rep: { workerName?: string | null; reportedByName?: string | null; enteredByName?: string | null }): string | null {
  const worker = reportWorkerName(rep)
  const by = reportEnteredByText(rep)
  if (worker === NO_NAME) return by
  return by ? `${worker} · ${by}` : worker
}

/**
 * Từng lần nhập của 1 đợt, hiện dưới ô "Người báo" khi đợt do thống kê nhập thay (cả tổ, hoặc có lần người nhập khác người làm).
 * Đợt công nhân tự báo như cũ thì không hiện (trả mảng rỗng). Bỏ lần đã hủy. `timeText` đổi giờ ISO thành chữ.
 */
export function reportWhoLines(
  reports: readonly ReportWho[] | null | undefined,
  isTeam: boolean | null | undefined,
  timeText: (iso: string) => string,
): string[] {
  return proxyReports(reports, isTeam).flatMap((r) => {
    const who = reportWhoText(r)
    return who ? [`${timeText(r.createdAt)} · ${who}`] : []
  })
}

export interface ReportWho {
  createdAt: string
  workerName?: string | null
  reportedByName?: string | null
  enteredByName?: string | null
  reversed?: unknown
}

/** Các lần nhập còn hiệu lực của đợt do thống kê nhập thay (đợt cả tổ, hoặc có lần người nhập khác người làm); rỗng nếu công nhân tự báo. */
export function proxyReports<T extends ReportWho>(reports: readonly T[] | null | undefined, isTeam: boolean | null | undefined): T[] {
  const live = (reports ?? []).filter((r) => !r.reversed)
  const proxy = !!isTeam || live.some((r) => reportEnteredByText(r) !== null)
  return proxy ? live : []
}

// ── Gói 2: ghép đợt cả tổ ĐÃ CHỐT (`closedTeam` của GET /floor/review) vào thẻ đợt đọc từ danh sách cũ ─────────────────

/** Phần của đợt cả tổ đã chốt dùng cho thẻ + hộp Chấm. */
export interface ClosedTeamHit {
  isTeam: true
  ownerName: string
  reports: BeReviewReport[]
}

export interface ClosedTeamLookup {
  cut: (id: string | null | undefined) => ClosedTeamHit | undefined
  step: (id: string | null | undefined) => ClosedTeamHit | undefined
  batch: (id: string | null | undefined) => ClosedTeamHit | undefined
}

/** Tra đợt cắt / nhóm công đoạn phụ / lô mảnh đã chốt theo id. Không có trong `closedTeam` (đợt riêng, quá 30 ngày, BE cũ) thì trả undefined: thẻ giữ như cũ. */
export function closedTeamLookup(ct: BeClosedTeam | null | undefined): ClosedTeamLookup {
  const index = <T extends ClosedTeamHit>(list: readonly T[] | undefined, idOf: (x: T) => string) => {
    const m = new Map<string, ClosedTeamHit>()
    for (const x of list ?? []) m.set(idOf(x), { isTeam: true, ownerName: x.ownerName || TEAM_LABEL, reports: x.reports ?? [] })
    return (id: string | null | undefined) => (id == null ? undefined : m.get(String(id)))
  }
  return {
    cut: index(ct?.cutBundles, (x) => x.cutBundleId),
    step: index(ct?.stepBundles, (x) => x.stepBundleId),
    batch: index(ct?.pieceBatches, (x) => x.productionBatchId),
  }
}
