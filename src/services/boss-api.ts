/**
 * Gói màn Sếp (10/12/2026): adapter FE ⇄ BE module `boss`. HỢP ĐỒNG theo spec API-3 / API-4 / API-7
 * (`D:/DNA-ERP-BE/.claude/bao-cao/man-sep-2026-12-10/spec.md`) - BE là nguồn đúng, đổi 2 bên cùng lúc.
 * Vai BOSS + ADMIN; riêng gửi lại tin sáng chỉ ADMIN.
 */
import { http } from './core/http'

// ── API-3: GET /boss/overview ──────────────────────────────────────────────────

export interface BossPendingApprovals {
  skuNew: number
  productionOrders: { lenh: number; sku: number }
  deadlineChange: number
  orderCancel: number
  /** = skuNew + productionOrders.sku + deadlineChange + orderCancel (đúng số đỏ trên menu). */
  total: number
}

export interface BossDeliveryRow {
  piId: string
  displayCode: string
  skuCodes: string[]
  /** 'YYYY-MM-DD' (ngày VN). */
  deadline: string
  /** Âm = đã trễ chừng ấy ngày. */
  daysLeft: number
  status: 'LATE' | 'DUE_SOON'
}

export interface BossDelivery {
  late: number
  dueSoon: number
  /** Số lệnh chưa biết tình trạng đóng gói (không tính vào trễ / sắp trễ). */
  unknown: number
  rows: BossDeliveryRow[]
}

export interface BossMaterialDueRow {
  materialName: string
  unit: string
  remainingQty: number
  /** Vật tư đếm + tổng còn thiếu của cả vật tư (chưa làm tròn). BE cũ thiếu field. */
  roundUp?: boolean
  materialRemainingTotal?: number
  lenhCode: string
  deadline: string
  daysLeft: number
  ordered: boolean
}

export interface BossMaterialsDue {
  overdue: number
  deadlineToday: number
  rows: BossMaterialDueRow[]
}

export interface BossOverview {
  generatedAt: string
  pendingApprovals: BossPendingApprovals
  /** null khi BE không lấy được Bảng mốc (có câu trong `errors`). */
  delivery: BossDelivery | null
  /** null khi BE không lấy được vật tư tới hạn. */
  materialsDue: BossMaterialsDue | null
  errors: string[]
}

export async function getBossOverview(): Promise<BossOverview> {
  return http.get<BossOverview>('/boss/overview')
}

// ── API-7: GET /boss/rejections ────────────────────────────────────────────────

export type BossRejectionKind = 'SKU' | 'LENH'

export interface BossRejectionSku {
  skuCode: string
  skuName: string
  quantity: number | null
  poCode: string | null
  customerName: string | null
}

export interface BossRejectionRow {
  id: string
  kind: BossRejectionKind
  /** ISO. */
  rejectedAt: string
  reason: string | null
  rejectedByName: string
  /** Mã lệnh (LSX) lúc bị từ chối; null = lệnh cũ lấy từ nhật ký, không còn mã. */
  lenhDisplayCode: string | null
  skus: BossRejectionSku[]
  /** 'NHAT_KY' = lịch sử trước khi có bảng riêng, lấy lại từ nhật ký hệ thống. */
  source: 'GHI_MOI' | 'NHAT_KY'
}

export interface BossRejectionsPage {
  rows: BossRejectionRow[]
  nextCursor: string | null
}

export interface BossRejectionsQuery {
  kind: BossRejectionKind
  /** 'YYYY-MM-DD' (ngày VN), bỏ trống = không lọc. */
  from?: string
  to?: string
  cursor?: string | null
}

export async function getBossRejections(q: BossRejectionsQuery): Promise<BossRejectionsPage> {
  const params: Record<string, string> = { kind: q.kind }
  if (q.from) params.from = q.from
  if (q.to) params.to = q.to
  if (q.cursor) params.cursor = q.cursor
  return http.get<BossRejectionsPage>('/boss/rejections', { params })
}

// ── API-4: POST /boss/digest/resend (chỉ ADMIN) ────────────────────────────────

export interface BossDigestResendResult {
  /** 'YYYY-MM-DD'. */
  dayKey: string
  recipients: number
  itemCount: number
  sent: boolean
  reason: string | null
}

export async function resendBossDigest(): Promise<BossDigestResendResult> {
  return http.post<BossDigestResendResult>('/boss/digest/resend', {})
}
