/**
 * Model thuần của "nhập nhiều mảnh một lần" ở màn Chuyền kiểm của thủ kho thành phẩm (09/12/2026).
 * Lọc mảnh nhập được, kiểm số ≤ còn lại, gửi tuần tự từng mảnh, gom kết quả từng dòng.
 * BE không chống trùng theo Idempotency-Key: lỗi mạng / 5xx là "chưa rõ đã lưu chưa", không cho bấm lại ngay.
 * Không import React / api để test bằng vitest.
 */
import { ApiError } from '../../../../services/core/apiError'
import { fgWorkerBlockReason, type FgKind, type FgPickMode } from './fgEntryModel'

export interface BatchPieceInput {
  pieceId: string
  pieceName: string
  totalQty: number
  readyQty: number
  checkedQty: number
}

export interface BatchPiece extends BatchPieceInput {
  /** Số còn kiểm được = min(Tổng cần, Hiện có) - Đã kiểm. */
  remaining: number
}

export function pieceRemaining(p: BatchPieceInput): number {
  return Math.max(0, Math.min(p.totalQty, p.readyQty) - p.checkedQty)
}

/** Mảnh nhập được: còn lại > 0 (Hiện có chưa kiểm hết). */
export function batchablePieces(pieces: readonly BatchPieceInput[] | null | undefined): BatchPiece[] {
  return (pieces ?? [])
    .map((p) => ({ ...p, remaining: pieceRemaining(p) }))
    .filter((p) => p.remaining > 0)
}

export interface QtyCheck {
  qty: number
  error: string | null
}

/** Ô trống = 0 (bỏ qua mảnh). Phải là số nguyên dương và không vượt số còn lại. */
export function parseBatchQty(raw: string | undefined, remaining: number): QtyCheck {
  const text = (raw ?? '').trim()
  if (text === '') return { qty: 0, error: null }
  const n = Number(text)
  if (!Number.isFinite(n) || !Number.isInteger(n) || n < 0) return { qty: 0, error: 'Nhập số nguyên từ 0 trở lên' }
  if (n > remaining) return { qty: n, error: `Tối đa ${remaining}` }
  return { qty: n, error: null }
}

export interface BatchLine {
  pieceId: string
  pieceName: string
  qty: number
  remaining: number
  error: string | null
}

export interface BatchPlan {
  /** Mọi dòng có gõ số (kể cả dòng sai). */
  lines: BatchLine[]
  /** Dòng hợp lệ có số > 0, theo thứ tự bảng. */
  toSend: BatchLine[]
  hasError: boolean
}

export function buildBatchPlan(pieces: readonly BatchPiece[], inputs: Readonly<Record<string, string>>): BatchPlan {
  const lines: BatchLine[] = []
  for (const p of pieces) {
    const c = parseBatchQty(inputs[p.pieceId], p.remaining)
    if (c.qty > 0 || c.error) {
      lines.push({ pieceId: p.pieceId, pieceName: p.pieceName, qty: c.qty, remaining: p.remaining, error: c.error })
    }
  }
  return { lines, toSend: lines.filter((l) => !l.error && l.qty > 0), hasError: lines.some((l) => !!l.error) }
}

export const BATCH_EMPTY_TEXT = 'Nhập số đạt cho ít nhất một mảnh'
export const BATCH_ERROR_TEXT = 'Có dòng nhập sai - sửa lại trước khi lưu'

/** Lý do nút Lưu mờ; null = bấm được. */
export function batchBlockReason(
  plan: BatchPlan, mode: FgPickMode, kind: FgKind, workerCount: number, workerId: string,
): string | null {
  if (plan.hasError) return BATCH_ERROR_TEXT
  if (plan.toSend.length === 0) return BATCH_EMPTY_TEXT
  return fgWorkerBlockReason(mode, kind, workerCount, workerId)
}

/** Chữ nút lưu: đã chọn công nhân thì "Lưu cho <tên>"; kho tắt chỉ "Lưu". */
export function batchSaveLabel(mode: FgPickMode, workerName: string, saving: boolean): string {
  if (saving) return 'Đang lưu...'
  return fgSaveLabel(mode, workerName, 'Lưu')
}

/**
 * Chữ nút xác nhận của hộp Kiểm / Đóng gói: đã chọn công nhân (kho bật) thì "Lưu cho <tên>";
 * kho bật mà chưa chọn thì "Lưu"; kho tắt thì `offLabel` (cũ là "Xác nhận").
 */
export function fgSaveLabel(mode: FgPickMode, workerName: string, offLabel = 'Xác nhận'): string {
  if (mode !== 'pick') return offLabel
  const name = workerName.trim()
  return name ? `Lưu cho ${name}` : 'Lưu'
}

export type LineStatus = 'ok' | 'error' | 'unknown'

export interface LineResult {
  pieceId: string
  pieceName: string
  qty: number
  status: LineStatus
  message: string
}

export const UNKNOWN_SAVED_TEXT = 'Chưa rõ đã lưu chưa - xem cột Đã kiểm / Lần nhập gần đây trước khi nhập lại'

/** Không rõ đã ghi chưa: mất mạng / quá giờ chờ (statusCode 0) hoặc lỗi máy chủ 5xx. BE không chống trùng nên KHÔNG bấm lại ngay. */
export function isUnknownOutcome(err: unknown): boolean {
  if (!(err instanceof ApiError)) return false
  return err.statusCode === 0 || err.statusCode >= 500
}

/** Gửi tuần tự từng dòng; dòng lỗi không chặn dòng sau. `send` ném lỗi thì ghi câu lỗi của BE; lỗi mạng / 5xx là "chưa rõ". */
export async function runBatch(
  lines: readonly BatchLine[],
  send: (line: BatchLine) => Promise<unknown>,
): Promise<LineResult[]> {
  const out: LineResult[] = []
  for (const l of lines) {
    try {
      await send(l)
      out.push({ pieceId: l.pieceId, pieceName: l.pieceName, qty: l.qty, status: 'ok', message: 'Đã lưu' })
    } catch (e) {
      if (isUnknownOutcome(e)) {
        out.push({ pieceId: l.pieceId, pieceName: l.pieceName, qty: l.qty, status: 'unknown', message: UNKNOWN_SAVED_TEXT })
      } else {
        out.push({
          pieceId: l.pieceId, pieceName: l.pieceName, qty: l.qty, status: 'error',
          message: e instanceof Error && e.message ? e.message : 'Không lưu được',
        })
      }
    }
  }
  return out
}

/**
 * Sau khi tải lại bảng: dòng "chưa rõ" mà Đã kiểm tăng đúng số vừa gửi (so trước / sau) thì coi là đã lưu;
 * còn lại giữ "chưa rõ" (và giữ số trong ô).
 */
export function resolveUnknown(
  results: readonly LineResult[],
  before: Readonly<Record<string, number>>,
  after: Readonly<Record<string, number>>,
): LineResult[] {
  return results.map((r) => {
    if (r.status !== 'unknown') return r
    const grew = (after[r.pieceId] ?? 0) - (before[r.pieceId] ?? 0)
    return grew === r.qty ? { ...r, status: 'ok', message: 'Đã lưu' } : r
  })
}

export function summarizeBatch(results: readonly LineResult[]): { ok: number; failed: number; text: string } {
  const ok = results.filter((r) => r.status === 'ok').length
  const failed = results.length - ok
  const unknown = results.filter((r) => r.status === 'unknown').length
  const base = failed === 0 ? `Đã lưu ${ok} mảnh` : ok === 0 ? `Không lưu được ${failed} mảnh` : `Đã lưu ${ok} mảnh, lỗi ${failed} mảnh`
  return { ok, failed, text: unknown > 0 ? `${base} (${unknown} mảnh chưa rõ đã lưu chưa)` : base }
}

/** Xoá ô nhập của các dòng đã lưu xong; dòng lỗi giữ nguyên để sửa / bấm lại. */
export function clearSavedInputs(inputs: Readonly<Record<string, string>>, results: readonly LineResult[]): Record<string, string> {
  const next = { ...inputs }
  for (const r of results) if (r.status === 'ok') delete next[r.pieceId]
  return next
}
