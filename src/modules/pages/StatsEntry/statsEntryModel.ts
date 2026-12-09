/**
 * Phần logic thuần của màn "Nhập sản lượng" (Gói 2, 08/12/2026): thống kê / Admin nhập thay công nhân.
 * Chọn xưởng nào được, tổ theo statsStages, tìm công nhân không dấu, giữ lựa chọn sau khi lưu (AC35),
 * dựng nội dung bảng xác nhận và tóm tắt "Lần nhập gần đây".
 */

import type { User } from '../../../context/AuthContext'
import type { FloorStage } from '../../../services/floor-api'
import type {
  BeEntryRecent, BeEntryTag, BeEntryWorker, BeEntryWorkshop, BeEntryWorkstation,
} from '../../../services/floor-entry-api'
import { resolveDefaultModule } from '../../../utils/resolveDefaultModule'

/** Thứ tự tổ trên màn. */
export const ENTRY_STAGES: FloorStage[] = ['PHOI', 'HAN', 'SON']
export const ENTRY_STAGE_NAME: Record<FloorStage, string> = { PHOI: 'Phôi', HAN: 'Hàn', SON: 'Sơn' }

type StatsUserLike = { role?: string | null; statsStages?: readonly string[] | null } | null | undefined

/** Admin luôn có mục "Nhập sản lượng" (BE cho Admin nhập mọi tổ); tài khoản khác cần `statsStages` khác rỗng. */
export function canUseStatsEntry(user: StatsUserLike): boolean {
  return userStageChoices(user).length > 0
}

/** Tổ nhập được của tài khoản: Admin cả Phôi / Hàn / Sơn; tài khoản khác chỉ các tổ trong `statsStages`. */
export function userStageChoices(user: StatsUserLike): FloorStage[] {
  if (user?.role === 'ADMIN') return [...ENTRY_STAGES]
  return stageChoices(user?.statsStages)
}

/** Tổ chọn được: chỉ Phôi / Hàn / Sơn, đúng thứ tự, bỏ trùng và giá trị lạ. */
export function stageChoices(stages: readonly string[] | null | undefined): FloorStage[] {
  const have = new Set(stages ?? [])
  return ENTRY_STAGES.filter((s) => have.has(s))
}

// ─── Xưởng ───────────────────────────────────────────────────────────────────

export interface WorkshopChoice {
  id: string
  name: string
  /** Xưởng đã bật thống kê nhập thay: chỉ xưởng này chọn được. */
  enabled: boolean
  /** Chữ nhỏ hiện cạnh xưởng mờ. */
  note: string | null
}

export const WORKSHOP_OFF_NOTE = 'chưa bật'

/** Mọi xưởng BE trả; xưởng tắt vẫn hiện (mờ, không chọn được) kèm "chưa bật" để người dùng biết vì sao. */
export function workshopChoices(workshops: readonly BeEntryWorkshop[] | null | undefined): WorkshopChoice[] {
  return (workshops ?? []).map((w) => ({
    id: w.id,
    name: w.name,
    enabled: w.statsEntryEnabled,
    note: w.statsEntryEnabled ? null : WORKSHOP_OFF_NOTE,
  }))
}

/** Xưởng chọn sẵn: chỉ có đúng 1 xưởng đã bật thì chọn luôn. */
export function defaultWorkshopId(choices: readonly WorkshopChoice[]): string | null {
  const on = choices.filter((c) => c.enabled)
  return on.length === 1 ? on[0].id : null
}

/** Không có xưởng nào chọn được (chưa bật xưởng nào) - màn hiện câu hướng dẫn thay vì các bước chọn. */
export function noWorkshopText(choices: readonly WorkshopChoice[]): string | null {
  if (choices.length === 0) return 'Tài khoản này chưa được gắn xưởng nào để nhập. Báo quản trị viên.'
  if (choices.some((c) => c.enabled)) return null
  return 'Chưa xưởng nào bật nhập sản lượng thay công nhân. Báo quản trị viên bật cho xưởng cần nhập.'
}

// ─── Máy / điểm ──────────────────────────────────────────────────────────────

const STEP_NAME: Record<string, string> = {
  UON: 'Uốn', DAP: 'Dập', DUC_LO: 'Đục lỗ', TAN: 'Tán', TOP_DAU: 'Tóp đầu', XE: 'Xẻ', NHAN: 'Nhấn', CAT: 'Cắt',
}

/** Chữ phụ dưới tên máy: "Máy cắt" / "Công đoạn Uốn" / "Mảnh". */
export function machineKindText(w: Pick<BeEntryWorkstation, 'kind' | 'processStep'>): string {
  if (w.kind === 'CUT') return 'Máy cắt'
  if (w.kind === 'STEP') return w.processStep ? `Công đoạn ${STEP_NAME[w.processStep] ?? w.processStep}` : 'Công đoạn phụ'
  return 'Mảnh'
}

// ─── Công nhân: tìm tên không dấu ────────────────────────────────────────────

/** Bỏ dấu tiếng Việt, đ -> d, chữ thường, gọn khoảng trắng. */
export function foldText(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * Lọc công nhân theo ô tìm: gõ không dấu hay có dấu đều ra; mọi từ gõ phải có trong họ tên hoặc tên đăng nhập
 * (gõ "van an" ra "Nguyễn Văn An"). Ô trống = giữ nguyên thứ tự BE (đã xếp theo tên).
 */
export function filterWorkers<T extends Pick<BeEntryWorker, 'fullName' | 'username'>>(workers: readonly T[], query: string): T[] {
  const words = foldText(query).split(' ').filter(Boolean)
  if (words.length === 0) return [...workers]
  return workers.filter((w) => {
    const hay = `${foldText(w.fullName ?? '')} ${foldText(w.username ?? '')}`
    return words.every((x) => hay.includes(x))
  })
}

// ─── Lựa chọn trên màn ───────────────────────────────────────────────────────

export interface EntrySelection {
  workshopId: string | null
  stage: FloorStage | null
  workstationId: string | null
  workerId: string | null
  productionInvoiceId: string | null
  productionOrderId: string | null
}

export const EMPTY_SELECTION: EntrySelection = {
  workshopId: null, stage: null, workstationId: null, workerId: null, productionInvoiceId: null, productionOrderId: null,
}

export type SelectionField = keyof EntrySelection

/**
 * Đổi 1 lựa chọn: các bước PHÍA DƯỚI không còn đúng thì xoá (đổi xưởng -> bỏ máy, công nhân, lệnh, SKU; đổi tổ như vậy;
 * đổi máy -> bỏ lệnh, SKU nhưng GIỮ công nhân; đổi lệnh -> bỏ SKU; đổi công nhân -> giữ hết). Chọn lại đúng giá trị cũ: không đổi gì.
 */
export function changeSelection(sel: EntrySelection, field: SelectionField, value: string | null): EntrySelection {
  if (sel[field] === value) return sel
  const next: EntrySelection = { ...sel, [field]: value } as EntrySelection
  switch (field) {
    case 'workshopId':
    case 'stage':
      return { ...next, workstationId: null, workerId: null, productionInvoiceId: null, productionOrderId: null }
    case 'workstationId':
      return { ...next, productionInvoiceId: null, productionOrderId: null }
    case 'productionInvoiceId':
      return { ...next, productionOrderId: null }
    default:
      return next
  }
}

/**
 * AC35: lưu xong giữ nguyên xưởng, tổ, máy, công nhân, lệnh, SKU để nhập tiếp; chỉ ô số được xoá (ô số nằm trong form,
 * không thuộc lựa chọn này). Trả bản chép mới để nơi gọi so sánh / test.
 */
export function keepAfterSave(sel: EntrySelection): EntrySelection {
  return { ...sel }
}

// ─── Bảng xác nhận ───────────────────────────────────────────────────────────

export interface ConfirmInput {
  workerName: string | null | undefined
  workstationName: string | null | undefined
  lsxCode: string | null | undefined
  skuCode: string | null | undefined
}

export interface EntryConfirmation {
  /** Dòng nhỏ dưới tiêu đề bảng xác nhận: người, máy, lệnh, sản phẩm. */
  context: string
  /** Từng dòng "nhãn - giá trị" (dùng để kiểm / hiển thị riêng). */
  lines: { label: string; value: string }[]
}

const DASH = '—'
const orDash = (s: string | null | undefined) => (s && s.trim() ? s.trim() : DASH)

/** Nội dung bảng xác nhận trước khi lưu: tên công nhân, máy, lệnh, sản phẩm (số đoạn / mảnh do form đã dựng ở các dòng của bảng). */
export function buildConfirmation(i: ConfirmInput): EntryConfirmation {
  const lines = [
    { label: 'Công nhân', value: orDash(i.workerName) },
    { label: 'Máy', value: orDash(i.workstationName) },
    { label: 'Lệnh', value: orDash(i.lsxCode) },
    { label: 'Sản phẩm', value: orDash(i.skuCode) },
  ]
  return { lines, context: `Công nhân ${lines[0].value} · Máy ${lines[1].value} · ${lines[2].value} · ${lines[3].value}` }
}

// ─── Lần nhập gần đây ────────────────────────────────────────────────────────

export interface RecentView {
  key: string
  /** "08/12 09:05" (giờ máy đang dùng). */
  time: string
  /** Người làm. */
  worker: string
  /** Máy · lệnh · sản phẩm. */
  where: string
  /** Việc đã nhập: "Cắt: 450 mm × 20". */
  what: string
  qty: number
  /** "nhập bởi X" - luôn có, để thấy ai nhập thay. */
  enteredBy: string
}

const p2 = (n: number) => String(n).padStart(2, '0')

export function recentTime(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return DASH
  return `${p2(d.getDate())}/${p2(d.getMonth() + 1)} ${p2(d.getHours())}:${p2(d.getMinutes())}`
}

/** Tóm tắt danh sách "Lần nhập gần đây" (BE đã xếp mới nhất trước) thành dòng hiện được ngay. */
export function summarizeRecent(rows: readonly BeEntryRecent[] | null | undefined): RecentView[] {
  return (rows ?? []).map((r) => ({
    key: r.floorReportId,
    time: recentTime(r.createdAt),
    worker: r.workerName?.trim() || 'Chưa rõ người làm',
    where: [r.workstationName, r.lsxCode, r.skuCode].filter((x): x is string => !!x).join(' · ') || DASH,
    what: r.summary?.trim() || `${r.qty}`,
    qty: r.qty,
    enteredBy: `nhập bởi ${r.enteredByName}`,
  }))
}

/** Chữ lưu xong: "Đã lưu 20 đoạn cho Nguyễn Văn An · 09:05". */
export function savedText(summary: string, workerName: string | null | undefined, time: string): string {
  return `Đã lưu ${summary} cho ${orDash(workerName)} · ${time}`
}

// ─── Quét tem QR bằng camera điện thoại ──────────────────────────────────────

export type EntryTabId = 'machine' | 'manual' | 'steel'

/** Mã mục "Nhập sản lượng" trong tham số `p` của phân hệ. */
export const STATS_ENTRY_PAGE = 'nhap-san-luong'

/**
 * Trang `/floor` nhận link tem (`?ws=`): tài khoản KHÔNG phải công nhân mà dùng được "Nhập sản lượng" thì chuyển sang đúng
 * phân hệ chứa mục đó (Sản xuất cho tài khoản có tổ, Kho đầu vào cho thủ kho) kèm mã tem. Không dùng được thì trả null
 * (giữ câu "Màn quét đã bỏ").
 */
export function statsEntryUrlForTag(user: User | null | undefined, ws: string | null | undefined): string | null {
  if (!ws || !user || user.isFloorWorker || !canUseStatsEntry(user)) return null
  const m = resolveDefaultModule(user)
  if (m !== 'production' && m !== 'inbound_warehouse' && m !== 'admin') return null
  return `/?m=${m}&p=${STATS_ENTRY_PAGE}&ws=${encodeURIComponent(ws)}`
}

/** Đường dẫn hiện tại bỏ 1 tham số (bỏ `ws` sau khi dùng để tải lại trang không áp lại tem). */
export function urlWithoutParam(pathname: string, search: string, key: string): string {
  const params = new URLSearchParams(search)
  params.delete(key)
  const qs = params.toString()
  return qs ? `${pathname}?${qs}` : pathname
}

export type TagTarget =
  | { tab: 'machine'; selection: EntrySelection; notice: string }
  | { tab: 'steel'; workshopId: string; notice: string }
  | { tab: null; error: string }

export const TAG_NOT_ALLOWED_TEXT = 'Tài khoản này không nhập được ở tem vừa quét. Báo quản trị viên.'

/** Đổi kết quả tra tem thành việc cần làm trên màn: tem sắt -> tab Nhận sắt + xưởng; tem máy / điểm -> tab theo máy + xưởng, tổ, máy. */
export function tagTarget(tag: BeEntryTag, tabs: readonly EntryTabId[]): TagTarget {
  const notice = `Đã chọn theo tem: ${tag.name}`
  if (tag.kind === 'STEEL_RECEIVE') {
    return tabs.includes('steel') ? { tab: 'steel', workshopId: tag.workshopId, notice } : { tab: null, error: TAG_NOT_ALLOWED_TEXT }
  }
  if (!tabs.includes('machine')) return { tab: null, error: TAG_NOT_ALLOWED_TEXT }
  return {
    tab: 'machine',
    selection: { ...EMPTY_SELECTION, workshopId: tag.workshopId, stage: tag.stage, workstationId: tag.workstationId },
    notice,
  }
}
