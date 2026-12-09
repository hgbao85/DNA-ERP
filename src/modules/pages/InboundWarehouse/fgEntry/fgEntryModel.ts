/**
 * Model thuần của "thủ kho thành phẩm nhập thay công nhân" ở 2 màn Chuyền kiểm / Đóng gói (09/12/2026).
 * Kho bật công tắc thì lúc lưu phải chọn công nhân đã làm; kho tắt thì form như cũ. Không import React / api để test bằng vitest.
 */
import { filterWorkers, normalizeVi, WORKER_REQUIRED_TEXT, type PickWorker } from '../../Phoi/workerPickModel'

export type FgKind = 'TRANSFER_CHECK' | 'PACKAGING'

export interface FgWorkerInfo {
  enabled: boolean
  workers: readonly { id: string; name: string; username: string }[]
}

/** off = form như cũ; loading = chờ BE cho biết kho bật hay tắt; pick = hiện ô chọn công nhân (bắt buộc); error = không tải được. */
export type FgPickMode = 'off' | 'loading' | 'pick' | 'error'

export const FG_LOAD_ERROR_TEXT = 'Không tải được danh sách công nhân - thử lại'
export const FG_RECENT_UNKNOWN_WORKER = 'Chưa rõ người'

const KIND_LABEL: Record<FgKind, string> = { TRANSFER_CHECK: 'chuyền kiểm', PACKAGING: 'đóng gói' }

export function kindLabel(kind: FgKind): string {
  return KIND_LABEL[kind]
}

export function emptyWorkersText(kind: FgKind): string {
  return `Kho này chưa có công nhân ${KIND_LABEL[kind]} - báo QLSX tạo tài khoản`
}

export function fgPickMode(info: FgWorkerInfo | null | undefined, loading: boolean, error: string | null | undefined): FgPickMode {
  if (info) return info.enabled ? 'pick' : 'off'
  if (error) return 'error'
  return loading ? 'loading' : 'off'
}

/** Lý do nút Lưu mờ liên quan tới công nhân; null = không chặn. */
export function fgWorkerBlockReason(mode: FgPickMode, kind: FgKind, workerCount: number, workerId: string): string | null {
  if (mode === 'loading') return 'Đang tải danh sách công nhân…'
  if (mode === 'error') return FG_LOAD_ERROR_TEXT
  if (mode !== 'pick') return null
  if (workerCount === 0) return emptyWorkersText(kind)
  if (!workerId) return WORKER_REQUIRED_TEXT
  return null
}

/** Mã công nhân gửi lên BE: chỉ khi kho bật. */
export function fgWorkerIdToSend(mode: FgPickMode, workerId: string): string | undefined {
  return mode === 'pick' && workerId ? workerId : undefined
}

/** Lọc không dấu theo tên / tên đăng nhập; người đang chọn luôn còn trong danh sách. */
export function filterFgWorkers(
  workers: readonly { id: string; name: string; username: string }[],
  query: string,
  selectedId = '',
): { id: string; name: string; username: string }[] {
  const mapped: PickWorker[] = workers.map((w) => ({ id: w.id, fullName: w.name, username: w.username }))
  return filterWorkers(mapped, query, selectedId).map((w) => ({ id: w.id, name: w.fullName, username: w.username }))
}

export { normalizeVi }

export interface ConfirmInput {
  workerName: string
  piCode: string
  sku: string
  pieceName?: string | null
  qty: number
  /** 'mảnh' (chuyền kiểm) / 'thùng' (đóng gói). */
  unit: string
  /** Chuyền kiểm: số dòng lỗi thủ kho gõ kèm (AC8). 0 / không có thì không hiện dòng. */
  defectCount?: number
}

export interface ConfirmRow {
  label: string
  value: string
}

/** Các dòng của hộp xác nhận: Công nhân · Lệnh · SKU · (mảnh) · Số. */
export function buildConfirmRows(i: ConfirmInput): ConfirmRow[] {
  const rows: ConfirmRow[] = [
    { label: 'Công nhân', value: i.workerName },
    { label: 'Lệnh', value: i.piCode || '—' },
    { label: 'SKU', value: i.sku || '—' },
  ]
  if (i.pieceName) rows.push({ label: 'Mảnh', value: i.pieceName })
  rows.push({ label: 'Số', value: `${i.qty} ${i.unit}` })
  if (i.defectCount && i.defectCount > 0) rows.push({ label: 'Lỗi ghi kèm', value: `${i.defectCount} dòng` })
  return rows
}

export interface RecentInput {
  id: string
  at: string
  piCode: string
  sku: string
  pieceName: string | null
  qty: number
  workerName: string | null
  enteredByName: string
}

export interface RecentView {
  key: string
  time: string
  piCode: string
  sku: string
  pieceName: string
  qty: string
  worker: string
  enteredBy: string
}

function two(n: number): string {
  return n < 10 ? `0${n}` : String(n)
}

/** "dd/MM HH:mm" theo giờ máy. */
export function formatRecentTime(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return `${two(d.getDate())}/${two(d.getMonth() + 1)} ${two(d.getHours())}:${two(d.getMinutes())}`
}

export function summarizeFgRecent(rows: readonly RecentInput[] | null | undefined): RecentView[] {
  return (rows ?? []).map((r) => ({
    key: r.id,
    time: formatRecentTime(r.at),
    piCode: r.piCode || '—',
    sku: r.sku || '—',
    pieceName: r.pieceName ?? '',
    qty: String(r.qty),
    worker: r.workerName?.trim() ? r.workerName : FG_RECENT_UNKNOWN_WORKER,
    enteredBy: r.enteredByName || '—',
  }))
}
