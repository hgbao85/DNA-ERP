/**
 * Màn "Nhập sản lượng" (Gói 2, 08/12/2026): tài khoản thống kê / Admin nhập sản lượng THAY công nhân ở xưởng đã bật công tắc.
 * BE `src/modules/floor/floor-entry.controller.ts` (họ `/floor/entry`). Quyền kiểm ở BE (statsStages chứa tổ, hoặc Admin);
 * ngữ cảnh máy và kết quả báo cùng hình với màn quét (`floor-api.ts`), chỉ khác: gọi theo id máy (không mã QR) và có `workerId`.
 */
import { http } from './core/http'
import type { BeScanContext, BeScanMaterial, FloorStage, ScanReportInput } from './floor-api'
import type { SolverMachine } from '../types/admin'

export interface BeEntryWorkshop {
  id: string
  code: string
  name: string
  /** Công tắc "thống kê nhập thay" của xưởng. FE chỉ cho chọn xưởng đã bật. */
  statsEntryEnabled: boolean
}

export interface BeEntryScope {
  /** Tổ tài khoản được nhập thay (Admin: cả 3 tổ). */
  stages: FloorStage[]
  isAdmin: boolean
  /** Mọi xưởng đang hoạt động (tài khoản gắn xưởng chỉ thấy xưởng của mình). */
  workshops: BeEntryWorkshop[]
}

export type EntryWorkstationKind = 'CUT' | 'STEP' | 'PIECE'

export interface BeEntryWorkstation {
  id: string
  code: string
  name: string
  kind: EntryWorkstationKind
  stage: FloorStage
  processStep: string | null
  cutMachineType: SolverMachine | null
}

export interface BeEntryWorker {
  id: string
  fullName: string
  username: string
}

export interface BeEntryRecent {
  floorReportId: string
  /** ISO. */
  createdAt: string
  workerName: string | null
  enteredByName: string
  workstationName: string | null
  lsxCode: string | null
  skuCode: string | null
  /** "Cắt: 450 mm × 20" / "Hàn: Pat × 5". */
  summary: string
  qty: number
}

/** Thân POST báo sản lượng thay: như màn quét + công nhân đã làm (bắt buộc). */
export interface EntryReportInput extends ScanReportInput {
  workerId: string
}

export interface BeEntryReportResult {
  floorReportId?: string | number
  entry: { floorReportId: string; workerId: string; workerName: string; enteredById: string }
}

const key = (idempotencyKey: string) => ({ headers: { 'Idempotency-Key': idempotencyKey } })
const enc = encodeURIComponent

export function getEntryScope() {
  return http.get<BeEntryScope>('/floor/entry/scope')
}

function listQuery(workshopId: string, stage: FloorStage) {
  return `workshopId=${enc(workshopId)}&stage=${enc(stage)}`
}

export function listEntryWorkstations(workshopId: string, stage: FloorStage) {
  return http.get<BeEntryWorkstation[]>(`/floor/entry/workstations?${listQuery(workshopId, stage)}`)
}

export function listEntryWorkers(workshopId: string, stage: FloorStage) {
  return http.get<BeEntryWorker[]>(`/floor/entry/workers?${listQuery(workshopId, stage)}`)
}

/** Trạng thái nhận sắt của 1 loại sắt trong ngữ cảnh máy (BE thêm cạnh `hasReceivedSteel`; BE cũ chưa trả -> undefined). */
export type BeEntryReceiveState = 'NOT_ISSUED' | 'TO_RECEIVE' | 'RECEIVED'

/** Loại sắt trong ngữ cảnh máy kèm trạng thái nhận sắt (trường thêm, optional). */
export type BeEntryScanMaterial = BeScanMaterial & { receiveState?: BeEntryReceiveState; toReceiveIssueIds?: string[] }

/** Số công nhân đang hoạt động của tổ mà CHƯA gắn xưởng (để báo QLSX gắn xưởng khi danh sách công nhân trống). */
export function getEntryUnassignedCount(stage: FloorStage) {
  return http.get<{ count: number }>(`/floor/entry/workers/unassigned-count?stage=${enc(stage)}`)
}

export function listEntryRecent(workshopId: string, stage: FloorStage, limit = 20) {
  return http.get<BeEntryRecent[]>(`/floor/entry/recent?${listQuery(workshopId, stage)}&limit=${limit}`)
}

/** Ngữ cảnh máy theo id (thay quét tem): cùng hình `GET /floor/scan/:token`. `workerId` cần cho Hàn / Sơn (mảnh theo người). */
export function getEntryContext(workstationId: string, p: { productionInvoiceId?: string | null; workerId?: string | null } = {}) {
  const q = new URLSearchParams()
  if (p.productionInvoiceId) q.set('productionInvoiceId', p.productionInvoiceId)
  if (p.workerId) q.set('workerId', p.workerId)
  const qs = q.toString()
  return http.get<BeScanContext>(`/floor/entry/workstations/${enc(workstationId)}/context${qs ? `?${qs}` : ''}`)
}

/** Lô sắt kho đã xuất, chờ xưởng nhận (cùng dạng danh sách "Khu nhận sắt" cũ). */
export interface BeEntrySteel {
  steelIssueId: string
  productionInvoiceId: string
  piCode: string
  materialCode: string
  materialName: string
  barCount: number
  barLengthMm: number
  issuedAt: string
  issuedByName: string | null
}

/** Danh sách lô sắt chờ nhận của 1 xưởng (tổ Phôi hoặc Admin). */
export function listEntrySteelToReceive(workshopId: string) {
  return http.get<BeEntrySteel[]>(`/floor/entry/steel-to-receive?workshopId=${enc(workshopId)}`)
}

/** Xác nhận nhận 1 lô sắt. `receivedBarCount` bỏ trống = đúng số kho đã xuất. */
export function receiveEntrySteel(steelIssueId: string, data: { workshopId: string; receivedBarCount?: number }) {
  return http.post<unknown>(`/floor/entry/steel-issues/${enc(steelIssueId)}/receive`, data)
}

export function postEntryReport(workstationId: string, data: EntryReportInput, idempotencyKey: string) {
  return http.post<BeEntryReportResult>(`/floor/entry/workstations/${enc(workstationId)}/reports`, data, key(idempotencyKey))
}

/** Loại tem: máy cắt / công đoạn phụ / điểm mảnh, hoặc tem "Khu nhận sắt". */
export type EntryTagKind = EntryWorkstationKind | 'STEEL_RECEIVE'

/** Kết quả tra mã tem QR (link `/?m=...&ws=<mã tem>`): máy / điểm tem này gắn với. */
export interface BeEntryTag {
  workstationId: string
  workshopId: string
  stage: FloorStage
  kind: EntryTagKind
  name: string
}

/** Tra mã tem (quét bằng camera điện thoại) ra xưởng, tổ, máy để chọn sẵn ở màn "Nhập sản lượng". */
export function getEntryByToken(token: string) {
  return http.get<BeEntryTag>(`/floor/entry/by-token/${enc(token)}`)
}

/** Pallet Chờ sơn của 1 lệnh + mảnh có đan ở kho Sơn của xưởng điểm sơn (rà soát 18/12/2026, C1). */
export interface BeEntryPallet {
  palletId: string
  code: string
  qty: number
  loadedAt: string
}

export function listEntryPallets(workstationId: string, productionOrderId: string, pieceId: string) {
  const q = new URLSearchParams({ productionOrderId, pieceId })
  return http.get<BeEntryPallet[]>(`/floor/entry/workstations/${enc(workstationId)}/pallets?${q.toString()}`)
}

export interface EntryPalletPaintInput {
  workerId: string
  /** Bỏ trống = đủ số trên pallet. */
  qty?: number
  /** Bắt buộc khi qty nhỏ hơn số trên pallet ("Báo thiếu"). */
  shortReason?: string
}

/** "Sơn xong" / "Báo thiếu" 1 pallet thay công nhân Sơn (mảnh có đan chỉ báo Sơn qua pallet). */
export function postEntryPalletPaint(workstationId: string, palletId: string, data: EntryPalletPaintInput, idempotencyKey: string) {
  return http.post<{ short: boolean } & BeEntryReportResult>(
    `/floor/entry/workstations/${enc(workstationId)}/pallets/${enc(palletId)}/paint`, data, key(idempotencyKey),
  )
}
