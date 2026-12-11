/**
 * Logic thuần cho 2 khối của Giám đốc trong chi tiết lệnh chờ duyệt (gói màn Sếp, việc 1):
 *  - "Vật tư ngoài sắt phải mua thêm nếu duyệt" (xem trước từ BE);
 *  - "Ngày Cắt / Đóng gói vượt 1,3 cont" (lọc cảnh báo của /production-capacity/check).
 * Không React, không gọi mạng - component ở ApprovalBlocks.tsx.
 */
import type { ApprovalPreview, ApprovalPreviewRow } from '../../../../services/production-invoices-api'
import type { CapacityCheckResult, CapacityMissingLoadCont, CapacityWarning } from '../../../../services/production-capacity-api'

/** BE /production-capacity/check nhận tối đa 50 dòng / lần. */
export const CAPACITY_CHUNK_SIZE = 50
/** Mở / đóng lại cùng lệnh trong khoảng này không gọi lại xem trước. */
export const PREVIEW_CACHE_MS = 60_000

export const TEXT = {
  nonSteelTitle: 'Vật tư ngoài sắt phải mua thêm nếu duyệt',
  nonSteelEnough: 'Vật tư ngoài sắt đủ - duyệt lệnh này không phải mua thêm',
  capacityTitle: 'Ngày Cắt / Đóng gói vượt 1,3 cont',
  capacityNone: 'Không có ngày Cắt / Đóng gói nào vượt 1,3 cont',
}

export function chunk<T>(arr: T[], size = CAPACITY_CHUNK_SIZE): T[][] {
  const out: T[][] = []
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size))
  return out
}

/** Chỉ giữ cảnh báo Cắt (Phôi) và Đóng gói; đổi tiền tố "Phôi · " thành "Cắt (Phôi) · ". Bỏ trùng theo xưởng/kho + công đoạn + ngày. */
export function filterCapacityWarnings(warnings: CapacityWarning[]): CapacityWarning[] {
  const seen = new Set<string>()
  const out: CapacityWarning[] = []
  for (const w of warnings) {
    if (w.stage !== 'PHOI' && w.stage !== 'DONG_GOI') continue
    const key = `${w.groupKind}|${w.groupCode}|${w.stage}|${w.day}`
    if (seen.has(key)) continue
    seen.add(key)
    out.push({ ...w, message: relabelPhoi(w.message) })
  }
  return out
}

export function relabelPhoi(message: string): string {
  return message.startsWith('Phôi · ') ? `Cắt (Phôi) · ${message.slice('Phôi · '.length)}` : message
}

/** Gộp kết quả nhiều lô; cảnh báo lọc + bỏ trùng, thiếu số cont bỏ trùng theo mã SKU. */
export function mergeCapacityResults(results: CapacityCheckResult[]): { warnings: CapacityWarning[]; missingSkuCodes: string[] } {
  const warnings = filterCapacityWarnings(results.flatMap((r) => r.warnings ?? []))
  const missing: CapacityMissingLoadCont[] = results.flatMap((r) => r.missingLoadCont ?? [])
  const missingSkuCodes = Array.from(new Set(missing.map((m) => m.skuCode)))
  return { warnings, missingSkuCodes }
}

export function missingLoadText(skuCode: string): string {
  return `Chưa tính được cont cho SKU ${skuCode}: chưa có số bộ / cont`
}

export function capacityErrorText(message: string): string {
  return `Chưa kiểm được năng lực: ${message}`
}

/** 'Ước tính lúc HH:mm, tồn có thể đổi trước khi duyệt' (giờ máy người xem). */
export function estimateNote(computedAt: string): string {
  const d = new Date(computedAt)
  if (Number.isNaN(d.getTime())) return 'Số ước tính, tồn có thể đổi trước khi duyệt'
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  return `Ước tính lúc ${hh}:${mm}, tồn có thể đổi trước khi duyệt`
}

export function otherPendingText(row: Pick<ApprovalPreviewRow, 'otherPendingLenhCodes'>): string | null {
  const codes = row.otherPendingLenhCodes ?? []
  if (codes.length === 0) return null
  return `Chưa trừ ${codes.length} lệnh khác đang chờ duyệt cùng dùng vật tư này: ${codes.join(', ')}`
}

/** Khoá dòng: vật tư + nguồn + quy cách; chỉ số i chỉ để phân biệt khi vẫn trùng hẳn. */
export function rowKey(r: ApprovalPreviewRow, i = 0): string {
  return `${r.materialId}|${r.source}|${r.spec ?? ''}|${i}`
}

export function rowTitle(r: ApprovalPreviewRow): string {
  return r.spec ? `${r.materialName} - ${r.spec}` : r.materialName
}

/** Số dòng "Mua thêm" hiện mặc định (BE đã xếp giảm dần theo Mua thêm). */
export const PREVIEW_VISIBLE_ROWS = 8

export function visibleRows<T>(rows: T[], expanded: boolean, limit = PREVIEW_VISIBLE_ROWS): T[] {
  return expanded || rows.length <= limit ? rows : rows.slice(0, limit)
}

export function canCollapse(total: number, limit = PREVIEW_VISIBLE_ROWS): boolean {
  return total > limit
}

export function rowsSummaryText(total: number): string {
  return `${total} vật tư phải mua thêm`
}

export function toggleRowsText(total: number, expanded: boolean): string {
  return expanded ? 'Thu gọn' : `Xem hết ${total} dòng`
}

export function previewState(p: ApprovalPreview): { showEnough: boolean; hasRows: boolean } {
  const hasRows = p.nonSteel.rows.length > 0
  return { hasRows, showEnough: p.nonSteel.allEnough && !hasRows && p.nonSteel.errors.length === 0 }
}

// ─── Cache 60 giây theo lệnh (dùng chung chức năng cho xem trước) ─────────────────────────
interface CacheEntry<T> { at: number; promise: Promise<T> }

export function createTtlCache<T>(ttlMs = PREVIEW_CACHE_MS, now: () => number = Date.now) {
  const map = new Map<string, CacheEntry<T>>()
  return {
    get(key: string, load: () => Promise<T>): Promise<T> {
      const hit = map.get(key)
      if (hit && now() - hit.at < ttlMs) return hit.promise
      const promise = load()
      map.set(key, { at: now(), promise })
      // Lỗi không được giữ trong cache: lần mở sau gọi lại.
      promise.catch(() => { if (map.get(key)?.promise === promise) map.delete(key) })
      return promise
    },
    clear() { map.clear() },
  }
}
