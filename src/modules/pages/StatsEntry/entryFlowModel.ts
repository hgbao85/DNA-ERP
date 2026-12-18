/**
 * Logic thuần của luồng "Nhập sản lượng" sau đợt tinh gọn giao diện (09/12/2026): thứ tự lệnh / sản phẩm, chọn mặc định,
 * câu "chưa nhận sắt" theo trạng thái BE, cắt "Lần nhập gần đây", tóm tắt các bước đã chọn, chữ nút lưu, câu danh sách công
 * nhân trống.
 */

import type { BeScanMaterial, BeScanOrder, FloorStage } from '../../../services/floor-api'
import type { BeEntryReceiveState } from '../../../services/floor-entry-api'
import { orderReportable } from '../Floor/scan/scanModel'
import { ENTRY_STAGE_NAME, type EntrySelection } from './statsEntryModel'

// ─── Sản phẩm (SKU) ──────────────────────────────────────────────────────────

type OrderLike = Pick<BeScanOrder, 'productionOrderId' | 'floorStage' | 'cutContinued'>

/** Sản phẩm làm được ngay: đang chạy, hoặc đã huỷ nhưng quản lý cho cắt tiếp. */
export function isOrderWorkable(o: Pick<BeScanOrder, 'floorStage' | 'cutContinued'>): boolean {
  return o.floorStage === 'ACTIVE' || !!o.cutContinued
}

/** Chữ nhỏ cạnh sản phẩm chưa làm được: "Tạm dừng" / "Chưa cho làm"; làm được thì null. */
export function orderStateLabel(o: Pick<BeScanOrder, 'floorStage' | 'cutContinued'>): string | null {
  if (isOrderWorkable(o)) return null
  return o.floorStage === 'PAUSED' ? 'Tạm dừng' : 'Chưa cho làm'
}

/**
 * Câu lý do nút Lưu bị khoá khi sản phẩm không chạy (cùng luật `orderReportable` của màn quét); chạy được thì null.
 * Tạm dừng / chưa Bắt đầu / đã Kết thúc mỗi trạng thái 1 câu.
 */
export function entryBlockReason(o: Pick<BeScanOrder, 'floorStage' | 'cutContinued'>): string | null {
  if (orderReportable(o)) return null
  if (o.floorStage === 'PAUSED') return 'QLSX bấm Tiếp tục rồi mới nhập được'
  if (o.floorStage === 'FINISHED') return 'SKU đã Kết thúc'
  return 'QLSX chưa bấm Bắt đầu'
}

/** Khoá nút lưu kèm câu lý do khi sản phẩm không chạy; không có lý do thì giữ nguyên nút. */
export function withBlockReason<A extends { disabled: boolean; reason: string | null }>(action: A, blockReason: string | null): A {
  if (!blockReason) return action
  return { ...action, disabled: true, reason: blockReason }
}

/** Sản phẩm làm được lên trước, tạm dừng / chưa cho làm xuống cuối; trong mỗi nhóm giữ thứ tự cũ. */
export function sortOrders<T extends Pick<BeScanOrder, 'floorStage' | 'cutContinued'>>(orders: readonly T[]): T[] {
  return [...orders.filter(isOrderWorkable), ...orders.filter((o) => !isOrderWorkable(o))]
}

/** Sản phẩm chọn sẵn: đúng cái đang chọn nếu còn trong lệnh; không thì sản phẩm làm được đầu tiên; không có thì cái đầu. */
export function pickDefaultOrder<T extends OrderLike>(orders: readonly T[], selectedId: string | null): T | null {
  return orders.find((o) => o.productionOrderId === selectedId) ?? sortOrders(orders)[0] ?? null
}

// ─── Lệnh ────────────────────────────────────────────────────────────────────

/** Lệnh có ít nhất 1 sản phẩm làm được. Lệnh không có sản phẩm nào thì coi như chưa làm được. */
export function isPiWorkable(orders: readonly Pick<BeScanOrder, 'floorStage' | 'cutContinued'>[]): boolean {
  return orders.some(isOrderWorkable)
}

/** Lệnh không làm được: tất cả sản phẩm tạm dừng -> "Tạm dừng"; còn lại -> "Chưa cho làm". Làm được thì null. */
export function piBlockedLabel(orders: readonly Pick<BeScanOrder, 'floorStage' | 'cutContinued'>[]): string | null {
  if (isPiWorkable(orders)) return null
  return orders.length > 0 && orders.every((o) => o.floorStage === 'PAUSED') ? 'Tạm dừng' : 'Chưa cho làm'
}

/** Lệnh đã biết là chưa làm được (tra khi mở máy) xuống cuối, giữ thứ tự cũ trong từng nhóm. */
export function sortPis<T extends { productionInvoiceId: string }>(list: readonly T[], blocked: Readonly<Record<string, string>>): T[] {
  return [...list.filter((p) => !blocked[p.productionInvoiceId]), ...list.filter((p) => !!blocked[p.productionInvoiceId])]
}

/** Lệnh nên thử mở tiếp khi lệnh đầu không làm được: những lệnh chưa biết là bị chặn, chưa thử, theo thứ tự danh sách. */
export function nextPisToTry(list: readonly { productionInvoiceId: string }[], tried: readonly string[], max = 4): string[] {
  const seen = new Set(tried)
  return list.map((p) => p.productionInvoiceId).filter((id) => !seen.has(id)).slice(0, max)
}

// ─── Loại sắt chưa nhận ──────────────────────────────────────────────────────

/** Câu cũ, dùng khi BE chưa trả trạng thái nhận sắt (BE cũ) hoặc đã nhận mà vẫn bị chặn. */
export const STEEL_OLD_TEXT =
  'Loại sắt này chưa nhận. Người thống kê xác nhận nhận sắt ở mục Nhập sản lượng › Nhận sắt trước, rồi mới nhập số cắt.'

export interface SteelBlock {
  text: string
  /** Lô đầu tiên để nhận ngay; null = không có nút "Nhận ngay". */
  receiveIssueId: string | null
}

type MaterialReceive = Pick<BeScanMaterial, 'materialName'> & { receiveState?: BeEntryReceiveState; toReceiveIssueIds?: string[] }

/** Câu hiện khi loại sắt chưa nhận được, theo trạng thái BE trả. */
export function steelBlock(m: MaterialReceive): SteelBlock {
  const name = m.materialName
  if (m.receiveState === 'NOT_ISSUED') {
    return { text: `Kho chưa xuất sắt ${name} cho lệnh này - báo thủ kho xuất`, receiveIssueId: null }
  }
  if (m.receiveState === 'TO_RECEIVE') {
    const id = m.toReceiveIssueIds?.[0] ?? null
    return { text: `Kho đã xuất sắt ${name}, xưởng chưa nhận. Nhận sắt trước rồi mới nhập số cắt.`, receiveIssueId: id }
  }
  return { text: STEEL_OLD_TEXT, receiveIssueId: null }
}

/** Dòng ngắn cho từng loại sắt chưa nhận trong hộp "N loại sắt chưa nhận". */
export function steelWaitingLine(m: MaterialReceive): string {
  if (m.receiveState === 'NOT_ISSUED') return `${m.materialName}: kho chưa xuất`
  if (m.receiveState === 'TO_RECEIVE') return `${m.materialName}: chờ nhận`
  return m.materialName
}

// ─── Chữ nút lưu ─────────────────────────────────────────────────────────────

/** Nút lưu đang bấm được thì ghi "Lưu cho <tên>"; đang khoá / đang lưu thì giữ chữ cũ (kèm lý do của nó). */
export function withSaveName<A extends { label: string; disabled: boolean }>(action: A, workerName: string | null | undefined): A {
  const name = workerName?.trim()
  if (action.disabled || !name) return action
  return { ...action, label: `Lưu cho ${name}` }
}

// ─── Lần nhập gần đây ────────────────────────────────────────────────────────

export const RECENT_FIRST = 5
export const RECENT_MORE = 20

/** Lấy `count` dòng đầu (BE đã xếp mới nhất trước); `hidden` = số dòng còn lại để "Xem thêm". */
export function sliceRecent<T>(rows: readonly T[], count: number): { shown: T[]; hidden: number } {
  const shown = rows.slice(0, Math.max(0, count))
  return { shown, hidden: rows.length - shown.length }
}

/** Bấm "Xem thêm": mở thêm 20 dòng. */
export function nextRecentCount(count: number): number {
  return count + RECENT_MORE
}

// ─── Tóm tắt các bước đã chọn ────────────────────────────────────────────────

export type SummaryField = 'workshopId' | 'stage' | 'workstationId' | 'workerId'

export interface SummaryPart {
  field: SummaryField
  /** Chữ hiện trên dòng tóm tắt ("Xưởng Phú An", "Phôi", "laser", tên công nhân). */
  text: string
}

/**
 * Các phần đã chọn, theo thứ tự Xưởng / Tổ / Máy / Công nhân. Bước chưa chọn không có phần (bước đó đang mở).
 * `showStage` / `showMachine` / `showWorker` = tab hiện bước đó (tab Nhập tay và Nhận sắt chỉ có xưởng).
 */
export function summaryParts(i: {
  workshopName: string | null; stage: FloorStage | null; machineName: string | null; workerName: string | null
  showStage: boolean; showMachine: boolean; showWorker: boolean
}): SummaryPart[] {
  const out: SummaryPart[] = []
  if (i.workshopName) out.push({ field: 'workshopId', text: i.workshopName })
  if (i.showStage && i.stage) out.push({ field: 'stage', text: `Tổ ${ENTRY_STAGE_NAME[i.stage]}` })
  if (i.showMachine && i.machineName) out.push({ field: 'workstationId', text: i.machineName })
  if (i.showWorker && i.workerName) out.push({ field: 'workerId', text: i.workerName })
  return out
}

/** Bước mở: bước đầu tiên chưa chọn (các bước sau nó ẩn), hoặc bước người dùng bấm "Đổi". null = đã chọn đủ, gập hết. */
export function openStep(
  chosen: Readonly<Record<SummaryField, boolean>>, order: readonly SummaryField[], editing: SummaryField | null,
): SummaryField | null {
  if (editing && order.includes(editing)) return editing
  return order.find((f) => !chosen[f]) ?? null
}

/** Bước nào được hiện (đã chọn hoặc đang mở): các bước sau bước chưa chọn đầu tiên bị ẩn. */
export function visibleSteps(chosen: Readonly<Record<SummaryField, boolean>>, order: readonly SummaryField[]): SummaryField[] {
  const firstMissing = order.findIndex((f) => !chosen[f])
  return firstMissing < 0 ? [...order] : order.slice(0, firstMissing + 1)
}

/** Chọn mặc định của lựa chọn dùng chung: nếu giá trị đã lưu không còn trong danh sách xưởng thì bỏ. */
export function keepWorkshop(sel: EntrySelection, validIds: readonly string[]): EntrySelection {
  if (!sel.workshopId || validIds.includes(sel.workshopId)) return sel
  return { ...sel, workshopId: null, workstationId: null, workerId: null, productionInvoiceId: null, productionOrderId: null }
}

// ─── Công nhân trống ─────────────────────────────────────────────────────────

export const NO_WORKERS_TEXT = 'Tổ này ở xưởng này chưa có công nhân nào.'

/** Danh sách công nhân trống: có công nhân chưa gắn xưởng thì nói rõ; không có / route lỗi thì câu cũ. */
export function noWorkersText(stage: FloorStage | null, unassigned: number | null | undefined): string {
  if (!stage || !unassigned || unassigned <= 0) return NO_WORKERS_TEXT
  return `Có ${unassigned} công nhân tổ ${ENTRY_STAGE_NAME[stage]} chưa gắn xưởng — báo QLSX gắn xưởng ở Sản lượng xưởng › Công nhân`
}

// ─── Việc của máy ────────────────────────────────────────────────────────────

/**
 * Dòng "Việc của máy" đang mở chi tiết: dòng của lệnh đang chọn. Có loại sắt vừa bấm thì đúng dòng đó; không thì dòng chưa cắt
 * xong đầu tiên của lệnh (hoặc dòng đầu nếu đều xong). Không có lệnh đang chọn: không dòng nào mở.
 */
export function selectedWorkRowId(
  rows: readonly { id: string; productionInvoiceId: string; materialId: string; barsDoneEst: number; barCount: number }[],
  piId: string | null, materialId: string | null,
): string | null {
  if (!piId) return null
  const of = rows.filter((r) => r.productionInvoiceId === piId)
  const exact = materialId ? of.find((r) => r.materialId === materialId) : undefined
  if (exact) return exact.id
  const open = of.find((r) => !(r.barCount > 0 && (r.barsDoneEst ?? 0) >= r.barCount))
  return (open ?? of[0])?.id ?? null
}

/** Mọi lệnh làm được ở máy này đã có dòng việc chưa xong (không cần ô chọn lệnh riêng nữa). */
export function pisCoveredByRows(
  pis: readonly { productionInvoiceId: string }[], openRowPiIds: ReadonlySet<string>,
): boolean {
  return pis.length > 0 && pis.every((p) => openRowPiIds.has(p.productionInvoiceId))
}

// ─── Lệnh đang tạm dừng (cùng nguồn băng "N lệnh đang tạm dừng") ─────────────

export const PAUSED_LABEL = 'Tạm dừng'

/**
 * Lệnh tạm dừng theo đúng luật của băng FloorStoppedBanner: dòng SKU của lệnh còn hiệu lực (RELEASED / IN_PROGRESS), có SKU
 * PAUSED và không còn SKU nào ACTIVE. Trả mã lệnh (productionInvoiceId) và mã lệnh hiển thị (piCode) để khớp theo cả hai.
 */
export function pausedPiSet(
  rows: readonly { productionInvoiceId: string; piCode: string; floorStage: string; status: string }[],
): { ids: Set<string>; codes: Set<string> } {
  const live = rows.filter((o) => o.status === 'RELEASED' || o.status === 'IN_PROGRESS')
  const active = new Set(live.filter((o) => o.floorStage === 'ACTIVE').map((o) => o.productionInvoiceId))
  const ids = new Set<string>()
  const codes = new Set<string>()
  for (const o of live) {
    if (o.floorStage !== 'PAUSED' || active.has(o.productionInvoiceId)) continue
    ids.add(String(o.productionInvoiceId))
    if (o.piCode) codes.add(o.piCode)
  }
  return { ids, codes }
}

export type PausedSet = { ids: ReadonlySet<string>; codes: ReadonlySet<string> }

export const NO_PAUSED: PausedSet = { ids: new Set<string>(), codes: new Set<string>() }

export function isPiPaused(p: { ids: ReadonlySet<string>; codes: ReadonlySet<string> }, id: string, code?: string | null): boolean {
  return p.ids.has(String(id)) || (!!code && p.codes.has(code))
}

/** Dòng / lệnh tạm dừng xuống cuối, giữ thứ tự trong từng nhóm. */
export function pausedLast<T extends { productionInvoiceId: string; piCode?: string; code?: string }>(
  list: readonly T[], p: { ids: ReadonlySet<string>; codes: ReadonlySet<string> },
): T[] {
  const is = (x: T) => isPiPaused(p, x.productionInvoiceId, x.piCode ?? x.code)
  return [...list.filter((x) => !is(x)), ...list.filter(is)]
}

/** Khổ hẹp (điện thoại): đã chọn lệnh thì "Việc của máy" chỉ hiện dòng đang chọn + nút mở cả danh sách. */
export const NARROW_PX = 640
export function workRowsToShow<T extends { id: string }>(
  rows: readonly T[], pickedId: string | null, narrow: boolean, expanded: boolean,
): { rows: T[]; collapsed: boolean } {
  if (narrow && pickedId && !expanded) return { rows: rows.filter((r) => r.id === pickedId), collapsed: true }
  return { rows: [...rows], collapsed: false }
}
