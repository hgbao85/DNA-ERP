import MaterialChoiceTags from '../../../components/MaterialChoiceTags'
import { useEffect, useRef, useState } from 'react'
import { focusAttr } from '../../../utils/notificationLink'
import { CutReimportBadge, CutReimportNotice } from './CutReimportNotice'
import { orderCutByImport, REIMPORT_SHOWN } from './cutSourceRules'
import { useCutSources } from './useCutSources'
import { useFetch } from '../../../hooks/useFetch'
import * as api from '../../../services/api'
import { useAuth } from '../../../context/AuthContext'
import { errMsg } from '../../../utils/errors'
import { StatusBadge } from '../Sales/StatusBadge'
import type { SalesOrderStatus } from '../../../types/sales'
import { format } from 'date-fns'
import { AlertTriangle, CheckCircle2, X, CalendarClock, Pencil, Play, ChevronRight, ChevronLeft, ChevronDown, ChevronUp, Search, Clock, XCircle, ThumbsUp, ThumbsDown, Warehouse, Loader2, User, Factory, History, Download, Upload, Eye, Undo2 } from 'lucide-react'
import SearchableSelect from '../../../components/SearchableSelect'
import { isThanhPhamScope } from '../Manufacturing/MfgWarehousesPage'
import { useIsMobile } from '../../../hooks/useMediaQuery'
import Link from 'next/link'
import CuttingPlanNote from './CuttingPlanNote'
import ApprovalBlocks from './lenhDuyet/ApprovalBlocks'
import LoadingState from '../../../components/LoadingState'
import LoadErrorState from '../../../components/LoadErrorState'
import { useRealtimeRefetch, useRealtimeStatus } from '../../../realtime/hooks'
import { overdueDays } from '../../../utils/overdue'
import ContainerLoadHint from '../../../components/ContainerLoadHint'
// Phần A – Đợt 2: số LSX + chọn xưởng cơ khí
import { lenhDisplayCode, lineCode, matchesLenhSearch } from '../../../utils/lenhCode'
import { useLsxPrefixes } from '../../../hooks/useLsxPrefixes'
import LsxCodeInput from '../../../components/LsxCodeInput'
import { suggestLsxPrefix } from '../../../utils/lsxSuggest'
import ChangeWorkshopDialog from '../../../components/ChangeWorkshopDialog'
import { canChangeWorkshop, itemApprovalStatuses, workshopChangeAction, WORKSHOP_LOCKED_TEXT } from '../../../components/changeWorkshopRules'
import LenhCodeText from '../../../components/LenhCodeText'
import { getWorkshops } from '../../../services/workshops-api'
import OutsourceCloseButton from './OutsourceCloseButton'
import type { Workshop, WorkshopRef } from '../../../types/workshop'
import { fmtMm, fmtPercent } from '../../../utils/numberFormat'
import { getCuttingDefaults } from '../../../services/cutting-batch-api'
import { DEFAULT_MERGE_WINDOW_DAYS, maxGapDays, steelNeedDate, steelNeedSpan, steelNeedSpanMessage } from '../../../utils/steelNeedWindow'
// Phần A – Đợt 3 (YC10): mốc + năng lực 1,3 cont/ngày
import { FINISHED_MATERIAL_OFFSET_LABEL, MATERIAL_MILESTONES, finishedMaterialDate, fmtDayVN, frameDaysOf, materialArrivalFrom, offsetLabels, suggestTimeline, toDayKey, toInputDate, type TimelineCapacityMode, type TimelineDates, type TimelineField, type TimelineParams } from '../../../utils/phuAnTimeline'
import { checkCapacity, type CapacityCheckItemInput, type CapacityWarning } from '../../../services/production-capacity-api'
import { useCapacityParams } from '../../../hooks/usePlanningParams'
// Phần A – Đợt 9 (YC2): sửa kế hoạch ở mọi giai đoạn + Excel + Sếp duyệt lại
import DeadlinePlanImportModal from './DeadlinePlanImportModal'
import PlanFileImportModal from './PlanFileImportModal'
import DeadlineHistoryModal from './DeadlineHistoryModal'
import OrderCancelControls from './OrderCancelControls' // Huỷ lệnh theo SKU 23/11
import { cancelDeadlineChangeRequest, downloadDeadlinePlan } from '../../../services/deadline-changes-api'
import { DEADLINE_FORM_FIELDS, FORM_FIELD_KEY, TONE_STYLE, applyFormAutoShift, autoShiftLabel, fmtChange, fmtDateTime, isRunningPi, itemDeadlineState, planFileName, projectedOrderErrors, summarizeSave, type DeadlineFormField, type SaveSummary } from './deadlineChange'
import { FLOOR_STARTED_TEXT, isFloorStarted } from './deadlineRules'
import type { DeadlineValues } from '../../../services/deadline-changes-api'
import { UnderlineTabs, AllClear, BossPageHeader } from '../Boss/bossUi'
import { ACCENT_SOLID, buttonStyle } from '../../../components/ui/Button'
import DialogOverlay from '../../../components/DialogOverlay'

// Nhãn các cột mốc thời gian SKU - trên điện thoại hiện kèm từng ô ngày (không còn hàng tiêu đề bảng). Sếp duyệt 2026-10-27:
// "Mua hàng" đổi thành "Mua VT khung & đan", thêm "Mua VT còn lại" GIỮA Đan và Đóng gói (vật tư đứng trước công đoạn dùng nó,
// không theo thứ tự ngày; từ 04/12/2026 hạn VT còn lại = Bắt đầu đóng gói − 1, đứng sau ngày Đan).
const DATE_COL_LABELS = [MATERIAL_MILESTONES.materialDeadline.short, 'Khung CK', 'Nhập đan', MATERIAL_MILESTONES.finishedMaterialDeadline.short, 'Đóng gói', 'Hạn giao']
const DATE_COL_HINTS: (string | undefined)[] = [MATERIAL_MILESTONES.materialDeadline.hint, undefined, undefined, MATERIAL_MILESTONES.finishedMaterialDeadline.hint, undefined, undefined]
const HEADER_DATE_COLS = DATE_COL_LABELS.slice(0, 5).map((label, i) => ({ label, hint: DATE_COL_HINTS[i] }))

// Bảng SKU của lệnh (desktop): hàng tiêu đề và TỪNG dòng là các lưới RIÊNG nên cột SKU phải có bề rộng tối thiểu CỐ ĐỊNH.
// Trước đây là `1fr` (= minmax(auto, 1fr), tự nở theo nội dung): khi khung hẹp hơn tổng các cột ngày, cột SKU của dòng nở
// theo tên SKU còn của tiêu đề thì không -> lệch 1 cột, "Hạn giao" nằm trên ngày Đóng gói và hạn giao thật bị cắt
// (kiểm thử E2E 10/11, khung ~1000px - Sếp đọc sai hạn khi duyệt). Hẹp hơn tổng tối thiểu thì cả khối cuộn ngang.
const SKU_TABLE_PAD_X = 36 // padding '… 18px' hai bên của hàng tiêu đề và dòng
// Màn duyệt Boss/QLSX: PO | SKU | 5 mốc | Hạn giao
// Cột ngày minmax(cố định, cố định): co nhẹ khi khung hẹp thay vì bắt cả khối cuộn ngang vì thiếu vài px (review UI 12/11: khung
// 840px mà bảng tối thiểu 851px -> thanh cuộn thừa). Hai đầu đều là độ dài cố định nên mọi grid (tiêu đề + từng dòng) chia
// cột y hệt nhau - không lệch cột như bản `1fr` cũ ở trên.
const APPROVAL_COLS = '100px minmax(150px, 1fr) repeat(5, minmax(86px, 95px)) minmax(92px, 100px)'
const APPROVAL_MIN_W = 100 + 150 + 86 * 5 + 92 + SKU_TABLE_PAD_X
// Màn KHSX (nhóm theo PO): SKU | 5 mốc | Hạn giao
const PLAN_COLS = 'minmax(170px, 1fr) repeat(5, minmax(90px, 105px)) minmax(96px, 110px)'
const PLAN_MIN_W = 170 + 90 * 5 + 96 + SKU_TABLE_PAD_X

// Mua VT còn lại (M3): đã lưu thì lấy, chưa thì đề xuất Bắt đầu đóng gói (M4) − 1 (M4 = đã lưu hoặc đề xuất).
const finishedFor = (item: { finishedMaterialDeadline?: string | null } | null | undefined, packagingStart: Date) =>
  item?.finishedMaterialDeadline ? new Date(item.finishedMaterialDeadline) : (finishedMaterialDate(packagingStart) ?? packagingStart)

// Phần A – Đợt 3 (YC10): mốc "đề xuất" theo năng lực (utils/phuAnTimeline = bản FE của BE timeline-suggest.util). Số ngày X mỗi công
// đoạn Phôi/Hàn/Sơn theo số cont (SKU: số lượng ÷ load cont) và xưởng của dòng - chưa chọn xưởng thì "xưởng dự kiến" Phú An
// (CONT_PER_DAY). Hạn giao là hạn CỦA CHÍNH SKU - lệnh gộp có nhiều hạn giao, pi.deadline chỉ là hạn SỚM NHẤT (đã gặp PI-2026-016).
const DEFAULT_WORKSHOP_NAME = 'Xưởng Phú An (dự kiến)'

type TimelineCtx = { workshops: Workshop[]; params: TimelineParams }
type TimelineItemLike = {
  quantity?: number | null
  deliveryDeadline?: string | null
  workshop?: WorkshopRef | null
  containerLoad?: { loadCont?: number | null } | null
  stages?: { stageType: string; deadline?: string | null }[]
}

/** Chế độ năng lực của xưởng dòng đang dùng (hoặc `workshopId` chỉ định); chưa có xưởng / chưa tra được -> Phú An CONT_PER_DAY. */
const modeOfWorkshop = (ws: WorkshopRef | null | undefined, workshops: Workshop[]): TimelineCapacityMode =>
  (ws && workshops.find((w) => w.id === ws.id)?.capacityMode) || 'CONT_PER_DAY'

const savedStageDay = (item: TimelineItemLike | null | undefined, type: string) =>
  toDayKey(Array.isArray(item?.stages) ? item.stages.find((s) => s.stageType === type)?.deadline : null)

/** Phần A – Đợt 9 phần 2: mốc ĐÃ LƯU của dòng theo ô form (null = chưa lưu - ô trên form chỉ là đề xuất). */
const savedFormValues = (item: any): Record<DeadlineFormField, string | null> => ({
  materialDeadline: toDayKey(item?.materialDeadline) ?? null,
  finishedMaterialDeadline: toDayKey(item?.finishedMaterialDeadline) ?? null,
  PHOI_START: savedStageDay(item, 'PHOI_START') ?? null,
  PHOI: savedStageDay(item, 'FRAME_PHOI') ?? null,
  HAN: savedStageDay(item, 'FRAME_HAN') ?? null,
  SON: savedStageDay(item, 'FRAME_SON') ?? null,
  FRAME: savedStageDay(item, 'FRAME') ?? null,
  WEAVING: savedStageDay(item, 'WEAVING') ?? null,
  OUTSOURCE_FRAME: savedStageDay(item, 'OUTSOURCE_FRAME') ?? null,
  ASSEMBLY_START: savedStageDay(item, 'ASSEMBLY_START') ?? null,
  ASSEMBLY_DONE: savedStageDay(item, 'ASSEMBLY_DONE') ?? null,
  TRANSFER_CHECK: savedStageDay(item, 'TRANSFER_CHECK') ?? null,
  PACKAGING_START: savedStageDay(item, 'PACKAGING_START') ?? null,
  PACKAGING: savedStageDay(item, 'PACKAGING') ?? null,
})

/** Mốc đề xuất của 1 dòng từ dữ liệu đã lưu (danh sách / thẻ SKU / hộp duyệt). null khi chưa tính được. */
const suggestFor = (item: TimelineItemLike | null | undefined, piDeadline: Date | string, ctx: TimelineCtx) =>
  suggestTimeline({
    quantity: item?.quantity ?? 0,
    loadCont: item?.containerLoad?.loadCont,
    capacityMode: modeOfWorkshop(item?.workshop, ctx.workshops),
    saved: {
      PHOI_START: savedStageDay(item, 'PHOI_START'),
      FRAME_PHOI: savedStageDay(item, 'FRAME_PHOI'),
      FRAME: savedStageDay(item, 'FRAME'),
      PACKAGING_START: savedStageDay(item, 'PACKAGING_START'),
      PACKAGING: savedStageDay(item, 'PACKAGING'),
    },
    delivery: toDayKey(item?.deliveryDeadline ?? piDeadline),
  }, ctx.params)

const proposeFor = (item: TimelineItemLike | null | undefined, piDeadline: Date | string, ctx: TimelineCtx) => {
  const s = suggestFor(item, piDeadline, ctx)
  return (field: TimelineField) => (s ? new Date(`${s.dates[field]}T00:00:00`) : new Date(piDeadline))
}

/** Ngày mốc đã lưu của dòng, chưa có thì ngày đề xuất `fb(field)`. */
const stageDateOr = (item: TimelineItemLike, type: 'PHOI_START' | 'PACKAGING_START', fb: (field: TimelineField) => Date): Date => {
  const d = savedStageDay(item, type)
  return d ? new Date(`${d}T00:00:00`) : fb(type)
}

/** Ô ngày của form "Sửa thời hạn" (PHOI/HAN/SON = mốc FRAME_PHOI/FRAME_HAN/FRAME_SON). */
type EditVals = {
  materialDeadline: string; finishedMaterialDeadline: string; deliveryDeadline: string
  PHOI_START: string; PHOI: string; HAN: string; SON: string; FRAME: string
  WEAVING: string; TRANSFER_CHECK: string; PACKAGING_START: string; PACKAGING: string
  /** Hàng gỗ/sofa (11/12/2026): 2 mốc lắp ráp - không có công thức gợi ý, nhập tay. */
  ASSEMBLY_START: string; ASSEMBLY_DONE: string
  /** Phú Tài (14/12/2026): ngày xưởng gia công ngoài giao đủ khung - nhập tay, chỉ lệnh làm ở Phú Tài. */
  OUTSOURCE_FRAME: string
}
type EditField = keyof EditVals
type EditEst = Record<EditField, boolean>
const EMPTY_EDIT_VALS: EditVals = {
  materialDeadline: '', finishedMaterialDeadline: '', deliveryDeadline: '',
  PHOI_START: '', PHOI: '', HAN: '', SON: '', FRAME: '', WEAVING: '', TRANSFER_CHECK: '', PACKAGING_START: '', PACKAGING: '',
  ASSEMBLY_START: '', ASSEMBLY_DONE: '', OUTSOURCE_FRAME: '',
}
/** Phần A – Đợt 9: ô của form -> loại mốc công đoạn khi so với giá trị đã lưu (dòng Sếp đã duyệt chỉ gửi ô đã đổi). */
const APPROVED_STAGE_FIELDS: [EditField, 'FRAME' | 'WEAVING' | 'TRANSFER_CHECK' | 'PACKAGING' | 'FRAME_PHOI' | 'FRAME_HAN' | 'FRAME_SON' | 'PHOI_START' | 'PACKAGING_START' | 'ASSEMBLY_START' | 'ASSEMBLY_DONE' | 'OUTSOURCE_FRAME'][] = [
  ['PHOI_START', 'PHOI_START'], ['PHOI', 'FRAME_PHOI'], ['HAN', 'FRAME_HAN'], ['OUTSOURCE_FRAME', 'OUTSOURCE_FRAME'], ['SON', 'FRAME_SON'], ['FRAME', 'FRAME'],
  ['WEAVING', 'WEAVING'], ['ASSEMBLY_START', 'ASSEMBLY_START'], ['ASSEMBLY_DONE', 'ASSEMBLY_DONE'], ['TRANSFER_CHECK', 'TRANSFER_CHECK'], ['PACKAGING_START', 'PACKAGING_START'], ['PACKAGING', 'PACKAGING'],
]
/** Ô của form -> khoá ngày của suggestTimeline. */
const FORM_TO_DATE: Partial<Record<EditField, keyof TimelineDates>> = {
  materialDeadline: 'materialDeadline', finishedMaterialDeadline: 'finishedMaterialDeadline',
  PHOI_START: 'PHOI_START', PHOI: 'FRAME_PHOI', HAN: 'FRAME_HAN', SON: 'FRAME_SON', FRAME: 'FRAME',
  WEAVING: 'WEAVING', TRANSFER_CHECK: 'TRANSFER_CHECK', PACKAGING_START: 'PACKAGING_START', PACKAGING: 'PACKAGING',
}
/** Ô KHSX đổi thì mốc đề xuất của các ô còn lại phải tính lại (hạn giao cũng tính). */
const RECALC_TRIGGERS: EditField[] = ['PHOI_START', 'PHOI', 'FRAME', 'PACKAGING_START', 'PACKAGING', 'deliveryDeadline']
/** Ô chốt đưa vào suggestTimeline (khoá của form -> khoá `saved`). */
const SAVED_KEYS: [EditField, 'PHOI_START' | 'FRAME_PHOI' | 'FRAME' | 'PACKAGING_START' | 'PACKAGING'][] = [
  ['PHOI_START', 'PHOI_START'], ['PHOI', 'FRAME_PHOI'], ['FRAME', 'FRAME'], ['PACKAGING_START', 'PACKAGING_START'], ['PACKAGING', 'PACKAGING'],
]

/**
 * Tính lại mốc cho 1 dòng. `isEst(ô)` = ô còn là đề xuất (chưa lưu, chưa sửa) -> KHÔNG đưa vào `saved`;
 * `exclude` bỏ thêm 1 ô khỏi `saved` (để tính "đề xuất" cho chính ô đã chốt đó).
 */
function recalcDates(
  item: TimelineItemLike, vals: EditVals, isEst: (f: EditField) => boolean, ctx: TimelineCtx, exclude?: EditField,
) {
  const saved: Record<string, string | null> = {}
  for (const [formKey, savedKey] of SAVED_KEYS) saved[savedKey] = !isEst(formKey) && formKey !== exclude && vals[formKey] ? vals[formKey] : null
  return suggestTimeline({
    quantity: item.quantity ?? 0,
    loadCont: item.containerLoad?.loadCont,
    capacityMode: modeOfWorkshop(item.workshop, ctx.workshops),
    saved,
    delivery: vals.deliveryDeadline || null,
  }, ctx.params)
}

/** Số kiểu VN (dấu phẩy thập phân). */
const fmtVN = (n: number, max = 2) => n.toLocaleString('vi-VN', { maximumFractionDigits: max })

/** Nhãn đỏ "Quá hạn N ngày" - có chữ, không chỉ dựa vào màu. */
function OverdueBadge({ days }: { days: number }) {
  return (
    <span style={{ fontSize:11, fontWeight:700, color:'var(--red)', background:'var(--red-bg)', padding:'2px 8px', borderRadius:10, whiteSpace:'nowrap' }}>
      Quá hạn {days} ngày
    </span>
  )
}

/** Nhãn "Cần kiểm lại phương án cắt" (13/11/2026): viền cam + biểu tượng cảnh báo để không lẫn với nhãn vàng "Chờ QLSX xử lý". */
function RecheckBadge({ style }: { style?: React.CSSProperties }) {
  return (
    <span title="Lệnh vừa đổi xưởng: KHSX kiểm lại phương án cắt ở Tối ưu cắt sắt rồi bấm Đã kiểm; trước đó Sếp chưa duyệt được"
      style={{ display:'inline-flex', alignItems:'center', gap:4, fontSize:11, fontWeight:700, padding:'1px 8px', borderRadius:10, background:'var(--bg-fff3e0)', border:'1px solid var(--fg-e65100)', color:'var(--fg-c2410c)', whiteSpace:'nowrap', ...style }}>
      <AlertTriangle size={11} style={{ flexShrink:0 }}/> Cần kiểm lại phương án cắt
    </span>
  )
}

/**
 * "Hạn hoàn thành" của 1 PI. PI thường hiện MỘT ngày (hạn giao sớm nhất của các SKU). Đợt gộp mà các SKU
 * có hạn giao khác nhau (2026-10-24) hiện KHOẢNG "sớm nhất → muộn nhất" + số SKU, để KHSX/QLSX/Sếp thấy
 * độ lệch thay vì một ngày che mất nó. Màu quá hạn do nơi gọi truyền qua `style` và LUÔN theo ngày SỚM
 * NHẤT (SKU gấp nhất mới là cái trễ trước). `showCount=false` ở dòng danh sách đã có sẵn chip "N SKU"
 * ngay cạnh - khỏi ghi số SKU hai lần.
 */
function PiDeadlineText({ pi, style, showCount = true }: { pi: any; style?: React.CSSProperties; showCount?: boolean }) {
  const earliest = new Date(pi.deadline)
  const latest = pi.isMerged && pi.deadlineLatest ? new Date(pi.deadlineLatest) : null
  const isRange = !!latest && format(latest, 'yyyy-MM-dd') !== format(earliest, 'yyyy-MM-dd')
  const skuCount = Array.isArray(pi.items) ? pi.items.length : 0
  return (
    <>
      <span style={style} title={isRange ? 'Hạn giao sớm nhất → muộn nhất của các SKU trong đợt gộp' : undefined}>
        {format(earliest, 'dd/MM/yyyy')}
        {isRange && latest && <> → {format(latest, 'dd/MM/yyyy')}</>}
      </span>
      {isRange && showCount && skuCount > 0 && (
        <span style={{ fontSize:11, fontWeight:400, color:'var(--text3)', whiteSpace:'nowrap' }}>({skuCount} SKU)</span>
      )}
    </>
  )
}

/** Phần A – Đợt 2: mã lệnh hiển thị (số LSX; lệnh cũ chưa có số = mã PI). Mã PI gốc nhỏ, nhạt ngay dưới khi khác mã hiển thị. */
function LenhCode({ pi, size = 14, inline = false }: { pi: any; size?: number; inline?: boolean }) {
  const shown: string = pi.displayCode || pi.code
  return (
    <span style={{ display: inline ? 'inline' : 'block', minWidth: 0 }}>
      <span style={{ fontWeight:700, fontSize:size, color:'var(--text)', wordBreak:'normal' }}><LenhCodeText code={shown} /></span>
    </span>
  )
}

/** Review UI 12/11: nhãn trạng thái duyệt của CẢ lệnh ở đầu trang chi tiết (cùng kiểu nhãn ở ô SKU). */
const PROD_APPROVAL_BADGE: Record<string, { label: string; color: string; bg: string }> = {
  WAITING_QLSX: { label: 'Chờ QLSX xử lý', color: 'var(--fg-b45309)', bg: 'var(--bg-fef3c7)' },
  WAITING_BOSS: { label: 'Chờ sếp duyệt', color: 'var(--fg-0369a1)', bg: 'var(--bg-e0f2fe)' },
  APPROVED: { label: 'Đang sản xuất', color: 'var(--fg-2e7d32)', bg: 'var(--bg-dcfce7)' },
  REJECTED: { label: 'Bị từ chối', color: 'var(--fg-b91c1c)', bg: 'var(--bg-fee2e2)' },
}
function ProdApprovalBadge({ status }: { status: string }) {
  const m = PROD_APPROVAL_BADGE[status]
  if (!m) return null
  const Icon = status === 'APPROVED' ? Play : status === 'REJECTED' ? XCircle : Clock
  return (
    <span style={{ display:'inline-flex', alignItems:'center', gap:4, fontSize:12, fontWeight:600, color:m.color, background:m.bg, padding:'3px 10px', borderRadius:10 }}>
      <Icon size={11}/> {m.label}
    </span>
  )
}

/** Phần A – Đợt 2: chip tên xưởng cơ khí của dòng SKU (chỉ đọc). */
function WorkshopChip({ workshop }: { workshop?: WorkshopRef | null }) {
  if (!workshop) return null
  return (
    <span title="Xưởng cơ khí" style={{ display:'inline-flex', alignItems:'center', gap:3, fontSize:11, color:'var(--fg-1d4ed8)', background:'var(--bg-dbeafe)', padding:'2px 8px', borderRadius:10 }}>
      <Factory size={10}/> {workshop.name}
    </span>
  )
}

/**
 * "Đang tính phương án cắt... (đã chạy X phút)" - thời gian solve dao động rất lớn (đo thật:
 * 4,7 phút -> hơn 15 phút tuỳ vật tư), không hiện gì thì Sếp/KHSX/QLSX duyệt xong không biết đang
 * chờ hay đã xong. Tự đếm phút bằng interval riêng (không phụ thuộc refetch cha) để số luôn đúng
 * dù danh sách PI có tự làm mới hay không.
 */
function CalculatingBadge({ requestedAt }: { requestedAt: string }) {
  const [, forceTick] = useState(0)
  useEffect(() => {
    const id = setInterval(() => forceTick((n) => n + 1), 15000)
    return () => clearInterval(id)
  }, [])
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(requestedAt).getTime()) / 60000))
  return (
    <span style={{ display:'inline-flex', alignItems:'center', gap:4, fontSize:11, fontWeight:600, color:'var(--fg-1d4ed8)', background:'var(--bg-dbeafe)', padding:'2px 8px', borderRadius:10 }}>
      <Loader2 size={10} className="spin" /> Đang tính phương án cắt... (đã chạy {minutes} phút)
    </span>
  )
}

/** `embedded`: nhúng trong Tổng hợp chờ duyệt của Giám đốc - không vẽ tiêu đề trang thứ hai / dòng đếm trùng, rỗng dùng khối chung. */
/** Gửi Sếp theo nhiều nhóm kho bị lỗi giữa chừng: nói rõ nhóm nào đã gửi, lỗi ở kho nào (bấm gửi lại chỉ gửi phần còn lại). */
function partialSendMessage(sent: { name: string; count: number }[], failedWarehouse: string | undefined, error: string): string {
  if (sent.length === 0) return error
  const done = sent.map((g) => `${g.count} SKU về ${g.name}`).join(', ')
  return `Đã gửi Sếp: ${done}.\nLỗi${failedWarehouse ? ` ở nhóm kho ${failedWarehouse}` : ''}: ${error}\nCác SKU đã gửi giữ nguyên; sửa xong bấm gửi lại để gửi phần còn lại.`
}
export default function LenhSXPage({ embedded = false }: { embedded?: boolean } = {}) {
  const { user, isBoss } = useAuth()
  const isQlsx = user?.mfgRole === 'PRODUCTION_MANAGER'
  // Xưởng của lệnh có thể nhập bảng cắt từ tool (29/12/2026): chỉ để đổi vài câu nói về việc tính cắt.
  const cutSources = useCutSources()
  const [allReimports, setAllReimports] = useState(false)
  // QLSX theo xưởng (2026-11-12): QLSX có phạm vi chỉ thấy lệnh của xưởng mình. Đổi xưởng của lệnh là việc của KHSX (16/11/2026), QLSX không đổi.
  // Điện thoại: bảng SKU dạng lưới 7-8 cột cố định không vừa - xếp chồng SKU + dải 6 ô ngày có nhãn (2 hàng × 3).
  const isMobile = useIsMobile()
  const [confirmingProdId, setConfirmingProdId] = useState<number | null>(null)
  const [confirmProdTarget, setConfirmProdTarget] = useState<any | null>(null)
  const [approvingKey, setApprovingKey] = useState<string | null>(null)
  // Duyệt/từ chối/gửi sếp giờ LUÔN theo cả PI (2026-08-24, không còn theo từng SKU riêng) - target
  // chỉ cần giữ PI, không cần idx của 1 dòng SKU cụ thể nữa.
  const [approveTarget, setApproveTarget] = useState<any | null>(null)
  const [rejectTarget, setRejectTarget] = useState<any | null>(null)
  const rejectToTool = orderCutByImport(rejectTarget, cutSources)
  const [rejectReason, setRejectReason] = useState('')
  const [rejecting, setRejecting] = useState(false)
  const [qlsxTarget, setQlsxTarget] = useState<any | null>(null)
  // Kho thành phẩm chọn RIÊNG cho từng SKU (itemId -> warehouseCode) - PI nhiều SKU có thể cần giao
  // về nhiều kho khác nhau, không còn ép dùng chung 1 kho cho cả PI (trước đây gộp chung vì tưởng
  // luôn cùng đích đến, nhưng thực tế người dùng cần tách).
  const [qlsxWarehouseByItemId, setQlsxWarehouseByItemId] = useState<Record<string, string>>({})
  const [sendingToBoss, setSendingToBoss] = useState(false)
  // Phần A – Đợt 2: số LSX + xưởng cơ khí. Xưởng chọn MỘT lần cho cả lệnh (xuất sắt theo lệnh).
  const lsxPrefixes = useLsxPrefixes()
  const isAdmin = user?.role === 'ADMIN'
  // Huỷ lệnh theo SKU (23/11/2026): KHSX (hoặc Admin) đề nghị huỷ 1 SKU đã có lệnh sản xuất; Sếp duyệt ở "Chờ duyệt > Huỷ lệnh SX".
  const canRequestCancel = !isBoss && !isQlsx && (!!user?.isProductPlanner || isAdmin)
  // Nút Đã kiểm (sau đổi xưởng) chỉ KHSX + Admin bấm được (BE cutting-recheck/confirm); chốt 10/12/2026.
  const canConfirmRecheck = !!user?.isProductPlanner || isAdmin
  const [qlsxWorkshopId, setQlsxWorkshopId] = useState('')
  const [changeWorkshopPi, setChangeWorkshopPi] = useState<any | null>(null)
  // Xưởng trong hộp "Gửi Sếp": lệnh đã có xưởng (theo phương án cắt) thì khoá; lệnh cũ chưa có xưởng thì KHSX chọn ở đây.
  const [khsxWorkshopId, setKhsxWorkshopId] = useState('')
  // Luồng mới 08/12/2026: KHSX chọn kho thành phẩm RIÊNG từng SKU (itemId -> warehouseCode, như QLSX trước đây - lệnh gộp có thể
  // giao về nhiều kho) rồi gửi thẳng Sếp. SKU chưa chọn = kho chính.
  const [khsxWarehouseByItemId, setKhsxWarehouseByItemId] = useState<Record<string, string>>({})
  // Hộp lý do dùng chung với Từ chối: true = KHSX "Trả lệnh về" (lệnh chưa gửi Sếp, luồng mới 08/12/2026).
  const [rejectAsKhsxReturn, setRejectAsKhsxReturn] = useState(false)
  const [editingPI, setEditingPI] = useState<any | null>(null)
  // 2026-09-11 lần 2: đồng bộ lại - FRAME + 3 mốc con Phôi/Hàn/Sơn (FRAME_PHOI/FRAME_HAN/
  // FRAME_SON, thêm 2026-09-09) quay về CHỈ 1 mốc `deadline` mỗi cái, giống hệt WEAVING/
  // PACKAGING - đã thử làm "khoảng thời gian" (FRAME_START + ràng buộc nằm trong khung cha) rồi
  // đổi ý (xem doc comment schema.prisma ProdItemStageType) vì chưa PI nào từng dùng tính năng đó.
  const [editValues, setEditValues] = useState<{ deadline: string; items: EditVals[] }>({ deadline: '', items: [] })
  const [editError, setEditError] = useState('')
  // Khung gộp N ngày (tính cả hai đầu: chênh tối đa N-1) của lệnh gộp (SystemConfig.solverMergeWindowDays, đọc ở
  // openPIEdit khi PI là đợt gộp). null = chưa đọc được -> KHÔNG tự kiểm ở FE (đoán sai N sẽ chặn oan);
  // BE vẫn chặn khi lưu và câu báo lỗi hiện ngay trong hộp (editError).
  const [mergeWindowDays, setMergeWindowDays] = useState<number | null>(null)
  // Field nào lúc mở modal chỉ là ngày "ước tính" (chưa có giá trị thật lưu ở SKU) — map vào ô
  // nhập để tham khảo, nhưng KHÔNG được tự "chốt" thành ngày chính thức nếu người dùng không đụng
  // vào (xem editTouched bên dưới) — bấm Lưu mà không sửa gì thì SKU vẫn giữ trạng thái ước tính.
  const [editEstimated, setEditEstimated] = useState<EditEst[]>([])
  const [editTouched, setEditTouched] = useState<Set<string>>(new Set())
  // Phần A – Đợt 9 phần 2 (Q9-1): ô đang TỰ DỜI theo mốc sản xuất phía trước ('idx:ô' -> số ngày dời so với ngày đã lưu). Reset khi mở hộp.
  const [editAuto, setEditAuto] = useState<Record<string, number>>({})
  // Phôi/Hàn/Sơn gộp lại dưới Khung cơ khí, ẩn mặc định sau 1 nút bật/tắt (idx -> đang mở hay
  // không) - đỡ rối màn khi không cần sửa riêng từng mốc con. Tự mở sẵn nếu SKU đã có ít nhất 1
  // mốc con nào lưu thật (không phải "ước tính") - không giấu dữ liệu thật đã có.
  const [expandedFrame, setExpandedFrame] = useState<Record<number, boolean>>({})
  const [savingPI, setSavingPI] = useState(false)
  const [viewingPIId, setViewingPIId] = useState<number | null>(null)
  // Phần A – Đợt 9 (YC2): tab "Đang lập" (PI PLANNING) / "Đang chạy" (có SKU Sếp đã duyệt, chưa Kết thúc) của KHSX; thông báo sau
  // Lưu / Xác nhận Excel; hộp Lịch sử đổi mốc; file Excel đang xem trước; hộp xác nhận Huỷ yêu cầu chờ Sếp.
  const [listTab, setListTab] = useState<'planning' | 'running'>('planning')
  const [saveNotice, setSaveNotice] = useState<SaveSummary | null>(null)
  const [historyTarget, setHistoryTarget] = useState<{ itemId: string; title: string } | null>(null)
  const [importFile, setImportFile] = useState<File | null>(null)
  const [downloadingPlan, setDownloadingPlan] = useState(false)
  const [cancelReqTarget, setCancelReqTarget] = useState<{ requestId: string; label: string } | null>(null)
  const [cancellingReq, setCancellingReq] = useState(false)
  const planFileInputRef = useRef<HTMLInputElement>(null)
  // File Kế hoạch SX quản lý ký (09/12/2026) - phần mềm đọc thẳng file, chỉ đổi ngày mốc.
  const [signedPlanFile, setSignedPlanFile] = useState<File | null>(null)
  const signedPlanInputRef = useRef<HTMLInputElement>(null)
  const [search, setSearch] = useState('')
  // Màn duyệt Boss/QLSX: danh sách chỉ hiện PI thu gọn (không hiện SKU, không có nút thao tác) -
  // bấm vào 1 PI mới chuyển sang trang chi tiết (2026-08-24, KHÔNG xổ tại chỗ) - danh sách SKU +
  // 2 nút Duyệt/Từ chối (hoặc Chọn kho/Từ chối) đều nằm trong trang chi tiết đó.
  const [viewingApprovalPiId, setViewingApprovalPiId] = useState<number | null>(null)
  // Desktop: các ô ngày là con trực tiếp của lưới dòng (display: contents); điện thoại: lưới 6 ô riêng dưới SKU, 2 hàng × 3
  // (hàng 1 VT khung & đan - Khung - Đan, hàng 2 VT còn lại - Đóng gói - Hạn giao).
  const dateStrip: React.CSSProperties = isMobile
    ? { display:'grid', gridTemplateColumns:'repeat(3, minmax(0, 1fr))', rowGap:8, columnGap:4, marginTop:10, paddingTop:8, borderTop:'1px dashed var(--border)' }
    : { display:'contents' }
  // Review UI 12/11: ô ngày căn giữa theo chiều dọc nên ô có dòng phụ (về từ / đề xuất / quá hạn / từ PO) cao hơn và ngày chính bị
  // đẩy lên -> các ngày lệch hàng. Desktop: dòng phụ treo ngay dưới ngày chính (absolute), mọi ô cao đúng 1 dòng ngày -> thẳng hàng.
  const dateCell: React.CSSProperties = isMobile ? { textAlign:'center', whiteSpace:'nowrap' } : { textAlign:'center', position:'relative', whiteSpace:'nowrap' }
  const dateSub: React.CSSProperties | undefined = isMobile ? undefined : { position:'absolute', top:'100%', left:0, right:0 }
  // Nhãn "MUA VT KHUNG & ĐAN" xuống 2 dòng ở khổ điện thoại - chừa sẵn 2 dòng cho MỌI nhãn để ngày cùng hàng thẳng nhau.
  const mobileLabel = (i: number) => isMobile && (
    <div title={DATE_COL_HINTS[i]} style={{ fontSize:9.5, fontWeight:700, color: i === 5 ? 'var(--fg-1d4ed8)' : 'var(--text3)', textTransform:'uppercase', marginBottom:2, lineHeight:'12px', minHeight:24, display:'flex', alignItems:'flex-end', justifyContent:'center' }}>{DATE_COL_LABELS[i]}</div>
  )
  // Dòng nhỏ "từ dd/mm" dưới ô hạn vật tư - ngày sớm nhất hàng được về (hạn − N, N lấy từ cấu hình), chỉ hiển thị.
  const arrivalLine = (deadline: Date, finished = false) => {
    const n = finished ? capParams.finishedMaterialEarliestArrivalDays : capParams.materialEarliestArrivalDays
    const from = materialArrivalFrom(deadline, n)
    return from && <div style={{ fontSize:10, color:'var(--text3)' }} title={`Ngày sớm nhất hàng được về (hạn chót − ${n})`}>về từ {format(from, 'dd/MM')}</div>
  }
  const searchBox = (
    <div style={{ position:'relative', width: isMobile ? '100%' : undefined, flex: isMobile ? '1 1 100%' : undefined, minWidth: 0 }}>
      <Search size={14} style={{ position:'absolute', left:10, top:'50%', transform:'translateY(-50%)', color:'var(--text3)', pointerEvents:'none' }} />
      <input
        value={search}
        onChange={e => setSearch(e.target.value)}
        placeholder="Tìm số LSX..."
        style={{ height:36, boxSizing:'border-box', padding:'0 10px 0 32px', border:'1px solid var(--border)', borderRadius:'var(--radius)', fontSize:13, background:'var(--surface)', color:'var(--text)', width: isMobile ? '100%' : embedded ? 280 : 200, outline:'none' }}
      />
    </div>
  )

  const { data: pis, isLoading, error, refetch } = useFetch(
    () => api.getProductionInvoices(),
    []
  )
  // Gợi ý tiền tố số LSX theo khách: dựa trên mọi dòng SKU màn đang có (số LSX gần nhất cùng khách, rồi dò tên khách).
  const lsxSuggestItems = (Array.isArray(pis) ? pis : []).flatMap((p: any) => (Array.isArray(p.items) ? p.items : []))
  const suggestPrefixFor = (item: any) => suggestLsxPrefix(item?.customerName, lsxSuggestItems, lsxPrefixes)
  // Tự làm mới danh sách trong lúc có SKU đang CALCULATING - KHSX/Sếp không phải tự bấm F5 để biết
  // solver đã trả lời chưa. Dừng poll ngay khi không còn SKU nào đang tính (đỡ tốn request vô ích).
  const hasCalculating = (Array.isArray(pis) ? pis : []).some((p: any) =>
    (Array.isArray(p.items) ? p.items : []).some((it: any) => it.cuttingProposalStatus === 'CALCULATING'),
  )
  // Realtime: BE phát khi solver xong / PI đổi - làm mới ngay. Chỉ poll dự phòng khi MẤT kết nối.
  const rtConnected = useRealtimeStatus() === 'connected'
  useRealtimeRefetch(['production-invoices', 'cutting-proposals'], refetch)
  useEffect(() => {
    if (!hasCalculating || rtConnected) return
    const id = setInterval(refetch, 20000)
    return () => clearInterval(id)
  }, [hasCalculating, refetch, rtConnected])
  const hasItemWithStatus = (p: any, status: string) => (Array.isArray(p.items) ? p.items : []).some((it: any) => it.prodApproval?.status === status)
  const hasCalculatingItem = (p: any) => (Array.isArray(p.items) ? p.items : []).some((it: any) => it.cuttingProposalStatus === 'CALCULATING')
  // Boss/QLSX chỉ cần thấy PO có SKU đang chờ mình xử lý — không quan tâm PO chưa gửi/đã xử lý xong.
  // NGOẠI LỆ: duyệt xong PI chuyển PRODUCING NGAY (trước khi solver chạy xong) nên bị lọc mất khỏi
  // danh sách đúng lúc cần xem "đang tính" nhất - vẫn cho KHSX bấm vào xem PI đó CHỪNG NÀO còn SKU
  // CALCULATING; tự rớt khỏi danh sách lại khi solver trả lời (DRAFT/FAILED/APPROVED).
  const safeList = (Array.isArray(pis) ? pis : []).filter((p: any) => (p.status === 'PLANNING' || hasCalculatingItem(p)) && (
    isBoss ? hasItemWithStatus(p, 'WAITING_BOSS') : isQlsx ? hasItemWithStatus(p, 'WAITING_QLSX') && p.canManage !== false : true
  ))
  // QLSX theo xưởng (2026-11-12): lệnh xưởng khác (QLSX Phú An được XEM lệnh Phước An vì sơn nhờ) chỉ để theo dõi tiến độ ở
  // "Tổng hợp lệnh SX" - không đưa vào danh sách việc phải xử lý ở đây, kẻo lẫn việc của QLSX xưởng kia.
  // Tìm theo mã PI (2026-08-24) - danh sách giờ chỉ hiện mã PI, không còn hiện mã PO ở dòng thu
  // gọn nữa nên tìm theo PO sẽ không khớp được gì trên màn hình, dễ gây tưởng nhầm "không tìm ra".
  // Phần A – Đợt 9 (YC2): tab "Đang chạy" (chỉ KHSX, Sếp/QLSX không có) = mọi PI còn SKU đã duyệt mà lệnh chưa Kết thúc.
  const runningList = (isBoss || isQlsx) ? [] : (Array.isArray(pis) ? pis : []).filter((p: any) => isRunningPi(p))
  const baseList = !isBoss && !isQlsx && listTab === 'running' ? runningList : safeList
  const filteredList = search.trim()
    ? baseList.filter((p: any) => matchesLenhSearch(p, search))
    : baseList
  const viewingPI = viewingPIId ? (Array.isArray(pis) ? pis : []).find((p: any) => p.id === viewingPIId) ?? null : null
  const getDisplayCode = (item: any) => item?.exportOrder?.poNumber || item?.poNumber || item?.code || '—'
  // 05/12 (V05): hộp "Gửi QLSX" và "Sửa thời hạn" ghi số LSX (lệnh cũ chưa có số thì mã PI), không ghi mã PI thô.
  const getLsxCode = (item: any) => item?.displayCode || (item?.code ? lenhDisplayCode(item, item.items) : '—')

  /**
   * Đề nghị cắt đặc cách KHSX gửi kèm lệnh sản xuất (chọn ở màn "Tối ưu cắt sắt"). Sếp bấm Duyệt là
   * chấp thuận luôn - cố ý KHÔNG có cổng duyệt riêng, cũng không sửa được số ở đây: không đồng ý
   * thì Từ chối kèm lý do để KHSX làm lại.
   *
   * Không xin gì thì KHÔNG hiện gì - phần lớn lệnh sản xuất rơi vào nhóm này, bày thêm một khối
   * cảnh báo rỗng chỉ làm loãng đúng cái cần chú ý.
   */
  /**
   * UI/UX (2026-09-15, soát lại với vai Sếp): bản đầu nhồi 3 loại thông tin khác hẳn nhau - con số
   * đang xin (sự thật, quan trọng nhất), lý giải kỹ thuật (bằng chứng hệ thống tự tính), lý do của
   * KHSX (lời người, có thể sai) - vào cùng 1 cỡ chữ/màu, chỉ khác bullet với không-bullet. Sếp
   * phải tự đọc hết một đoạn văn mới lượm ra được "đang xin bao nhiêu". Viết lại theo đúng thứ tự
   * Sếp cần: SỐ LỚN trước ("Xin hao hụt tới X%") → lý giải kỹ thuật mờ hơn, chữ nhỏ hơn → lý do
   * KHSX tách bằng đường kẻ, đặt trong ngoặc kép như một lời trích dẫn (của người, không phải số
   * liệu hệ thống). Đã bỏ hẳn "Ngưỡng thường" khỏi hiển thị (2026-09-15, người dùng chốt) - field
   * `ev.normalThresholdPct` vẫn được BE tính và lưu trong `solverOverrideEvidence` (xem
   * buildOverrideEvidence() ở production-invoices.service.ts) nhưng KHÔNG còn đọc ở UI này nữa.
   */
  const solverOverrideNote = (p: any, compact = false) => {
    const pct = p?.solverMaxWastePctOverride
    const onlyStandard = p?.solverAllowCustomLength === false
    if (pct == null && !onlyStandard) return null
    const ev = p?.solverOverrideEvidence
    return (
      <div style={{ padding:'13px 15px', marginBottom: compact ? 12 : 20, background:'var(--bg-fffbeb)', border:'1px solid var(--fg-fcd34d)', borderRadius:8 }}>
        <div style={{ display:'flex', alignItems:'center', gap:7, fontSize:12.5, fontWeight:700, color:'var(--fg-92400e)', marginBottom:11 }}>
          <AlertTriangle size={15} style={{ flexShrink:0 }}/>
          Kế hoạch SX xin cắt đặc cách
        </div>

        {pct != null && (
          <div>
            {pct >= 100 ? (
              <>
                <div style={{ fontSize:10.5, fontWeight:700, letterSpacing:'.04em', textTransform:'uppercase', color:'var(--fg-a16207)' }}>Xin</div>
                <div style={{ fontSize:18, fontWeight:800, color:'var(--fg-92400e)', lineHeight:1.3 }}>Chấp nhận hao hụt cao hơn mức mặc định</div>
                <div style={{ fontSize:12, color:'var(--fg-92400e)', marginTop:3 }}>Không đặt trần — xem % hao hụt thật ở khối phương án cắt bên dưới.</div>
              </>
            ) : (
              <>
                <div style={{ fontSize:10.5, fontWeight:700, letterSpacing:'.04em', textTransform:'uppercase', color:'var(--fg-a16207)' }}>Xin hao hụt tới</div>
                <div style={{ fontSize:23, fontWeight:800, color:'var(--fg-92400e)', fontVariantNumeric:'tabular-nums', lineHeight:1.2 }}>{pct}%</div>
              </>
            )}
          </div>
        )}

        {/* Trước 2026-09-16 câu này ghi "Chỉ mua cây chuẩn" - đúng khi chiều dài luôn là cây
            chuẩn. Từ khi KHSX chọn được chiều dài riêng cho từng quy cách thì cờ này KHÔNG còn
            nghĩa "mua cây chuẩn" nữa mà là "giữ đúng chiều dài đã định, cấm solver tự dò cây
            khác" - để nguyên câu cũ là nói sai với Sếp ngay trên màn ký duyệt. */}
        {onlyStandard && (
          <div style={{ fontSize:12.5, color:'var(--fg-92400e)', marginTop:9 }}>
            Giữ <b>đúng chiều dài đã định</b>, không cho hệ thống tự dò cây khác
          </div>
        )}

        {/* Bằng chứng BE tự tính lúc KHSX bấm gộp/cắt riêng - căn cứ để Sếp thấy con số xin ở trên
            là hợp lý hay thừa, vì lúc duyệt solver CHƯA chạy nên chưa có số thật.

            Ước tính tính theo ĐÚNG cây KHSX chọn cho quy cách đó (2026-09-16), nên phải NÊU TÊN
            cây ra: trước đây ghi cứng "ở cây chuẩn" vì chiều dài luôn là cây chuẩn, nay KHSX chọn
            5800 cho một quy cách thì câu đó thành nói sai - và Sếp không có cách nào biết 13,74%
            là của cây 5800 chứ không phải cây 6000. stockLengthMm thiếu = bản ghi cũ trước ngày
            này, khi đó "cây chuẩn" vẫn đúng. */}
        {ev && (
          <div style={{ fontSize:12, color:'var(--fg-a16207)', lineHeight:1.55, marginTop:9 }}>
            {/* fromProposal (2026-10-24, UX-6): PI tạo từ phương án đã tính thì số là hao hụt THẬT của phương án, không
                còn là cận dưới ước tính - ghi "≥ ước tính" là nói sai với Sếp. Bản ghi cũ thiếu trường = ước tính. */}
            {ev.fromProposal ? (
              <><b>{ev.materialCode}</b> ở {ev.stockLengthMm != null ? <>cây <b>{fmtMm(ev.stockLengthMm)}</b></> : <>cây chuẩn</>} hao hụt <b>{fmtPercent(ev.estimatedWastePct)}%</b> theo phương án đã tính</>
            ) : (
              <>
                <b>{ev.materialCode}</b> ở {ev.stockLengthMm != null ? <>cây <b>{fmtMm(ev.stockLengthMm)}</b></> : <>cây chuẩn</>} ước tính hao <b>≥{fmtPercent(ev.estimatedWastePct)}%</b>
                {!onlyStandard && ' — đợt này còn được thử cây riêng nên thực tế có thể thấp hơn'}
              </>
            )}
          </div>
        )}

        {p?.solverOverrideReason && (
          <div style={{ marginTop:10, paddingTop:9, borderTop:'1px solid var(--fg-fde68a)', fontSize:12.5, color:'var(--fg-78350f)' }}>
            Lý do: “{p.solverOverrideReason}”
          </div>
        )}
      </div>
    )
  }

  // Boss/QLSX xử lý theo TỪNG PI (2026-08-24, không còn theo từng SKU riêng lẻ) - mỗi PI là 1
  // khối, gồm các SKU của nó đang chờ đúng vai trò mình xử lý. 1 nút duyệt/từ chối/gửi cho CẢ
  // khối - tránh hiểu nhầm "bấm SKU này chỉ ảnh hưởng SKU này" khi thực ra tác động cả PI (đặc
  // biệt PI gộp, nơi các SKU khác của cùng PI có thể đang ẩn ở chỗ khác trong danh sách phẳng cũ).
  const relevantStatus = isBoss ? 'WAITING_BOSS' : 'WAITING_QLSX'
  const piGroups = (isBoss || isQlsx)
    ? filteredList
        .map((pi: any) => ({
          pi,
          items: (Array.isArray(pi.items) ? pi.items : []).filter(
            (it: any) => it.prodApproval?.status === relevantStatus,
          ),
        }))
        .filter((g: { items: any[] }) => g.items.length > 0)
    : []
  // Phần A – Đợt 2: QLSX xem lại các lệnh đã gửi Sếp (còn SKU WAITING_BOSS) - chỉ để xem; đổi xưởng là việc của KHSX (16/11/2026).
  const sentToBossList: any[] = isQlsx && !isBoss
    ? (Array.isArray(pis) ? pis : []).filter((p: any) => p.status === 'PLANNING' && hasItemWithStatus(p, 'WAITING_BOSS') && p.canManage !== false && matchesLenhSearch(p, search))
    : []
  const viewingApprovalGroup = viewingApprovalPiId
    ? piGroups.find((g: { pi: any }) => g.pi.id === viewingApprovalPiId) ?? null
    : null

  // Kho thành phẩm — QLSX chọn làm điểm cuối trước khi gửi sếp duyệt. Lấy thẳng từ bảng kho thật
  // (kho gốc 'thanh-pham' + các kho phụ 'thanh-pham-N' Admin tạo ở trang "Tổng hợp kho") để hiện ĐÚNG
  // tên kho. Trước đây suy ra từ tên tài khoản thủ kho (bỏ tiền tố "Thủ kho ") nên kho hiện thành
  // tên tài khoản (vd "khotp khotp") thay vì "Kho thành phẩm 2/3".
  const { data: allWarehouses } = useFetch(
    () => (isQlsx ? api.getWarehouses() : (user?.isProductPlanner || isAdmin) ? api.getWarehouses().catch(() => []) : Promise.resolve([])),
    []
  )
  // Phần A – Đợt 2: danh sách xưởng cơ khí (KHSX chọn lúc "Gửi QLSX"; QLSX chỉ chọn được khi lệnh cũ chưa có xưởng, ở hộp "Chọn kho & xưởng").
  // Phần A – Đợt 3: tải cho cả KHSX (số ngày mỗi công đoạn tính theo chế độ năng lực của xưởng); vai khác lỗi thì im lặng (xem workshopsError chỉ ở hộp QLSX).
  const { data: workshopsData, error: workshopsError } = useFetch<Workshop[]>(
    () => (isQlsx ? getWorkshops() : getWorkshops().catch(() => [] as Workshop[])),
    []
  )
  const workshops: Workshop[] = Array.isArray(workshopsData) ? workshopsData : []
  const capParams = useCapacityParams()
  const tlCtx: TimelineCtx = { workshops, params: capParams }
  const finishedGoodsWarehouses = (Array.isArray(allWarehouses) ? allWarehouses : [])
    .filter((w: any) => w.isActive && !w.isVirtual && isThanhPhamScope(w.code))
    .map((w: any) => ({ code: w.code as string, name: w.name as string }))
    // Kho chính ("thanh-pham") lên đầu, còn lại theo tên (TP 2 trước TP 3) - tránh chọn nhầm kho phụ.
    .sort((x, y) => (x.code === 'thanh-pham' ? -1 : 0) - (y.code === 'thanh-pham' ? -1 : 0) || x.name.localeCompare(y.name, 'vi', { numeric: true }))

  // KHSX gửi CẢ PHIẾU (mọi SKU đang tick) cho QLSX xử lý trong 1 lần gọi — chưa cho sản xuất, QLSX
  // sẽ chọn kho thành phẩm rồi mới trình sếp. Trước 2026-08-18 phải gửi lẻ từng SKU: phiếu gộp 5
  // SKU = mở hộp thoại 5 lần.
  // Gửi cả PI 1 lần - không còn cho chọn từng SKU nữa (2026-08-24), itemIds bỏ trống = BE tự gửi
  // MỌI SKU đủ điều kiện (chưa gửi / bị QLSX trả lại) trong PI này.
  // Luồng mới 08/12/2026: KHSX gửi THẲNG Sếp kèm kho thành phẩm (bỏ bước QLSX duyệt lệnh). SKU khác kho thì gửi theo từng nhóm
  // kho (route nhận itemIds), cùng cách QLSX gửi trước đây.
  const handleSendForApproval = async (id: number, workshopId: string, groups: { warehouse: { code: string; name: string }; itemIds: string[] }[]) => {
    setConfirmingProdId(id)
    // Rà soát 18/12 (21/12/2026): gửi tuần tự từng nhóm kho - nhóm sau lỗi thì nhóm trước ĐÃ sang "chờ Sếp". Báo rõ phần đã gửi.
    const sent: { name: string; count: number }[] = []
    try {
      for (const g of groups) {
        await api.sendPiToBossByPlanner(id, g.warehouse, workshopId || undefined, groups.length > 1 ? g.itemIds : undefined)
        sent.push({ name: g.warehouse.name, count: g.itemIds.length })
      }
      setConfirmProdTarget(null)
      setKhsxWorkshopId('')
      setKhsxWarehouseByItemId({})
    } catch (e: any) {
      const failed = groups[sent.length]?.warehouse.name
      alert(partialSendMessage(sent, failed, errMsg(e, 'Lỗi gửi Sếp duyệt')))
    } finally {
      refetch()
      setConfirmingProdId(null)
    }
  }

  // QLSX chọn kho thành phẩm làm điểm cuối rồi gửi sếp duyệt lần cuối - LUÔN cả PI (mọi SKU đang
  // chờ QLSX của PI này) trong 1 lượt thao tác, nhưng mỗi SKU có thể đi về 1 kho khác nhau. Gom các
  // SKU cùng kho lại rồi gọi sendPiToBoss() theo từng nhóm (route batch vốn đã nhận itemIds để gửi
  // 1 phần phiếu - tận dụng lại thay vì phải thêm route mới), thay vì luôn 1 lần cho cả phiếu.
  const handleQlsxSendToBoss = async () => {
    if (!qlsxTarget) return
    // Đọc PI mới nhất (lần gửi trước lỗi giữa chừng thì nhóm đã gửi không còn WAITING_QLSX - gửi lại chỉ gửi phần còn lại).
    const latest: any = (Array.isArray(pis) ? pis : []).find((p: any) => p.id === qlsxTarget.id) ?? qlsxTarget
    const items: any[] = (latest.items ?? []).filter((it: any) => it.prodApproval?.status === 'WAITING_QLSX')
    if (items.length === 0 || !qlsxWorkshopId) return
    const groups = new Map<string, string[]>()
    for (const it of items) {
      const code = qlsxWarehouseByItemId[String(it.id)]
      if (!code) return // chưa chọn đủ kho cho mọi SKU - nút Gửi cũng đang bị disable ở trường hợp này
      if (!groups.has(code)) groups.set(code, [])
      groups.get(code)!.push(String(it.id))
    }
    setSendingToBoss(true)
    const sent: { name: string; count: number }[] = []
    let current: string | undefined
    try {
      for (const [code, itemIds] of groups) {
        const wh = finishedGoodsWarehouses.find((w: any) => w.code === code)
        if (!wh) continue
        current = wh.name
        await api.sendPiToBoss(qlsxTarget.id, { code: wh.code, name: wh.name }, qlsxWorkshopId, itemIds)
        sent.push({ name: wh.name, count: itemIds.length })
      }
      setQlsxTarget(null)
      setQlsxWarehouseByItemId({})
      setQlsxWorkshopId('')
      setViewingApprovalPiId(null)
    } catch (e: any) {
      alert(partialSendMessage(sent, current, errMsg(e, 'Lỗi gửi sếp duyệt')))
    } finally {
      refetch()
      setSendingToBoss(false)
    }
  }

  // Sếp duyệt CẢ PI đang chờ mình — không còn duyệt lẻ từng SKU (2026-08-24). PI cắt riêng chỉ có
  // đúng 1 SKU nên tìm-và-duyệt item đó; PI gộp duyệt CẢ CỤM một lần (các SKU nằm chung một cây
  // sắt nên duyệt lẻ là vô nghĩa - BE cũng chỉ chạy solver một lần cho cả nhóm ở đường này).
  const handleApproveItem = async (pi: any) => {
    setApprovingKey(String(pi.id))
    try {
      if (pi.isMerged) {
        await api.approveBatchByBoss(pi.id)
      } else {
        const item = (pi.items ?? []).find((it: any) => it.prodApproval?.status === 'WAITING_BOSS')
        if (!item) return
        await api.approveItemByBoss(pi.id, item.id, user?.name)
      }
      refetch()
      setApproveTarget(null)
      setViewingApprovalPiId(null)
    } catch (e: any) {
      alert(errMsg(e, 'Lỗi duyệt sản xuất'))
    } finally {
      setApprovingKey(null)
    }
  }

  // Từ chối CẢ PI đang chờ mình xử lý - không còn từ chối lẻ từng SKU (2026-08-24).
  const handleRejectItem = async () => {
    if (!rejectTarget) return
    const reason = rejectReason.trim()
    if (!reason) { alert('Vui lòng nhập lý do từ chối'); return }
    const pi = rejectTarget
    setRejecting(true)
    try {
      if (rejectAsKhsxReturn) {
        // KHSX trả lệnh chưa gửi Sếp về "Tối ưu cắt sắt" (luồng mới 08/12/2026).
        await api.returnPiByPlanner(pi.id, reason)
        setViewingPIId(null)
      } else if (isBoss) {
        // Từ chối đợt gộp = XOÁ cả đợt: các SKU quay về đơn hàng gốc kèm lý do và xuất hiện lại ở
        // màn "Tối ưu cắt sắt" để KHSX gộp tổ hợp khác (yêu cầu Sếp 2026-08-14). Từ chối PI cắt
        // riêng cũng trả về "chưa gom" tương tự (xem ProductionInvoicesService.rejectItem).
        if (pi.isMerged) {
          await api.rejectBatchByBoss(pi.id, reason)
        } else {
          const item = (pi.items ?? []).find((it: any) => it.prodApproval?.status === 'WAITING_BOSS')
          if (!item) return
          await api.rejectProdItem(pi.id, item.id, reason, user?.name)
        }
      } else {
        // QLSX từ chối CẢ PI (mọi SKU đang chờ QLSX của PI này) trong 1 lần gọi.
        await api.rejectPiByQlsx(pi.id, reason)
      }
      refetch()
      setRejectTarget(null)
      setRejectReason('')
      setRejectAsKhsxReturn(false)
      setViewingApprovalPiId(null)
    } catch (e: any) {
      alert(errMsg(e, rejectAsKhsxReturn ? 'Lỗi trả lệnh về' : 'Lỗi từ chối sản xuất'))
    } finally {
      setRejecting(false)
    }
  }

  const openPIEdit = (pi: any) => {
    const piDeadline = new Date(pi.deadline)
    const items = Array.isArray(pi.items) ? pi.items : []
    // Phần A – Đợt 3: ô đã lưu giữ nguyên; ô chưa lưu = mốc đề xuất theo năng lực (suggestTimeline qua recalcDates), khớp với
    // proposeFor ở danh sách ngay phía sau hộp. pi.deadline đã là hạn giao SỚM NHẤT của các SKU (piDisplayDeadline, 2026-10-09);
    // mỗi ô dùng hạn giao CỦA CHÍNH SKU.
    const hasStage = (item: any, type: string) =>
      Array.isArray(item.stages) && item.stages.some((x: any) => x.stageType === type && x.deadline)
    setEditingPI(pi)
    const itemValues = items.map((item: any) => {
      const estimated: EditEst = {
        materialDeadline: !item.materialDeadline,
        finishedMaterialDeadline: !item.finishedMaterialDeadline,
        deliveryDeadline: !item.deliveryDeadline,
        PHOI_START: !hasStage(item, 'PHOI_START'),
        PHOI: !hasStage(item, 'FRAME_PHOI'),
        HAN: !hasStage(item, 'FRAME_HAN'),
        SON: !hasStage(item, 'FRAME_SON'),
        FRAME: !hasStage(item, 'FRAME'),
        WEAVING: !hasStage(item, 'WEAVING'),
        TRANSFER_CHECK: !hasStage(item, 'TRANSFER_CHECK'),
        // 2 mốc lắp ráp (hàng gỗ) không có ngày gợi ý - không gắn nhãn "đề xuất", ô trống là chưa đặt.
        ASSEMBLY_START: false,
        ASSEMBLY_DONE: false,
        OUTSOURCE_FRAME: false,
        PACKAGING_START: !hasStage(item, 'PACKAGING_START'),
        PACKAGING: !hasStage(item, 'PACKAGING'),
      }
      const values: EditVals = {
        materialDeadline: toDayKey(item.materialDeadline) ?? '',
        finishedMaterialDeadline: toDayKey(item.finishedMaterialDeadline) ?? '',
        deliveryDeadline: toDayKey(item.deliveryDeadline ?? piDeadline) ?? '',
        PHOI_START: savedStageDay(item, 'PHOI_START') ?? '',
        PHOI: savedStageDay(item, 'FRAME_PHOI') ?? '',
        HAN: savedStageDay(item, 'FRAME_HAN') ?? '',
        SON: savedStageDay(item, 'FRAME_SON') ?? '',
        FRAME: savedStageDay(item, 'FRAME') ?? '',
        WEAVING: savedStageDay(item, 'WEAVING') ?? '',
        TRANSFER_CHECK: savedStageDay(item, 'TRANSFER_CHECK') ?? '',
        ASSEMBLY_START: savedStageDay(item, 'ASSEMBLY_START') ?? '',
        ASSEMBLY_DONE: savedStageDay(item, 'ASSEMBLY_DONE') ?? '',
        OUTSOURCE_FRAME: savedStageDay(item, 'OUTSOURCE_FRAME') ?? '',
        PACKAGING_START: savedStageDay(item, 'PACKAGING_START') ?? '',
        PACKAGING: savedStageDay(item, 'PACKAGING') ?? '',
      }
      const sug = recalcDates(item, values, (f) => estimated[f], tlCtx)
      for (const f of Object.keys(values) as EditField[]) {
        const dateKey = FORM_TO_DATE[f]
        if (estimated[f] && dateKey) values[f] = sug ? sug.dates[dateKey] : toInputDate(piDeadline)
      }
      return { values, estimated }
    })
    setEditValues({ deadline: format(piDeadline, 'yyyy-MM-dd'), items: itemValues.map((v) => v.values) })
    setEditEstimated(itemValues.map((v) => v.estimated))
    setEditTouched(new Set())
    setEditAuto({})
    setEditError('')
    setEditCapWarnings([]) // Phần A – Đợt 3: không hiện cảnh báo năng lực của lệnh mở trước
    // Đợt gộp: đọc ngưỡng N để báo ngay trong hộp khi các mốc cần sắt cách quá xa. BE cũ chưa trả
    // field này thì dùng 5 (mặc định); đọc lỗi thì giữ nguyên giá trị trước (xem mergeWindowDays).
    if (pi.isMerged) {
      getCuttingDefaults()
        .then((d) => setMergeWindowDays(d.solverMergeWindowDays ?? DEFAULT_MERGE_WINDOW_DAYS))
        .catch(() => { /* không chặn việc sửa hạn; BE vẫn kiểm khi lưu */ })
    }
    setExpandedFrame(Object.fromEntries(items.map((item: any, idx: number) => [
      idx, hasStage(item, 'FRAME_PHOI') || hasStage(item, 'FRAME_HAN') || hasStage(item, 'FRAME_SON'),
    ])))
  }

  // Phôi/Hàn/Sơn (2026-09-09, đơn giản hoá lại 2026-09-11 lần 2) - 3 mốc kế hoạch RIÊNG, mỗi cái
  // chỉ 1 deadline như WEAVING/PACKAGING, không còn khái niệm "khoảng"/ràng buộc nằm trong khung
  // cha (xem doc comment schema.prisma ProdItemStageType).
  const SUB_STAGE_DEFS = [
    { stageType: 'FRAME_PHOI' as const, field: 'PHOI' as const, label: 'Phôi' },
    { stageType: 'FRAME_HAN'  as const, field: 'HAN'  as const, label: 'Hàn' },
    { stageType: 'FRAME_SON'  as const, field: 'SON'  as const, label: 'Sơn' },
  ]

  // Field chỉ mang giá trị "ước tính" map sẵn để tham khảo (editEstimated) và người dùng
  // chưa thật sự đụng vào (editTouched) thì KHÔNG được gửi lên — tránh biến ước tính thành
  // ngày chính thức chỉ vì bấm Lưu mà không sửa gì (xem openPIEdit).
  const isCommittable = (idx: number, field: EditField) =>
    !editEstimated[idx]?.[field] || editTouched.has(`${idx}:${field}`)

  // Luật cứng đợt gộp (Sếp chốt 2026-10-24): mốc cần sắt (Mua VT khung & đan, chưa có thì Khung cơ khí) của các
  // SKU nằm trong khung N ngày tính cả hai đầu (chênh tối đa N-1, vd ngày 1 gộp được ngày 3, không gộp ngày 4). Chỉ tính các ô SẼ ĐƯỢC LƯU (isCommittable): ô còn là "ước tính" chưa
  // đụng tới không gửi lên nên BE coi như trống - tính cả chúng thì FE chặn mà BE không hề thấy vi phạm.
  // PI thường không kiểm; chưa biết N (mergeWindowDays null) thì để BE kiểm khi lưu.
  const steelNeedError = (() => {
    if (!editingPI?.isMerged || mergeWindowDays == null) return null
    const items: any[] = Array.isArray(editingPI.items) ? editingPI.items : []
    const entries = items.map((item, idx) => {
      const vals = editValues.items[idx]
      const committed = (field: 'materialDeadline' | 'FRAME') => (vals && isCommittable(idx, field) ? vals[field] : '')
      return {
        code: item.productVariant?.mfgProduct?.factoryCode ?? '—',
        date: steelNeedDate(committed('materialDeadline'), committed('FRAME')),
      }
    })
    return steelNeedSpanMessage(steelNeedSpan(entries), mergeWindowDays)
  })()

  // Phần A – Đợt 9 phần 2: dựng payload từng dòng SẼ GỬI - dùng chung cho Lưu và cho việc kiểm thứ tự mốc ngược (Q9-2) ngay trên form.
  type StageOut = { stageType: 'FRAME' | 'WEAVING' | 'TRANSFER_CHECK' | 'PACKAGING' | 'FRAME_PHOI' | 'FRAME_HAN' | 'FRAME_SON' | 'PHOI_START' | 'PACKAGING_START' | 'ASSEMBLY_START' | 'ASSEMBLY_DONE' | 'OUTSOURCE_FRAME'; deadline: string }
  type ItemOut = { itemId: string; materialDeadline?: string; finishedMaterialDeadline?: string; deliveryDeadline?: string; stages?: StageOut[] }
  const buildItemsOut = (): { idx: number; out: ItemOut; sent: DeadlineValues; delivery: string | null }[] => {
    if (!editingPI) return []
    const items: any[] = Array.isArray(editingPI.items) ? editingPI.items : []
    return items.flatMap((item, idx) => {
      const vals = editValues.items[idx]
      if (!vals) return []
      // Phần A – Đợt 9 (YC2): dòng Kết thúc / đang chờ Sếp duyệt lại / đã bắt đầu sản xuất (Đợt 9 phần 2, Q9-3) bị khoá, không gửi.
      const lockState = itemDeadlineState(item)
      if (lockState === 'ENDED' || lockState === 'PENDING' || lockState === 'STARTED') return []
      const out: ItemOut = { itemId: String(item.id) }
      const sent: DeadlineValues = {}
      const iso = (d: string) => new Date(d).toISOString()
      const savedDelivery = toDayKey(item.deliveryDeadline) ?? toDayKey(editingPI.deadline) ?? null
      let delivery = savedDelivery
      const putTop = (field: 'materialDeadline' | 'finishedMaterialDeadline') => { out[field] = iso(vals[field]); sent[field] = vals[field] }
      const putStage = (field: EditField, stageType: StageOut['stageType']) => {
        out.stages = [...(out.stages ?? []), { stageType, deadline: iso(vals[field]) }]
        sent[FORM_FIELD_KEY[field as DeadlineFormField]] = vals[field]
      }
      if (lockState === 'APPROVED') {
        // Dòng Sếp đã duyệt: CHỈ gửi ô KHSX đã sửa HOẶC ô tự dời (Đợt 9 phần 2) mà khác giá trị đã lưu (không gửi Bắt đầu Phôi / Bắt đầu đóng gói
        // đang là đề xuất - tránh tự tạo yêu cầu chờ Sếp), KHÔNG gửi hạn giao.
        const changed = (field: EditField, savedDay: string | null) =>
          !!vals[field] && (editTouched.has(`${idx}:${field}`) || editAuto[`${idx}:${field}`] !== undefined) && vals[field] !== (savedDay ?? '')
        if (changed('materialDeadline', toDayKey(item.materialDeadline))) putTop('materialDeadline')
        if (changed('finishedMaterialDeadline', toDayKey(item.finishedMaterialDeadline))) putTop('finishedMaterialDeadline')
        for (const [field, stageType] of APPROVED_STAGE_FIELDS) {
          if (changed(field, savedStageDay(item, stageType))) putStage(field, stageType)
        }
        if (!out.materialDeadline && !out.finishedMaterialDeadline && !out.stages) return []
        return [{ idx, out, sent, delivery }]
      }
      if (vals.materialDeadline && isCommittable(idx, 'materialDeadline')) putTop('materialDeadline')
      if (vals.finishedMaterialDeadline && isCommittable(idx, 'finishedMaterialDeadline')) putTop('finishedMaterialDeadline')
      if (vals.deliveryDeadline && isCommittable(idx, 'deliveryDeadline')) { out.deliveryDeadline = iso(vals.deliveryDeadline); delivery = vals.deliveryDeadline }
      for (const field of ['FRAME', 'WEAVING', 'ASSEMBLY_START', 'ASSEMBLY_DONE', 'OUTSOURCE_FRAME', 'TRANSFER_CHECK', 'PACKAGING'] as const) {
        if (vals[field] && isCommittable(idx, field)) putStage(field, field)
      }
      // Phần A – Đợt 3 (V4-4): Bắt đầu Phôi (M2) và Bắt đầu đóng gói (M4) LUÔN được lưu khi bấm Lưu, kể cả đang là đề xuất.
      for (const field of ['PHOI_START', 'PACKAGING_START'] as const) {
        if (vals[field]) putStage(field, field)
      }
      for (const { stageType, field } of SUB_STAGE_DEFS) {
        if (vals[field] && isCommittable(idx, field)) putStage(field, stageType)
      }
      if (!out.materialDeadline && !out.finishedMaterialDeadline && !out.deliveryDeadline && !out.stages) return []
      return [{ idx, out, sent, delivery }]
    })
  }

  // Phần A – Đợt 9 phần 2 (Q9-2 = B): thứ tự mốc ngược -> KHÔNG cho lưu dòng đó. idx -> các câu lỗi của dòng (chỉ dòng sẽ gửi và có đổi thật).
  const orderErrorsByRow: Record<number, string[]> = {}
  if (editingPI) {
    const srcItems: any[] = Array.isArray(editingPI.items) ? editingPI.items : []
    for (const { idx, sent, delivery } of buildItemsOut()) {
      const saved: DeadlineValues = {}
      const sf = savedFormValues(srcItems[idx])
      for (const f of DEADLINE_FORM_FIELDS) saved[FORM_FIELD_KEY[f]] = sf[f]
      const errs = projectedOrderErrors(saved, sent, delivery)
      if (errs.length > 0) orderErrorsByRow[idx] = errs
    }
  }
  const hasOrderError = Object.keys(orderErrorsByRow).length > 0
  const saveBlockedReason = steelNeedError ?? (hasOrderError ? 'Có dòng thứ tự mốc ngược - sửa lại mới lưu được.' : null)

  const handleSavePI = async () => {
    if (!editingPI || !editValues.deadline) return
    if (steelNeedError) { setEditError(steelNeedError); return }
    if (hasOrderError) return
    setEditError('')

    setSavingPI(true)
    try {
      const srcItems: any[] = Array.isArray(editingPI.items) ? editingPI.items : []
      // Phần A – Đợt 9: có dòng đã duyệt / đang chờ / Kết thúc / đã bắt đầu sản xuất thì KHÔNG gửi hạn PI (hạn giao của dòng đã duyệt không sửa được; BE bỏ qua).
      const hasLockedItem = srcItems.some((it) => itemDeadlineState(it) !== 'FREE')
      const itemDls = editValues.items
        .map((it, idx) => itemDeadlineState(srcItems[idx]) === 'FREE' && it.deliveryDeadline && isCommittable(idx, 'deliveryDeadline') ? new Date(it.deliveryDeadline) : null)
        .filter(Boolean) as Date[]
      // Hạn của cả PI = hạn giao SỚM NHẤT (2026-10-09, cùng quy ước piDisplayDeadline) - trước lấy muộn nhất.
      const piDeadlineComputed = itemDls.length > 0
        ? itemDls.reduce((min, d) => d < min ? d : min, itemDls[0])
        : new Date(editValues.deadline)

      // MỘT lời gọi lưu cả hạn PI + mọi SKU trong cùng giao dịch (2026-10-24): luật mốc cần sắt chỉ
      // kiểm được trên toàn bộ mốc sau khi sửa, lưu lẻ từng SKU thì trạng thái giữa chừng luôn vi
      // phạm; BE vi phạm -> 400 và không lưu gì (câu báo lỗi hiện ngay trong hộp, xem catch).
      const itemsOut = buildItemsOut().map((r) => r.out)
      // Chỉ còn dòng bị khoá / không sửa gì -> khỏi gọi BE.
      if (itemsOut.length === 0 && hasLockedItem) {
        setEditingPI(null)
        setSaveNotice({ message: 'Không có mốc nào thay đổi.', warnings: [], tone: 'green' })
        return
      }
      const { deadlineSave } = await api.updateProductionInvoiceItemsDeadlines(editingPI.id, {
        deadline: hasLockedItem ? undefined : piDeadlineComputed.toISOString(),
        items: itemsOut,
      })

      // Phần A – Đợt 9: "Đã lưu N SKU. M SKU đã gửi Sếp duyệt lại." + cảnh báo thứ tự mốc (vàng, không chặn).
      setSaveNotice(summarizeSave(deadlineSave))
      refetch()
      setEditingPI(null)
    } catch (e: any) {
      // Hiện ngay trong hộp (không alert): hộp còn mở để người dùng dời mốc rồi bấm Lưu lại.
      setEditError(errMsg(e, 'Lỗi lưu thời hạn'))
    } finally {
      setSavingPI(false)
    }
  }

  // Phần A – Đợt 9 (YC2): tải Excel kế hoạch (BE dựng). Blob không bị interceptor bóc `{data}` (không có thuộc tính `data`).
  const handleDownloadPlan = async () => {
    setDownloadingPlan(true)
    try {
      const blob = await downloadDeadlinePlan('all')
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = planFileName()
      document.body.appendChild(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch {
      // Lỗi trả về dạng blob nên không đọc được câu của BE - nói chung chung.
      alert('Không tải được Excel kế hoạch. Thử lại; nếu vẫn lỗi, kiểm tra tài khoản có quyền Kế hoạch sản xuất.')
    } finally {
      setDownloadingPlan(false)
    }
  }
  const handlePickPlanFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    e.target.value = '' // chọn lại cùng file vẫn kích hoạt
    if (!f) return
    if (!/\.xlsx$/i.test(f.name)) { alert('Chỉ nhận file Excel .xlsx (tải từ nút "Tải Excel kế hoạch").'); return }
    setImportFile(f)
  }
  const handlePickSignedPlan = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    if (!/\.xlsx$/i.test(f.name)) { alert('Chỉ nhận file Excel .xlsx (file Kế hoạch SX đã ký).'); return }
    setSignedPlanFile(f)
  }
  // KHSX huỷ yêu cầu đổi mốc đang chờ Sếp (đã xác nhận ở hộp riêng) - dòng sửa lại được ngay.
  const handleCancelRequest = async () => {
    if (!cancelReqTarget) return
    const { requestId } = cancelReqTarget
    setCancellingReq(true)
    try {
      await cancelDeadlineChangeRequest(requestId)
      // editingPI là bản chụp lúc mở hộp -> gỡ nhãn chờ ngay trong bản chụp để các ô mở khoá; danh sách tải lại ở nền.
      setEditingPI((prev: any) => prev ? { ...prev, items: (prev.items ?? []).map((it: any) => it.pendingDeadlineChange?.requestId === requestId ? { ...it, pendingDeadlineChange: null } : it) } : prev)
      setEditError('')
      refetch()
    } catch (e: any) {
      setEditError(errMsg(e, 'Lỗi huỷ yêu cầu'))
    } finally {
      setCancellingReq(false)
      setCancelReqTarget(null)
    }
  }

  // Phần A – Đợt 3 (YC10): cảnh báo năng lực CHỈ để báo, không chặn Lưu/Gửi. Gọi BE sau ~600 ms từ lần đổi cuối; lỗi gọi -> im lặng.
  const [editCapWarnings, setEditCapWarnings] = useState<CapacityWarning[]>([])
  const editCapKey = editingPI ? JSON.stringify(editValues.items) : ''
  useEffect(() => {
    if (!editingPI) return
    const srcItems: any[] = Array.isArray(editingPI.items) ? editingPI.items : []
    const payload: CapacityCheckItemInput[] = srcItems.flatMap((item, idx) => {
      const v = editValues.items[idx]
      if (!v) return []
      const stages: CapacityCheckItemInput['stages'] = {}
      const put = (k: keyof NonNullable<CapacityCheckItemInput['stages']>, d: string) => { if (d) stages[k] = d }
      put('PHOI_START', v.PHOI_START); put('FRAME_PHOI', v.PHOI); put('FRAME_HAN', v.HAN); put('FRAME_SON', v.SON)
      put('WEAVING', v.WEAVING); put('TRANSFER_CHECK', v.TRANSFER_CHECK); put('PACKAGING_START', v.PACKAGING_START); put('PACKAGING', v.PACKAGING)
      return [{ itemId: String(item.id), stages }]
    })
    if (payload.length === 0) return
    let alive = true
    const t = setTimeout(() => {
      checkCapacity(payload).then((r) => { if (alive) setEditCapWarnings(r.warnings ?? []) }).catch(() => { if (alive) setEditCapWarnings([]) })
    }, 600)
    return () => { alive = false; clearTimeout(t) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editingPI, editCapKey])

  // Hộp QLSX: thử xưởng + kho đang chọn của từng SKU (chưa gửi) - cũng chỉ cảnh báo.
  const [qlsxCapWarnings, setQlsxCapWarnings] = useState<CapacityWarning[]>([])
  const qlsxCapKey = qlsxTarget ? JSON.stringify([qlsxTarget.id, qlsxWorkshopId, qlsxWarehouseByItemId]) : ''
  useEffect(() => {
    if (!qlsxTarget || !qlsxWorkshopId) return
    const payload: CapacityCheckItemInput[] = (qlsxTarget.items ?? [])
      .filter((it: any) => it.prodApproval?.status === 'WAITING_QLSX')
      .map((it: any) => ({ itemId: String(it.id), workshopId: qlsxWorkshopId, warehouseCode: qlsxWarehouseByItemId[String(it.id)] || null }))
    if (payload.length === 0) return
    let alive = true
    const t = setTimeout(() => {
      checkCapacity(payload).then((r) => { if (alive) setQlsxCapWarnings(r.warnings ?? []) }).catch(() => { if (alive) setQlsxCapWarnings([]) })
    }, 600)
    return () => { alive = false; clearTimeout(t) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qlsxTarget, qlsxCapKey])

  if (isLoading) return <LoadingState />
  if (error || !pis) return <LoadErrorState error={error ?? 'Không rõ nguyên nhân'} onRetry={refetch} />

  // Lệnh cần nhập lại bảng cắt (26/12/2026): ở danh sách thì đứng ngay dưới tên màn, trên mọi tab vì lệnh đã chạy nằm ở "Đang chạy" và
  // Giám đốc / QLSX không có tab đó. Đang mở 1 lệnh thì chỉ hiện của lệnh đó, trên cùng.
  const openPi = (isBoss || isQlsx) ? viewingApprovalGroup?.pi : viewingPI
  const reimportNotices = (() => {
    const flagged = (openPi ? [openPi] : (Array.isArray(pis) ? pis : []))
      .filter((p) => p.cutReimport && p.status !== 'CANCELLED' && !(isQlsx && !isBoss && p.canManage === false))
    if (flagged.length === 0) return null
    const shown = allReimports ? flagged : flagged.slice(0, REIMPORT_SHOWN)
    const hidden = flagged.length - shown.length
    return (
      <div style={{ display:'flex', flexDirection:'column', gap:8, marginBottom:14 }}>
        {shown.map((p) => (
          <CutReimportNotice
            key={p.id}
            code={p.displayCode || p.code}
            cutReimport={p.cutReimport}
            focusProps={focusAttr('PRODUCTION_INVOICE', p.id)}
          />
        ))}
        {hidden > 0 && (
          <button onClick={() => setAllReimports(true)} style={{ ...buttonStyle('secondary', isMobile ? 'lg' : 'sm'), alignSelf: isMobile ? 'stretch' : 'flex-start' }}>
            Xem thêm {hidden} lệnh
          </button>
        )}
      </div>
    )
  })()

  return (
    <div>

      {/* Phần A – Đợt 9 (YC2): kết quả lần Lưu / Xác nhận Excel gần nhất - đóng bằng nút X. */}
      {saveNotice && (
        <div role="status" style={{ display:'flex', alignItems:'flex-start', gap:8, marginBottom:14, padding:'10px 14px', borderRadius:8, fontSize:13,
          background: TONE_STYLE[saveNotice.tone].background, color: TONE_STYLE[saveNotice.tone].color }}>
          {saveNotice.tone === 'green' ? <CheckCircle2 size={16} style={{ flexShrink:0, marginTop:1 }}/> : <AlertTriangle size={16} style={{ flexShrink:0, marginTop:1 }}/>}
          <div style={{ flex:1, minWidth:0, overflowWrap:'anywhere' }}>
            <b>{saveNotice.message}</b>
            {saveNotice.warnings.length > 0 && (
              <div style={{ marginTop:4, fontSize:12, color:'var(--fg-b45309)' }}>
                <div style={{ fontWeight:700 }}>Cảnh báo (không chặn):</div>
                {saveNotice.warnings.slice(0, 10).map((w) => <div key={w}>{w}</div>)}
                {saveNotice.warnings.length > 10 && <div>… và {saveNotice.warnings.length - 10} cảnh báo khác</div>}
              </div>
            )}
          </div>
          <button onClick={() => setSaveNotice(null)} aria-label="Đóng thông báo" style={{ padding:2, background:'transparent', border:'none', cursor:'pointer', flexShrink:0 }}>
            <X size={15} color="currentColor"/>
          </button>
        </div>
      )}

      {openPi && reimportNotices}

      {isBoss || isQlsx ? (
        viewingApprovalGroup ? (
          /* ── CHI TIẾT 1 PI (Boss/QLSX, 2026-08-24) — bấm vào PI ở danh sách mới sang đây,
              danh sách SKU + 2 nút Duyệt/Từ chối (hoặc Chọn kho/Từ chối) đều nằm trong này ── */
          (() => {
            const { pi, items } = viewingApprovalGroup as { pi: any; items: any[] }
            const piDeadline = new Date(pi.deadline)
            const busy = approvingKey === String(pi.id)
            // 13/11/2026: lệnh đang chờ KHSX kiểm lại phương án cắt (vừa đổi xưởng) thì Sếp chưa duyệt được - Từ chối vẫn dùng được. BE cũng chặn 409.
            const recheckBlocked = !!pi.cuttingRecheckRequired
            // 10/12/2026 (chốt lại ý 5a của 08/12): KHSX bấm Đã kiểm như BE đang chạy (route cutting-recheck/confirm chỉ KHSX + Admin).
            const recheckReason = 'Lệnh vừa đổi xưởng - chờ KHSX kiểm lại phương án cắt'
            return (
              <div>
                {/* Back */}
                <button onClick={() => setViewingApprovalPiId(null)}
                  style={{ display:'inline-flex', alignItems:'center', gap:5, padding:'6px 12px', marginBottom:20, background:'var(--surface)', border:'1px solid var(--border)', borderRadius:6, fontSize:13, cursor:'pointer', color:'var(--text2)', fontWeight:500 }}>
                  <ChevronLeft size={15}/> Danh sách lệnh
                </button>

                {/* PI header + 2 nút thao tác cho CẢ khối */}
                <div style={{ display:'flex', alignItems:'center', gap: isMobile ? 10 : 16, marginBottom:20, padding: isMobile ? '12px 14px' : '14px 18px', background:'var(--surface)', border:'1px solid var(--border)', borderRadius:'var(--radius-lg)', flexWrap:'wrap' }}>
                  <div style={{ minWidth:0 }}>
                    <div style={{ display:'flex', alignItems:'center', gap:8, flexWrap:'wrap' }}>
                      <LenhCode pi={pi} size={18} />
                      {recheckBlocked && <RecheckBadge />}
                      {pi.cutReimport && <CutReimportBadge />}
                    </div>
                    {/* Sếp đã có dòng lý do dưới nút Duyệt; QLSX thì nói rõ đang chờ ai (câu "vào Tối ưu cắt sắt…" là việc của KHSX). */}
                    {recheckBlocked && !isBoss && (
                      <div style={{ fontSize:11.5, color:'var(--fg-c2410c)', marginTop:3 }}>Chờ KHSX kiểm lại phương án cắt - tới lúc đó Giám đốc chưa duyệt được</div>
                    )}
                    {pi.isMerged && (
                      <div style={{ fontSize:11, fontWeight:700, color:'var(--text2)', marginTop:3 }}>
                        ĐỢT GỘP · {items.length} SKU
                      </div>
                    )}
                  </div>
                  {/* Phần A – Đợt 2: xưởng cơ khí của lệnh (mọi SKU cùng 1 xưởng) */}
                  {(() => {
                    const ws = (Array.isArray(pi.items) ? pi.items : []).find((it: any) => it.workshop)?.workshop
                    return ws ? (
                      <div style={{ display:'flex', alignItems:'center', gap:6, flexWrap:'wrap' }}>
                        <Factory size={14} color="var(--fg-1d4ed8)"/>
                        <span style={{ fontSize:13, color:'var(--text3)' }}>Xưởng:</span>
                        <span style={{ fontWeight:700, fontSize:14 }}>{ws.name}</span>
                      </div>
                    ) : null
                  })()}
                  {!isMobile && <div style={{ width:1, height:36, background:'var(--border)' }} />}
                  <div style={{ display:'flex', alignItems:'center', gap:6, flexWrap:'wrap' }}>
                    <CalendarClock size={14} color={overdueDays(piDeadline) > 0 ? 'var(--red)' : 'var(--text3)'}/>
                    <span style={{ fontSize:13, color:'var(--text3)' }}>Hạn hoàn thành:</span>
                    <PiDeadlineText pi={pi} style={{ fontWeight:700, fontSize:15, color: overdueDays(piDeadline) > 0 ? 'var(--red)' : undefined }} />
                    {overdueDays(piDeadline) > 0 && <OverdueBadge days={overdueDays(piDeadline)} />}
                  </div>
                  {!isMobile && <div style={{ flex:1 }} />}
                  <div style={{ display:'flex', gap:8, flexWrap:'wrap' }}>
                    {isBoss ? (
                      <>
                        <button onClick={() => setApproveTarget(pi)} disabled={busy || recheckBlocked} title={recheckBlocked ? recheckReason : undefined}
                          style={{ display:'inline-flex', alignItems:'center', gap:6, minHeight:40, padding:'0 18px', background:ACCENT_SOLID, border:'none', borderRadius:8, fontSize:13, fontWeight:600, cursor: busy || recheckBlocked ? 'not-allowed' : 'pointer', color:'#fff', opacity: busy || recheckBlocked ? 0.5 : 1 }}>
                          <ThumbsUp size={13}/> {busy ? 'Đang duyệt...' : pi.isMerged ? `Duyệt cả đợt (${items.length} SKU)` : 'Duyệt'}
                        </button>
                        <button onClick={() => { setRejectTarget(pi); setRejectReason(''); setRejectAsKhsxReturn(false) }} disabled={busy}
                          style={{ display:'inline-flex', alignItems:'center', gap:6, minHeight:40, padding:'0 18px', background:'transparent', border:'1px solid var(--fg-c62828)', borderRadius:8, fontSize:13, fontWeight:600, cursor: busy ? 'not-allowed' : 'pointer', color:'var(--fg-c62828)', opacity: busy ? 0.5 : 1 }}>
                          <ThumbsDown size={13}/> {pi.isMerged ? 'Từ chối cả đợt' : 'Từ chối'}
                        </button>
                        {recheckBlocked && (
                          <div style={{ flexBasis:'100%', fontSize:12, color:'var(--fg-b45309)' }}>{recheckReason}</div>
                        )}
                      </>
                    ) : pi.canManage === false ? (
                      // Lệnh xưởng khác (vd Phước An sơn nhờ ở Phú An): chỉ xem, BE cũng chặn thao tác.
                      <span title="Lệnh của xưởng khác - bạn chỉ xem được" style={{ display:'inline-flex', alignItems:'center', gap:5, padding:'8px 16px', background:'var(--surface2)', border:'1px solid var(--border)', borderRadius:6, fontSize:13, fontWeight:600, color:'var(--text3)' }}>
                        <Eye size={13}/> Chỉ xem
                      </span>
                    ) : (
                      <>
                        <button onClick={() => {
                          setQlsxTarget(pi); setQlsxWarehouseByItemId({})
                          // Phần A – Đợt 2: gửi một phần trước đó thì chọn sẵn xưởng đã có (mọi SKU cùng 1 xưởng).
                          setQlsxWorkshopId((Array.isArray(pi.items) ? pi.items : []).find((it: any) => it.workshop)?.workshop?.id ?? '')
                        }}
                          style={{ display:'inline-flex', alignItems:'center', gap:5, padding:'8px 16px', background:ACCENT_SOLID, border:'none', borderRadius:6, fontSize:13, fontWeight:600, cursor:'pointer', color:'#fff' }}>
                          <Warehouse size={13}/> Chọn kho & xưởng{items.length > 1 ? ` (${items.length} SKU)` : ''}
                        </button>
                        <button onClick={() => { setRejectTarget(pi); setRejectReason(''); setRejectAsKhsxReturn(false) }}
                          style={{ display:'inline-flex', alignItems:'center', gap:5, padding:'8px 16px', background:'transparent', border:'1px solid var(--fg-fca5a5)', borderRadius:6, fontSize:13, fontWeight:600, cursor:'pointer', color:'var(--fg-b91c1c)' }}>
                          <ThumbsDown size={13}/> Từ chối{items.length > 1 ? ` (${items.length} SKU)` : ''}
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {solverOverrideNote(pi)}
                <CuttingPlanNote key={pi.cuttingPlan?.proposalId} plan={pi.cuttingPlan} isMobile={isMobile} machine={pi.solverMachine} />
                {isBoss && <ApprovalBlocks piId={pi.id} itemIds={items.map((it) => it.id)} />}

                {/* Danh sách SKU trong PI */}
                <div style={{ border:'1px solid var(--border)', borderRadius:'var(--radius-lg)', overflowX:'auto', overflowY:'hidden' }}>
                  {!isMobile && <div style={{ display:'grid', gridTemplateColumns:APPROVAL_COLS, minWidth:APPROVAL_MIN_W, alignItems:'center', padding:'10px 18px', background:'var(--surface2)', borderBottom:'1px solid var(--border)' }}>
                    <span style={{ fontSize:11, fontWeight:700, color:'var(--text3)', textTransform:'uppercase', letterSpacing:'0.5px' }}>PO</span>
                    <span style={{ fontSize:11, fontWeight:700, color:'var(--text3)', textTransform:'uppercase', letterSpacing:'0.5px' }}>SKU</span>
                    {HEADER_DATE_COLS.map(({ label, hint }) => (
                      <span key={label} title={hint} style={{ fontSize:11, fontWeight:700, color:'var(--text3)', textAlign:'center', textTransform:'uppercase', letterSpacing:'0.5px' }}>{label}</span>
                    ))}
                    <span style={{ fontSize:11, fontWeight:700, color:'var(--fg-1d4ed8)', textAlign:'center', textTransform:'uppercase', letterSpacing:'0.5px' }}>Hạn giao</span>
                  </div>}
                  {items.map((item: any, idx: number) => {
                    const code = item.productVariant?.mfgProduct?.factoryCode ?? '—'
                    const name = item.productVariant?.mfgProduct?.name ?? ''
                    const color = item.productVariant?.colorCode
                    const qty  = item.quantity
                    const isLast = idx === items.length - 1
                    const iFrame  = Array.isArray(item.stages) ? item.stages.find((s: any) => s.stageType === 'FRAME')     : null
                    const iWeav = Array.isArray(item.stages) ? item.stages.find((s: any) => s.stageType === 'WEAVING') : null
                    const iPackaging  = Array.isArray(item.stages) ? item.stages.find((s: any) => s.stageType === 'PACKAGING')     : null
                    const fb = proposeFor(item, piDeadline, tlCtx)
                    const iMat      = item.materialDeadline ? new Date(item.materialDeadline) : fb('materialDeadline')
                    const iFrameDate  = iFrame  ? new Date(iFrame.deadline)  : fb('FRAME')
                    const iWeavDate = iWeav ? new Date(iWeav.deadline) : fb('WEAVING')
                    const iPackagingDate  = iPackaging  ? new Date(iPackaging.deadline)  : fb('PACKAGING')
                    const iPkgStartDate = stageDateOr(item, 'PACKAGING_START', fb)
                    const iFinished = finishedFor(item, iPkgStartDate)
                    // Mốc đã qua: chữ đỏ + "đã qua" (mốc đề xuất: "đề xuất · đã qua") - lệnh chưa duyệt mà mốc đã qua là cần
                    // xử lý gấp hoặc sửa thời hạn. Ô hạn vật tư có thêm dòng "từ dd/mm" (material=true).
                    const dc = (d: Date, own: boolean, i: number, material = false) => {
                      const past = overdueDays(d) > 0
                      return (
                        <div style={dateCell}>
                          {mobileLabel(i)}
                          <div style={{ fontSize: isMobile ? 12 : 13, fontWeight: own || past ? 700 : 400, color: past ? 'var(--red)' : own ? 'var(--text)' : 'var(--text3)' }}>{format(d, 'dd/MM/yyyy')}</div>
                          <div style={dateSub}>
                            {material && arrivalLine(d, i === 3)}
                            {(!own || past) && <div style={{ fontSize:10, color: past ? 'var(--red)' : 'var(--text3)' }}>{!own ? 'đề xuất' : ''}{!own && past ? ' · ' : ''}{past ? 'đã qua' : ''}</div>}
                          </div>
                        </div>
                      )
                    }
                    const iDelivery = item.deliveryDeadline ? new Date(item.deliveryDeadline) : null
                    const deliveryPast = overdueDays(iDelivery ?? piDeadline) > 0
                    return (
                      <div key={item.id ?? idx} style={{ ...(isMobile ? { padding:'12px 14px' } : { display:'grid', gridTemplateColumns:APPROVAL_COLS, minWidth:APPROVAL_MIN_W, padding:'12px 18px', alignItems:'center' }), borderBottom: isLast ? 'none' : '1px solid var(--border)' }}>
                        <span style={{ fontWeight:700, fontSize:13, color:'var(--fg-0369a1)', display: isMobile ? 'block' : undefined, marginBottom: isMobile ? 4 : undefined }}>
                          {item.salesOrderCode ?? getDisplayCode(pi)}
                        </span>
                        <div>
                          <div style={{ display:'flex', alignItems:'center', gap:8, flexWrap:'wrap' }}>
                            <span style={{ fontWeight:700, fontSize:14 }}>{code}</span>
                            {item.status && <StatusBadge status={item.status as SalesOrderStatus} />}
                          </div>
                          {/* Tên trùng y mã (thường gặp) thì khỏi in 2 lần */}
                          {name && name.trim().toLowerCase() !== String(code).trim().toLowerCase() && <div style={{ fontSize:13, color:'var(--text2)', marginTop:3 }}>{name}</div>}
                          <div style={{ marginTop:3 }}><ContainerLoadHint containerLoad={item.containerLoad} qty={qty} /></div>
                          {item.lsxCode && (
                            <div style={{ marginTop:4 }}><span style={{ fontSize:12, fontWeight:700, color:'var(--fg-1d4ed8)', background:'var(--bg-dbeafe)', padding:'2px 8px', borderRadius:10, wordBreak:'break-word' }} title="Số lệnh sản xuất của nhà máy">LSX {item.lsxCode}</span></div>
                          )}
                          {(item.wireMaterial || item.cushionMaterial) && (
                            <div style={{ display:'flex', gap:6, flexWrap:'wrap', marginTop:4 }}><MaterialChoiceTags wire={item.wireMaterial} cushion={item.cushionMaterial} /></div>
                          )}
                          {item.customerName && (
                            <div style={{ display:'flex', alignItems:'center', gap:4, fontSize:12, color:'var(--text3)', marginTop:3 }}>
                              <User size={11} />
                              {item.customerName}
                            </div>
                          )}
                          <div style={{ display:'flex', gap:6, marginTop:5, flexWrap:'wrap' }}>
                            {qty != null && <span style={{ fontSize:11, color:'var(--text3)', background:'var(--surface2)', padding:'2px 8px', borderRadius:10 }}>×{qty.toLocaleString('vi-VN')}</span>}
                            {color && <span style={{ fontSize:11, color:'var(--text3)', background:'var(--surface2)', padding:'2px 8px', borderRadius:10 }}>{color}</span>}
                            {item.prodApproval?.warehouseName && (
                              <span style={{ display:'inline-flex', alignItems:'center', gap:3, fontSize:11, color:'var(--fg-0369a1)', background:'var(--bg-e0f2fe)', padding:'2px 8px', borderRadius:10 }}>
                                <Warehouse size={10}/> {item.prodApproval.warehouseName}
                              </span>
                            )}
                          </div>
                        </div>
                        <div style={dateStrip}>
                        {dc(iMat,      !!item.materialDeadline, 0, true)}
                        {dc(iFrameDate,  !!iFrame, 1)}
                        {dc(iWeavDate, !!iWeav, 2)}
                        {dc(iFinished, !!item.finishedMaterialDeadline, 3, true)}
                        {dc(iPackagingDate,  !!iPackaging, 4)}
                        <div style={dateCell}>
                          {mobileLabel(5)}
                          <div style={{ fontSize: isMobile ? 12 : 13, fontWeight:700, color: deliveryPast ? 'var(--red)' : iDelivery ? 'var(--fg-1d4ed8)' : 'var(--text3)' }}>
                            {format(iDelivery ?? piDeadline, 'dd/MM/yyyy')}
                          </div>
                          {(!iDelivery || deliveryPast) && (
                            <div style={{ ...dateSub, fontSize:10, color: deliveryPast ? 'var(--red)' : 'var(--text3)', fontWeight: deliveryPast ? 700 : 400 }}>
                              {deliveryPast ? `quá hạn ${overdueDays(iDelivery ?? piDeadline)} ngày` : 'từ PO'}
                            </div>
                          )}
                        </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            )
          })()
        ) : (
          /* ── DANH SÁCH PI (Boss/QLSX) — thu gọn, bấm vào để xem chi tiết + thao tác ── */
          <div>
            {embedded ? (
              <div style={{ display:'flex', justifyContent:'flex-end', alignItems:'center', gap:10, flexWrap:'wrap', marginBottom: isMobile ? 14 : 'var(--space-5)' }}>
                {(() => {
                  const late = piGroups.filter(({ pi }: { pi: any }) => overdueDays(new Date(pi.deadline)) > 0).length
                  return late > 0 ? <span style={{ marginRight:'auto', color:'var(--red)', fontWeight:700, fontSize:13 }}>⚠ {late} quá hạn</span> : null
                })()}
                {searchBox}
              </div>
            ) : (
              <BossPageHeader
                title={isBoss ? 'Duyệt lệnh sản xuất' : 'Xử lý lệnh sản xuất'}
                subtitle={<>
                  {piGroups.length} lệnh chờ {isBoss ? 'duyệt' : 'xử lý'}
                  {(() => {
                    const late = piGroups.filter(({ pi }: { pi: any }) => overdueDays(new Date(pi.deadline)) > 0).length
                    return late > 0 ? <> · <span style={{ color:'var(--red)', fontWeight:700 }}>⚠ {late} quá hạn</span></> : null
                  })()}
                </>}
                actions={isMobile ? undefined : searchBox}
              />
            )}
            {!embedded && isMobile && <div style={{ marginBottom:12 }}>{searchBox}</div>}
            {reimportNotices}

            <div style={{ border:'1px solid var(--border)', borderRadius:'var(--radius-lg)', overflow:'hidden', background:'var(--surface)' }}>
              {piGroups.length === 0 ? (embedded
                ? <AllClear>Không có lệnh chờ {isBoss ? 'duyệt' : 'xử lý'}</AllClear>
                : <div style={{ padding:40, textAlign:'center', color:'var(--text3)' }}>Không có lệnh chờ {isBoss ? 'duyệt' : 'xử lý'}</div>
              ) : piGroups.map(({ pi, items }: { pi: any; items: any[] }, i: number) => (
                <button key={pi.id} {...focusAttr('PRODUCTION_INVOICE', pi.id)} onClick={() => setViewingApprovalPiId(pi.id)}
                  style={{ display:'flex', alignItems:'center', gap: isMobile ? 8 : 14, padding: isMobile ? '12px' : '13px 16px', width:'100%', background:'var(--surface)', border:'none', borderBottom: i === piGroups.length - 1 ? 'none' : '1px solid var(--border)', cursor:'pointer', textAlign:'left' }}
                  onMouseEnter={e => { e.currentTarget.style.background = 'var(--surface2)' }}
                  onMouseLeave={e => { e.currentTarget.style.background = 'var(--surface)' }}>
                  <div style={{ minWidth:0 }}>
                    <LenhCode pi={pi} inline />
                    {/* Lệnh vừa đổi xưởng (kể cả lệnh CHƯA duyệt, từ 13/11/2026) -> KHSX vào Tối ưu cắt sắt bấm "Đã kiểm"; Sếp chưa duyệt được tới lúc đó.
                        Nhãn nằm nhóm trái cạnh mã lệnh (13/11/2026) để cột "Hạn hoàn thành" của mọi dòng thẳng hàng. */}
                    {pi.cuttingRecheckRequired && <RecheckBadge style={{ marginLeft:8 }} />}
                    {pi.cutReimport && <span style={{ marginLeft:8 }}><CutReimportBadge /></span>}
                    {pi.isMerged && (
                      <span style={{ marginLeft:8, fontSize:10, fontWeight:700, padding:'1px 7px', borderRadius:20, background:'var(--surface2)', color:'var(--text2)' }}>
                        ĐỢT GỘP
                      </span>
                    )}
                  </div>
                  <div style={{ flex:1 }} />
                  {(() => {
                    const late = overdueDays(new Date(pi.deadline))
                    return (
                      <div style={{ display:'flex', alignItems:'center', gap:5, justifyContent:'flex-end', flexWrap: isMobile ? 'nowrap' : 'wrap' }}>
                        {!isMobile && <CalendarClock size={13} color={late > 0 ? 'var(--red)' : 'var(--text3)'}/>}
                        {!isMobile && <span style={{ fontSize:12, color:'var(--text3)' }}>Hạn hoàn thành</span>}
                        <PiDeadlineText pi={pi} showCount={false} style={{ fontWeight:700, fontSize: isMobile ? 12 : 13, whiteSpace:'nowrap', color: late > 0 ? 'var(--red)' : isMobile ? 'var(--text2)' : 'var(--text)' }} />
                        {late > 0 && <OverdueBadge days={late} />}
                      </div>
                    )
                  })()}
                  {isQlsx && pi.canManage === false && (
                    <span title="Lệnh của xưởng khác - bạn chỉ xem được" style={{ fontSize:11, fontWeight:700, padding:'2px 8px', borderRadius:10, background:'var(--surface2)', color:'var(--text3)', whiteSpace:'nowrap' }}>
                      Chỉ xem
                    </span>
                  )}
                  <span style={{ fontSize:12, color:'var(--text2)', whiteSpace:'nowrap' }}>
                    {items.length} SKU
                  </span>
                  <ChevronRight size={16} color="var(--text3)"/>
                </button>
              ))}
            </div>

            {/* Phần A – Đợt 2: lệnh đã gửi Sếp - chờ duyệt, QLSX chỉ xem (từ 16/11/2026 chỉ KHSX đổi xưởng) */}
            {sentToBossList.length > 0 && (
              <div style={{ marginTop: isMobile ? 18 : 'var(--space-5)' }}>
                <h3 style={{ margin:'0 0 8px', fontSize:14, fontWeight:700, color:'var(--text)' }}>
                  Đã gửi Sếp — chờ duyệt <span style={{ fontWeight:500, color:'var(--text3)' }}>({sentToBossList.length})</span>
                </h3>
                <div style={{ border:'1px solid var(--border)', borderRadius:'var(--radius-lg)', overflow:'hidden' }}>
                  {sentToBossList.map((pi: any, i: number) => {
                    const ws = (Array.isArray(pi.items) ? pi.items : []).find((it: any) => it.workshop)?.workshop
                    return (
                      <div key={pi.id} {...focusAttr('PRODUCTION_INVOICE', pi.id)} style={{ display:'flex', alignItems:'center', flexWrap:'wrap', gap: isMobile ? 8 : 14, padding: isMobile ? '12px' : '13px 16px', background:'var(--surface)', borderBottom: i === sentToBossList.length - 1 ? 'none' : '1px solid var(--border)' }}>
                        <div style={{ minWidth:0, flex: isMobile ? '1 1 100%' : '1 1 200px' }}>
                          <LenhCode pi={pi} />
                          {pi.cuttingRecheckRequired && <div style={{ marginTop:3 }}><RecheckBadge /></div>}
                          {pi.cutReimport && <div style={{ marginTop:3 }}><CutReimportBadge /></div>}
                        </div>
                        <div style={{ display:'flex', alignItems:'center', gap:6, flexWrap:'wrap' }}>
                          <Factory size={13} color="var(--fg-1d4ed8)"/>
                          <span style={{ fontSize:12, color:'var(--text3)' }}>Xưởng:</span>
                          <span style={{ fontWeight:700, fontSize:13 }}>{ws?.name ?? 'Chưa có'}</span>
                        </div>
                        <div style={{ display:'flex', alignItems:'center', gap:5, flexWrap:'wrap' }}>
                          <CalendarClock size={13} color="var(--text3)"/>
                          {!isMobile && <span style={{ fontSize:12, color:'var(--text3)' }}>Hạn hoàn thành</span>}
                          <PiDeadlineText pi={pi} showCount={false} style={{ fontWeight:700, fontSize:13, color:'var(--text)' }} />
                        </div>
                        {pi.canManage === false && (
                          <span style={{ marginLeft: isMobile ? 0 : 'auto', fontSize:12.5, fontWeight:600, color:'var(--text3)' }}>Chỉ xem</span>
                        )}
                      </div>
                    )
                  })}
                </div>
              </div>
            )}
          </div>
        )
      ) : viewingPI ? (
        /* ── CHI TIẾT PI (KHSX) ─────────────────────────────────────────── */
        (() => {
          const pi = viewingPI
          const items = Array.isArray(pi.items) ? pi.items : []
          // Hạn hoàn thành = pi.deadline, đã là hạn giao SỚM NHẤT của các SKU (piDisplayDeadline,
          // 2026-10-09) - trước tự tính hạn MUỘN NHẤT ở đây nên lệch với thẻ ở danh sách.
          const computedDeadline = new Date(pi.deadline)
          const fmt = (d: Date) => format(d, 'dd/MM/yyyy')
          const canConfirmProd = pi.status !== 'PRODUCING' && pi.status !== 'DONE' && pi.status !== 'CANCELLED'
          // Còn SKU nào chưa gửi duyệt / bị từ chối (có thể gửi lại).
          // Luồng mới 08/12/2026: SKU còn kẹt "Chờ QLSX" (gửi theo luồng cũ) KHSX gửi thẳng Sếp được.
          const hasSendableItems = items.some((it: any) => !it.prodApproval || it.prodApproval.status === 'REJECTED' || it.prodApproval.status === 'WAITING_QLSX')
          // Trả lệnh về được khi MỌI SKU chưa tới Sếp (BE returnUnsentByPlanner cùng điều kiện).
          const allReturnable = items.length > 0 && items.every((it: any) => !it.prodApproval || it.prodApproval.status === 'REJECTED' || it.prodApproval.status === 'WAITING_QLSX')
          // Nhóm SKU theo PO gốc (item.salesOrderCode) - PI gộp chứa SKU của nhiều PO khác nhau,
          // PI cắt riêng chỉ có đúng 1 nhóm. Giữ thứ tự xuất hiện đầu tiên của mỗi PO.
          const poGroupsMap = new Map<string, any[]>()
          for (const it of items) {
            const key = it.salesOrderCode ?? '—'
            const arr = poGroupsMap.get(key)
            if (arr) arr.push(it); else poGroupsMap.set(key, [it])
          }
          const poGroups = Array.from(poGroupsMap.entries())
          // Review UI 12/11: thông tin chung của CẢ lệnh lên đầu lệnh thay vì lặp ở từng ô SKU.
          // - Trạng thái duyệt: mọi SKU cùng 1 trạng thái thì hiện 1 lần ở đầu (lệch nhau thì vẫn hiện riêng từng SKU).
          const approvalStatuses: (string | null)[] = items.map((it) => it.prodApproval?.status ?? null)
          const commonStatus: string | null = approvalStatuses.length > 0 && approvalStatuses.every((s) => s && s === approvalStatuses[0]) ? approvalStatuses[0] : null
          // - Xưởng: 1 lệnh = 1 xưởng; chỉ đưa lên đầu khi mọi SKU đã có cùng xưởng.
          const firstWs = items.find((it) => it.workshop)?.workshop ?? null
          const headerWorkshop = firstWs && items.every((it) => it.workshop && String(it.workshop.id) === String(firstWs.id)) ? firstWs : null
          // - Số LSX: lệnh 1 SKU thì mã lệnh to ở đầu CHÍNH LÀ số LSX -> nút sửa đặt cạnh mã, khỏi lặp chip "LSX …" ở ô SKU.
          const lsxInHeader = items.length === 1 && !!items[0].lsxCode && (pi.displayCode || pi.code) === items[0].lsxCode
          return (
            <div>
              {/* Back + actions */}
              <div style={{ display:'flex', alignItems:'center', gap:'8px 10px', marginBottom:20, flexWrap:'wrap' }}>
                <button onClick={() => setViewingPIId(null)}
                  style={{ display:'inline-flex', alignItems:'center', gap:5, padding:'6px 12px', background:'var(--surface)', border:'1px solid var(--border)', borderRadius:6, fontSize:13, cursor:'pointer', color:'var(--text2)', fontWeight:500 }}>
                  <ChevronLeft size={15}/> Danh sách lệnh
                </button>
                {!isMobile && <div style={{ flex:1 }} />}
                <button onClick={() => openPIEdit(pi)}
                  style={{ display:'inline-flex', alignItems:'center', gap:5, padding:'7px 14px', background:'var(--surface)', border:'1px solid var(--border)', borderRadius:6, fontSize:13, fontWeight:600, cursor:'pointer', color:'var(--text2)' }}>
                  <Pencil size={13}/> Sửa thời hạn
                </button>
                {canChangeWorkshop(user) && (() => {
                  const act = workshopChangeAction(itemApprovalStatuses(items), pi.hasMaterialIssue)
                  if (act === 'blocked') return <span style={{ fontSize:12, color:'var(--text3)' }}>{WORKSHOP_LOCKED_TEXT}</span>
                  if (act === 'none') return null
                  return (
                    <button onClick={() => setChangeWorkshopPi(pi)}
                      style={{ display:'inline-flex', alignItems:'center', gap:5, padding:'7px 14px', background:'var(--surface)', border:'1px solid var(--border)', borderRadius:6, fontSize:13, fontWeight:600, cursor:'pointer', color:'var(--text2)' }}>
                      <Factory size={13}/> Đổi xưởng
                    </button>
                  )
                })()}
                {/* Luồng mới 08/12/2026: lệnh chưa tới Sếp (phương án cắt không còn đúng, tạo nhầm) - KHSX trả về "Tối ưu cắt sắt" */}
                {canConfirmProd && allReturnable && (
                  <button onClick={() => { setRejectTarget(pi); setRejectReason(''); setRejectAsKhsxReturn(true) }}
                    style={{ display:'inline-flex', alignItems:'center', gap:5, padding:'7px 14px', background:'var(--surface)', border:'1px solid var(--fg-fecaca)', borderRadius:6, fontSize:13, fontWeight:600, cursor:'pointer', color:'var(--fg-b91c1c)' }}>
                    <Undo2 size={13}/> Trả lệnh về
                  </button>
                )}
                {canConfirmProd && hasSendableItems && (
                  <button onClick={() => { setConfirmProdTarget(pi); setKhsxWorkshopId(''); setKhsxWarehouseByItemId({}) }}
                    style={{ display:'inline-flex', alignItems:'center', gap:5, padding:'7px 14px', background:ACCENT_SOLID, border:'none', borderRadius:6, fontSize:13, fontWeight:600, cursor:'pointer', color:'#fff' }}>
                    <Play size={13}/> Gửi Sếp
                  </button>
                )}
              </div>

              {/* PI header info - review UI 12/11: trạng thái chung + xưởng + nút sửa số LSX (lệnh 1 SKU) lên đây, khỏi lặp ở ô SKU */}
              <div style={{ display:'flex', alignItems:'center', gap: isMobile ? 10 : 16, flexWrap:'wrap', marginBottom:20, padding: isMobile ? '12px 14px' : '14px 18px', background:'var(--surface)', border:'1px solid var(--border)', borderRadius:'var(--radius-lg)' }}>
                <div style={{ minWidth:0 }}>
                  <div style={{ display:'flex', alignItems:'center', gap:8, flexWrap:'wrap' }}>
                    <LenhCode pi={pi} size={18} />
                    {lsxInHeader && (
                      <LsxCodeInput piId={pi.id} itemId={items[0].id} value={items[0].lsxCode} prefixes={lsxPrefixes} suggestedPrefix={suggestPrefixFor(items[0])} onSaved={() => refetch()}
                        mode={items[0].prodApproval?.status === 'APPROVED' ? (isAdmin ? 'edit' : 'fill') : 'edit'} hideChip />
                    )}
                    {commonStatus && <ProdApprovalBadge status={commonStatus} />}
                    {headerWorkshop && <WorkshopChip workshop={headerWorkshop} />}
                    {pi.cuttingRecheckRequired && <RecheckBadge />}
                    {pi.cutReimport && <CutReimportBadge />}
                  </div>
                  {pi.isMerged && (
                    <div style={{ fontSize:11, fontWeight:700, color:'var(--text2)', marginTop:3 }}>
                      ĐỢT GỘP · cắt chung {items.length} SKU
                    </div>
                  )}
                </div>
                {!isMobile && <div style={{ width:1, height:36, background:'var(--border)' }} />}
                {(() => {
                  // (test tay 09/11 điểm 14) hạn đã qua, lệnh chưa xong / chưa huỷ -> đỏ + nhãn.
                  const late = pi.status === 'DONE' || pi.status === 'CANCELLED' ? 0 : overdueDays(new Date(pi.deadline))
                  return (
                    <div style={{ display:'flex', alignItems:'center', gap:6, flexWrap:'wrap' }}>
                      <CalendarClock size={14} color={late > 0 ? 'var(--red)' : 'var(--text3)'}/>
                      <span style={{ fontSize:13, color:'var(--text3)' }}>Hạn hoàn thành:</span>
                      <PiDeadlineText pi={pi} style={{ fontWeight:700, fontSize:15, color: late > 0 ? 'var(--red)' : undefined }} />
                      {late > 0 && <OverdueBadge days={late} />}
                    </div>
                  )
                })()}
                {poGroups.length > 1 && (
                  <div style={{ marginLeft:'auto', fontSize:12, color:'var(--text3)', background:'var(--surface2)', padding:'4px 12px', borderRadius:12, border:'1px solid var(--border)' }}>
                    {items.length} SKU
                  </div>
                )}
                {/* Lệnh vừa đổi xưởng -> KHSX phải kiểm lại phương án cắt (13/11/2026): nói rõ việc cần làm + đường tắt sang Tối ưu cắt sắt. */}
                {pi.cuttingRecheckRequired && (
                  <div style={{ flexBasis:'100%', display:'flex', alignItems:'center', gap:'4px 12px', flexWrap:'wrap', fontSize:12.5, color:'var(--fg-c2410c)' }}>
                    <span>{canConfirmRecheck ? 'Vào Tối ưu cắt sắt xem lại phương án rồi bấm Đã kiểm' : 'Chờ KHSX xem lại phương án cắt rồi bấm Đã kiểm'}</span>
                    {canConfirmRecheck && <Link href="/?m=production_plan&p=gom-cat"
                      style={{ display:'inline-flex', alignItems:'center', gap:4, fontWeight:600, color:'var(--fg-c2410c)', textDecoration:'underline', minHeight: isMobile ? 40 : undefined }}>
                      Mở Tối ưu cắt sắt <ChevronRight size={13}/>
                    </Link>}
                  </div>
                )}
                {/* Phú Tài (14/12/2026, câu 7b): lệnh xưởng gia công ngoài đã duyệt - KHSX / Admin kết thúc lệnh, xoá sắt dư ở Kho Phôi Phú Tài. */}
                {canConfirmRecheck && items.some((it: any) => it.workshop?.code === 'PHU_TAI' && it.prodApproval?.status === 'APPROVED') && (
                  <OutsourceCloseButton piId={pi.id} onDone={() => refetch()} />
                )}
              </div>

              {/* Nhóm theo PO - mỗi PO là 1 khối, bên trong liệt kê các SKU thuộc PO đó */}
              {items.length === 0 ? (
                <div style={{ border:'1px solid var(--border)', borderRadius:'var(--radius-lg)', padding:40, textAlign:'center', color:'var(--text3)' }}>Không có SKU</div>
              ) : poGroups.map(([soCode, groupItems]: [string, any[]], gi: number) => (
              <div key={soCode + '-' + gi} style={{ border:'1px solid var(--border)', borderRadius:'var(--radius-lg)', overflowX:'auto', overflowY:'hidden', marginBottom: gi === poGroups.length - 1 ? 0 : 16 }}>
                <div style={{ display:'flex', alignItems:'center', gap:10, flexWrap:'wrap', padding: isMobile ? '9px 14px' : '9px 18px', background:'var(--surface2)', borderBottom:'1px solid var(--border)' }}>
                  <span style={{ fontWeight:700, fontSize:13, color:'var(--text2)' }}>{soCode}</span>
                  {groupItems[0]?.customerName && (
                    <>
                      <div style={{ width:1, height:14, background:'var(--bg-d8b4fe)' }} />
                      <span style={{ display:'inline-flex', alignItems:'center', gap:5, fontSize:12, color:'var(--text2)' }}>
                        <User size={12} />
                        {groupItems[0].customerName}
                      </span>
                    </>
                  )}
                  <span style={{ marginLeft:'auto', fontSize:11, fontWeight:600, color:'var(--fg-7c3aed)', background:'var(--surface)', padding:'2px 9px', borderRadius:10 }}>{groupItems.length} SKU</span>
                </div>
                {!isMobile && <div style={{ display:'grid', gridTemplateColumns:PLAN_COLS, minWidth:PLAN_MIN_W, alignItems:'center', padding:'10px 18px', background:'var(--surface2)', borderBottom:'1px solid var(--border)' }}>
                  <span style={{ fontSize:11, fontWeight:700, color:'var(--text3)', textTransform:'uppercase', letterSpacing:'0.5px' }}>SKU</span>
                  {HEADER_DATE_COLS.map(({ label, hint }) => (
                    <span key={label} title={hint} style={{ fontSize:11, fontWeight:700, color:'var(--text3)', textAlign:'center', textTransform:'uppercase', letterSpacing:'0.5px' }}>{label}</span>
                  ))}
                  <span style={{ fontSize:11, fontWeight:700, color:'var(--fg-1d4ed8)', textAlign:'center', textTransform:'uppercase', letterSpacing:'0.5px' }}>Hạn giao</span>
                </div>}
                {groupItems.map((item: any, idx: number) => {
                  const code = item.productVariant?.mfgProduct?.factoryCode ?? '—'
                  const name = item.productVariant?.mfgProduct?.name ?? ''
                  const color = item.productVariant?.colorCode
                  const qty  = item.quantity
                  const isLast = idx === groupItems.length - 1
                  const iFrame  = Array.isArray(item.stages) ? item.stages.find((s: any) => s.stageType === 'FRAME')     : null
                  const iWeav = Array.isArray(item.stages) ? item.stages.find((s: any) => s.stageType === 'WEAVING') : null
                  const iPackaging  = Array.isArray(item.stages) ? item.stages.find((s: any) => s.stageType === 'PACKAGING')     : null
                  const fb = proposeFor(item, computedDeadline, tlCtx)
                  const iMat      = item.materialDeadline ? new Date(item.materialDeadline) : fb('materialDeadline')
                  const iFrameDate  = iFrame  ? new Date(iFrame.deadline)  : fb('FRAME')
                  const iWeavDate = iWeav ? new Date(iWeav.deadline) : fb('WEAVING')
                  const iPackagingDate  = iPackaging  ? new Date(iPackaging.deadline)  : fb('PACKAGING')
                  const iPkgStartDate = stageDateOr(item, 'PACKAGING_START', fb)
                  const iFinished = finishedFor(item, iPkgStartDate)
                  // Mốc đã qua: chữ đỏ + "Quá hạn N ngày" (test tay 09/11 điểm 14) - chỉ hiển thị. Lệnh đã Kết thúc /
                  // đơn đã xong / đã huỷ thì mốc nào cũng là ngày cũ - không tô đỏ (tránh báo trễ giả).
                  const itemClosed = item.floorStage === 'FINISHED' || pi.status === 'DONE' || pi.status === 'CANCELLED' || !!item.cancelledAt
                  const dc = (d: Date, own: boolean, i: number, material = false) => {
                    const late = itemClosed ? 0 : overdueDays(d)
                    return (
                    <div style={dateCell}>
                      {mobileLabel(i)}
                      <div style={{ fontSize: isMobile ? 12 : 14, fontWeight: own || late > 0 ? 700 : 400, color: late > 0 ? 'var(--red)' : own ? 'var(--text)' : 'var(--text3)' }}>{fmt(d)}</div>
                      <div style={dateSub}>
                        {material && arrivalLine(d, i === 3)}
                        {!own && <div style={{ fontSize:10, color:'var(--text3)' }}>đề xuất</div>}
                        {late > 0 && <OverdueBadge days={late} />}
                      </div>
                    </div>
                    )
                  }
                  const iDelivery = item.deliveryDeadline ? new Date(item.deliveryDeadline) : null
                  const deliveryLate = itemClosed ? 0 : overdueDays(iDelivery ?? new Date(pi.deadline))
                  return (
                    <div key={item.id ?? idx} style={{ borderBottom: isLast ? 'none' : '1px solid var(--border)', minWidth: isMobile ? undefined : PLAN_MIN_W }}>
                      <div style={isMobile ? { padding:'12px 14px' } : { display:'grid', gridTemplateColumns:PLAN_COLS, padding:'14px 18px', alignItems:'center' }}>
                        <div>
                          <div style={{ display:'flex', alignItems:'center', gap:8, flexWrap:'wrap' }}>
                            <span style={{ fontWeight:700, fontSize:14, color:'var(--fg-0369a1)' }}>{code}</span>
                            {/* Số lượng cạnh mã (review UI 12/11) - trước nằm lẫn trong dãy chip cuối ô */}
                            {qty != null && <span style={{ fontSize:13, fontWeight:700, color:'var(--text)' }}>×{qty.toLocaleString('vi-VN')}</span>}
                            {item.status && <StatusBadge status={item.status as SalesOrderStatus} />}
                            {/* Phần A – Đợt 9 (YC2): trạng thái đổi mốc của dòng */}
                            {item.pendingDeadlineChange && (
                              <span title={item.pendingDeadlineChange.changes.map(fmtChange).join('; ')} style={{ display:'inline-flex', alignItems:'center', gap:4, fontSize:11, fontWeight:700, color:'var(--fg-b45309)', background:'var(--bg-fef3c7)', padding:'2px 8px', borderRadius:10 }}>
                                <Clock size={10}/> Chờ Sếp duyệt lại
                              </span>
                            )}
                            <OrderCancelControls item={item} label={`${code} ×${qty ?? ''}`} canRequest={canRequestCancel} onChanged={refetch} />
                            {item.floorStage === 'FINISHED' && !item.cancelledAt && (
                              <span style={{ fontSize:11, fontWeight:600, color:'var(--text3)', background:'var(--surface2)', padding:'2px 8px', borderRadius:10 }}>Đã kết thúc</span>
                            )}
                            {/* Phần A – Đợt 9 phần 2 (Q9-3): lệnh đã cắt phôi - không sửa mốc được nữa */}
                            {itemDeadlineState(item) === 'STARTED' && (
                              <span title={FLOOR_STARTED_TEXT} style={{ fontSize:11, fontWeight:600, color:'var(--text3)', background:'var(--surface2)', padding:'2px 8px', borderRadius:10 }}>Đã bắt đầu SX</span>
                            )}
                            {item.prodApproval?.status === 'APPROVED' && commonStatus !== 'APPROVED' && (
                              <span style={{ display:'inline-flex', alignItems:'center', gap:4, fontSize:11, fontWeight:600, color:'var(--fg-2e7d32)', background:'var(--bg-dcfce7)', padding:'2px 8px', borderRadius:10 }}>
                                <Play size={10}/> Đang sản xuất
                              </span>
                            )}
                            {/* Thời gian solve dao động rất lớn (đã đo thật: 4,7 phút -> hơn 15 phút
                                tuỳ vật tư) - không có gì báo cho KHSX biết Sếp duyệt xong đang chờ hay
                                đã tính xong. Chỉ hiện khi CALCULATING - tự biến mất khi solver trả lời. */}
                            {item.cuttingProposalStatus === 'CALCULATING' && item.cuttingProposalRequestedAt && (
                              <CalculatingBadge requestedAt={item.cuttingProposalRequestedAt} />
                            )}
                            {item.cuttingProposalStatus === 'FAILED' && (
                              <span style={{ display:'inline-flex', alignItems:'center', gap:4, fontSize:11, fontWeight:600, color:'var(--fg-b91c1c)', background:'var(--bg-fee2e2)', padding:'2px 8px', borderRadius:10 }}>
                                <XCircle size={10}/> Lỗi tính phương án cắt
                              </span>
                            )}
                            {item.prodApproval?.status === 'WAITING_QLSX' && commonStatus !== 'WAITING_QLSX' && (
                              <span style={{ display:'inline-flex', alignItems:'center', gap:4, fontSize:11, fontWeight:600, color:'var(--fg-b45309)', background:'var(--bg-fef3c7)', padding:'2px 8px', borderRadius:10 }}>
                                <Clock size={10}/> Chờ QLSX xử lý
                              </span>
                            )}
                            {item.prodApproval?.status === 'WAITING_BOSS' && commonStatus !== 'WAITING_BOSS' && (
                              <span style={{ display:'inline-flex', alignItems:'center', gap:4, fontSize:11, fontWeight:600, color:'var(--fg-0369a1)', background:'var(--bg-e0f2fe)', padding:'2px 8px', borderRadius:10 }}>
                                <Clock size={10}/> Chờ sếp duyệt
                              </span>
                            )}
                            {item.prodApproval?.status === 'REJECTED' && commonStatus !== 'REJECTED' && (
                              <span style={{ display:'inline-flex', alignItems:'center', gap:4, fontSize:11, fontWeight:600, color:'var(--fg-b91c1c)', background:'var(--bg-fee2e2)', padding:'2px 8px', borderRadius:10 }}>
                                <XCircle size={10}/> Bị từ chối
                              </span>
                            )}
                          </div>
                          {/* Tên trùng y mã (thường gặp) thì khỏi in 2 lần */}
                          {name && name.trim().toLowerCase() !== String(code).trim().toLowerCase() && <div style={{ fontSize:13, color:'var(--text2)', marginTop:3 }}>{name}</div>}
                          <div style={{ marginTop:3 }}><ContainerLoadHint containerLoad={item.containerLoad} qty={qty} /></div>
                          {(item.wireMaterial || item.cushionMaterial) && (
                            <div style={{ display:'flex', gap:6, flexWrap:'wrap', marginTop:4 }}><MaterialChoiceTags wire={item.wireMaterial} cushion={item.cushionMaterial} /></div>
                          )}
                          <div style={{ display:'flex', gap:6, marginTop:5, flexWrap:'wrap' }}>
                            {color && <span style={{ fontSize:11, color:'var(--text3)', background:'var(--surface2)', padding:'2px 8px', borderRadius:10 }}>{color}</span>}
                            {item.prodApproval?.warehouseName && (
                              <span style={{ display:'inline-flex', alignItems:'center', gap:3, fontSize:11, color:'var(--fg-0369a1)', background:'var(--bg-e0f2fe)', padding:'2px 8px', borderRadius:10 }}>
                                <Warehouse size={10}/> {item.prodApproval.warehouseName}
                              </span>
                            )}
                            {/* Phần A – Đợt 2 - cả lệnh cùng 1 xưởng thì đã hiện ở đầu lệnh */}{!headerWorkshop && <WorkshopChip workshop={item.workshop} />}
                          </div>
                          {/* Phần A – Đợt 2: số LSX của dòng SKU. Dòng đã được Sếp duyệt: KHSX chỉ điền khi trống, đổi phải Admin.
                              Lệnh 1 SKU mà số LSX chính là mã lệnh đang hiện to ở đầu trang: nút sửa nằm ở đó, không lặp chip ở đây. */}
                          {!lsxInHeader && (
                            <div style={{ marginTop:8 }}>
                              <LsxCodeInput piId={pi.id} itemId={item.id} value={item.lsxCode} prefixes={lsxPrefixes} suggestedPrefix={suggestPrefixFor(item)} onSaved={() => refetch()}
                                mode={item.prodApproval?.status === 'APPROVED' ? (isAdmin ? 'edit' : 'fill') : 'edit'} />
                            </div>
                          )}
                        </div>
                        <div style={dateStrip}>
                        {dc(iMat,      !!item.materialDeadline, 0, true)}
                        {dc(iFrameDate,  !!iFrame, 1)}
                        {dc(iWeavDate, !!iWeav, 2)}
                        {dc(iFinished, !!item.finishedMaterialDeadline, 3, true)}
                        {dc(iPackagingDate,  !!iPackaging, 4)}
                        <div style={dateCell}>
                          {mobileLabel(5)}
                          <div style={{ fontSize: isMobile ? 12 : 14, fontWeight:700, color: deliveryLate > 0 ? 'var(--red)' : iDelivery ? 'var(--fg-1d4ed8)' : 'var(--text3)' }}>
                            {fmt(iDelivery ?? new Date(pi.deadline))}
                          </div>
                          <div style={dateSub}>
                            {!iDelivery && <div style={{ fontSize:10, color:'var(--text3)' }}>từ PO</div>}
                            {deliveryLate > 0 && <OverdueBadge days={deliveryLate} />}
                          </div>
                        </div>
                        </div>
                      </div>
                      {item.prodApproval?.status === 'REJECTED' && item.prodApproval.reason && (
                        <div style={{ margin: isMobile ? '0 14px 12px' : '0 18px 12px', fontSize:12, color:'var(--fg-b91c1c)', background:'var(--bg-fef2f2)', border:'1px solid var(--fg-fecaca)', borderRadius:6, padding:'6px 10px' }}>
                          Lý do từ chối: {item.prodApproval.reason}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
              ))}
            </div>
          )
        })()
      ) : (
        /* ── DANH SÁCH PI (KHSX) ────────────────────────────────────────── */
        <div>
          <BossPageHeader
            title="Tạo lệnh sản xuất"
            subtitle={`${baseList.length} lệnh${listTab === 'running' ? ' đang chạy' : ''}`}
            actions={<>
              {/* Phần A – Đợt 9 (YC2): Excel kế hoạch (chỉ KHSX) */}
              <button onClick={handleDownloadPlan} disabled={downloadingPlan}
                  title="Gồm các lệnh chưa bắt đầu sản xuất (chưa cắt phôi) - sửa ngày mốc rồi tải lên lại"
                  style={{ ...buttonStyle('secondary','md'), cursor: downloadingPlan ? 'wait' : 'pointer', opacity: downloadingPlan ? 0.7 : 1 }}>
                  {downloadingPlan ? <Loader2 size={13} className="spin"/> : <Download size={13}/>} Tải Excel kế hoạch
                </button>
                <button onClick={() => planFileInputRef.current?.click()}
                  title="Chọn file Excel kế hoạch đã sửa - xem trước rồi mới xác nhận ghi"
                  style={buttonStyle('secondary','md')}>
                  <Upload size={13}/> Tải lên Excel
                </button>
                <input ref={planFileInputRef} type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={handlePickPlanFile} style={{ display:'none' }} />
                {/* File Kế hoạch SX quản lý ký (09/12/2026): đọc thẳng file, đổi ngày mốc theo số LSX ở cột Lệnh */}
                <button onClick={() => signedPlanInputRef.current?.click()}
                  title="Chọn file Kế hoạch SX đã ký (mỗi tháng 1 sheet) - phần mềm tìm lệnh theo cột Lệnh, xem trước rồi mới đổi ngày mốc"
                  style={buttonStyle('secondary','md')}>
                  <Upload size={13}/> Tải file Kế hoạch SX
                </button>
                <input ref={signedPlanInputRef} type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={handlePickSignedPlan} style={{ display:'none' }} />
                {searchBox}
            </>}
          />

          {reimportNotices}
          {/* Phần A – Đợt 9 (YC2): "Đang lập" = PI chưa chạy · "Đang chạy" = có SKU Sếp đã duyệt, lệnh chưa Kết thúc (sửa mốc → Sếp duyệt lại) */}
          <UnderlineTabs<'planning' | 'running'>
            ariaLabel="Danh sách lệnh"
            items={[{ key: 'planning', label: `Đang lập (${safeList.length})` }, { key: 'running', label: `Đang chạy (${runningList.length})` }]}
            value={listTab}
            onChange={setListTab}
          />

          {/* PI List */}
          <div style={{ border:'1px solid var(--border)', borderRadius:'var(--radius-lg)', overflow:'hidden' }}>
            {filteredList.length === 0 && (
              <div style={{ padding:40, textAlign:'center', color:'var(--text3)', background:'var(--surface)' }}>
                {search.trim() ? `Không tìm thấy lệnh sản xuất "${search.trim()}"` : listTab === 'running' ? 'Chưa có lệnh nào đang chạy' : 'Chưa có lệnh sản xuất nào'}
              </div>
            )}
            {filteredList.map((pi: any, i: number) => {
              const items = Array.isArray(pi.items) ? pi.items : []
              const isLast = i === filteredList.length - 1
              return (
                <button key={pi.id} {...focusAttr('PRODUCTION_INVOICE', pi.id)} onClick={() => setViewingPIId(pi.id)}
                  style={{ display:'flex', alignItems:'center', gap: isMobile ? 8 : 14, padding: isMobile ? '12px' : '13px 16px', width:'100%', background:'var(--surface)', border:'none', borderBottom: isLast ? 'none' : '1px solid var(--border)', cursor:'pointer', textAlign:'left', transition:'background .12s' }}
                  onMouseEnter={e => { e.currentTarget.style.background = 'var(--surface2)' }}
                  onMouseLeave={e => { e.currentTarget.style.background = 'var(--surface)' }}>
                  <div style={{ minWidth:0 }}>
                    <LenhCode pi={pi} />
                    {/* Nhãn kiểm lại phương án cắt nằm nhóm trái như danh sách Sếp/QLSX (13/11/2026). */}
                    {pi.cuttingRecheckRequired && <div style={{ marginTop:3 }}><RecheckBadge /></div>}
                    {pi.cutReimport && <div style={{ marginTop:3 }}><CutReimportBadge /></div>}
                    {/* Phần A – Đợt 2: SKU chưa gửi mà thiếu số LSX */}
                    {(() => {
                      const missing = items.filter((it: any) => (!it.prodApproval || it.prodApproval.status === 'REJECTED') && !it.lsxCode?.trim()).length
                      return missing > 0 ? (
                        <span style={{ display:'inline-block', marginTop:3, fontSize:10.5, fontWeight:700, color:'var(--fg-b45309)', background:'var(--bg-fef3c7)', padding:'1px 8px', borderRadius:10 }}>
                          Thiếu số LSX ({missing} SKU)
                        </span>
                      ) : null
                    })()}
                  </div>
                  <div style={{ flex:1 }} />
                  {/* Phần A – Đợt 9: SKU đang chờ Sếp duyệt lại mốc */}
                  {(() => {
                    const waiting = items.filter((it: any) => it.pendingDeadlineChange).length
                    return waiting > 0 ? (
                      <span style={{ fontSize:11, fontWeight:700, color:'var(--fg-b45309)', background:'var(--bg-fef3c7)', padding:'2px 9px', borderRadius:10, whiteSpace:'nowrap' }}>
                        {waiting} SKU chờ Sếp duyệt lại
                      </span>
                    ) : null
                  })()}
                  {(() => {
                    // Hạn đã qua (lệnh chưa xong / chưa huỷ) tô đỏ + nhãn, như danh sách QLSX (test tay 09/11 điểm 14).
                    const late = pi.status === 'DONE' || pi.status === 'CANCELLED' ? 0 : overdueDays(new Date(pi.deadline))
                    return (
                      <div style={{ display:'flex', alignItems:'center', gap:5, flexWrap:'wrap' }}>
                        <CalendarClock size={13} color={late > 0 ? 'var(--red)' : 'var(--text3)'}/>
                        {!isMobile && <span style={{ fontSize:12, color:'var(--text3)' }}>Hạn hoàn thành</span>}
                        <PiDeadlineText pi={pi} showCount={false} style={{ fontWeight:700, fontSize:13, color: late > 0 ? 'var(--red)' : 'var(--text)' }} />
                        {late > 0 && <OverdueBadge days={late} />}
                      </div>
                    )
                  })()}
                  <span style={{ fontSize:12, color:'var(--text3)', background:'var(--surface2)', border:'1px solid var(--border)', padding:'3px 10px', borderRadius:12, whiteSpace:'nowrap' }}>
                    {items.length} SKU
                  </span>
                  <ChevronRight size={16} color="var(--text3)"/>
                </button>
              )
            })}
          </div>
        </div>
      )}

      {/* KHSX gửi Sếp duyệt (luồng mới 08/12/2026: bỏ bước QLSX) */}
      {confirmProdTarget && (() => {
        // Phần A – Đợt 2: đọc PI MỚI NHẤT theo id (lưu số LSX xong danh sách tải lại; bản chụp cũ sẽ không thấy số vừa nhập).
        const latestPi: any = (Array.isArray(pis) ? pis : []).find((p: any) => p.id === confirmProdTarget.id) ?? confirmProdTarget
        const items: any[] = latestPi.items ?? []
        const sendableItems = items.filter((it: any) => !it.prodApproval || it.prodApproval.status === 'REJECTED' || it.prodApproval.status === 'WAITING_QLSX')
        const sendableIds: string[] = sendableItems.map((it: any) => String(it.id))
        const missingLsx = sendableItems.filter((it: any) => !it.lsxCode?.trim())
        // Xưởng bắt buộc: chọn sẵn xưởng đã có của lệnh (gửi một phần / bị trả lại), mọi SKU của lệnh cùng 1 xưởng.
        const existingWsId: string = items.find((it: { workshop?: { id?: string } | null }) => it.workshop?.id)?.workshop?.id ?? ''
        // 13/11/2026: lệnh đã có xưởng (do KHSX chọn lúc Tính phương án cắt) thì KHOÁ theo xưởng đó - đổi xưởng chỉ qua tính lại hoặc nút "Đổi xưởng" của KHSX.
        const lockKhsxWorkshop = !!existingWsId
        const sendWorkshopId = existingWsId || khsxWorkshopId
        // Kho thành phẩm theo từng SKU: SKU chưa chọn dùng kho chính. Gom SKU cùng kho thành 1 lượt gửi.
        const defaultWhCode = finishedGoodsWarehouses.some((w) => w.code === 'thanh-pham') ? 'thanh-pham' : ''
        const whCodeOf = (itemId: string) => khsxWarehouseByItemId[itemId] || defaultWhCode
        const sendGroups: { warehouse: { code: string; name: string }; itemIds: string[] }[] = []
        let allHaveWarehouse = true
        for (const itemId of sendableIds) {
          const wh = finishedGoodsWarehouses.find((w) => w.code === whCodeOf(itemId))
          if (!wh) { allHaveWarehouse = false; continue }
          const g = sendGroups.find((x) => x.warehouse.code === wh.code)
          if (g) g.itemIds.push(itemId)
          else sendGroups.push({ warehouse: wh, itemIds: [itemId] })
        }
        const canSend = sendableIds.length > 0 && missingLsx.length === 0 && !!sendWorkshopId && allHaveWarehouse
        const whSelectStyle = { width:'100%', padding:'7px 10px', border:'1px solid var(--border)', borderRadius:'var(--radius)', fontSize:13, background:'var(--surface)', color:'var(--text)' } as const
        return (
          <DialogOverlay onClose={confirmingProdId ? undefined : () => { setConfirmProdTarget(null) }}
            style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.45)', display:'flex', alignItems:'center', justifyContent:'center', zIndex:1000, padding:16 }}>
            <div onClick={e => e.stopPropagation()}
              style={{ background:'var(--surface)', borderRadius:'var(--radius-lg)', padding: isMobile ? 16 : 24, width:560, maxWidth:'100%', maxHeight:'85dvh', display:'flex', flexDirection:'column', boxShadow:'0 8px 32px rgba(0,0,0,0.22)' }}>

              {/* Header */}
              <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:14, flexShrink:0 }}>
                <h3 style={{ margin:0, fontSize:16, fontWeight:700, display:'flex', alignItems:'center', gap:8 }}>
                  <Play size={16} color="var(--fg-2e7d32)"/> Gửi Sếp duyệt
                </h3>
                <button onClick={() => setConfirmProdTarget(null)} style={{ padding:4, background:'transparent', border:'none', cursor:'pointer' }}>
                  <X size={18} color="var(--text3)"/>
                </button>
              </div>

              {/* PI info strip */}
              <div style={{ display:'flex', gap:10, marginBottom:14, flexShrink:0 }}>
                <div style={{ flex:1, background:'var(--surface2)', borderRadius:8, padding:'8px 14px' }}>
                  <div style={{ fontSize:11, color:'var(--text3)', fontWeight:600, marginBottom:2 }}>Số LSX</div>
                  <div style={{ fontWeight:700, fontSize:14 }}>{getLsxCode(confirmProdTarget)}</div>
                </div>
                <div style={{ flex:1, minWidth:0, background:'var(--surface2)', borderRadius:8, padding:'8px 14px' }}>
                  <div style={{ fontSize:11, color:'var(--text3)', fontWeight:600, marginBottom:2 }}>Hạn hoàn thành</div>
                  <div style={{ fontWeight:700, fontSize:14, display:'flex', alignItems:'baseline', gap:6, flexWrap:'wrap' }}><PiDeadlineText pi={confirmProdTarget} /></div>
                </div>
              </div>

              {/* Section label - không còn cho chọn từng SKU (2026-08-24), gửi cả PI 1 lần */}
              <div style={{ marginBottom:8, flexShrink:0 }}>
                <div style={{ fontSize:11, fontWeight:700, color:'var(--text3)', textTransform:'uppercase', letterSpacing:0.5 }}>
                  Danh sách SKU trong lệnh — {sendableIds.length}/{items.length} SKU gửi được
                </div>
              </div>

              {/* SKU list — scrollable, chỉ để xem, không chọn lẻ được nữa */}
              <div style={{ flex:1, overflowY:'auto', display:'flex', flexDirection:'column', gap:6 }}>
                {items.map((item: any, i: number) => {
                  const approvalStatus: 'WAITING_QLSX' | 'WAITING_BOSS' | 'REJECTED' | 'APPROVED' | undefined = item.prodApproval?.status
                  const locked = approvalStatus === 'WAITING_BOSS' || approvalStatus === 'APPROVED'
                  const code = item.productVariant?.mfgProduct?.factoryCode ?? '—'
                  const name = item.productVariant?.mfgProduct?.name ?? ''
                  const clr  = item.productVariant?.colorCode
                  const qty  = item.quantity
                  const pDl  = new Date(confirmProdTarget.deadline)
                  const fb   = proposeFor(item, pDl, tlCtx)
                  const iFrame  = Array.isArray(item.stages) ? item.stages.find((s: any) => s.stageType === 'FRAME')     : null
                  const iWeav = Array.isArray(item.stages) ? item.stages.find((s: any) => s.stageType === 'WEAVING') : null
                  const iPackaging  = Array.isArray(item.stages) ? item.stages.find((s: any) => s.stageType === 'PACKAGING')     : null
                  const iPackagingDate = iPackaging ? new Date(iPackaging.deadline) : fb('PACKAGING')
                  const iPkgStartDate = stageDateOr(item, 'PACKAGING_START', fb)
                  const cols = [
                    { label: DATE_COL_LABELS[0], hint: DATE_COL_HINTS[0], val: item.materialDeadline ? new Date(item.materialDeadline) : fb('materialDeadline'), own: !!item.materialDeadline, material: true },
                    { label:'Khung CK', val: iFrame  ? new Date(iFrame.deadline)  : fb('FRAME'), own: !!iFrame },
                    { label:'Nhập đan', val: iWeav ? new Date(iWeav.deadline) : fb('WEAVING'),  own: !!iWeav },
                    { label: DATE_COL_LABELS[3], hint: DATE_COL_HINTS[3], val: finishedFor(item, iPkgStartDate), own: !!item.finishedMaterialDeadline, material: true },
                    { label:'Đóng gói', val: iPackagingDate,  own: !!iPackaging },
                  ]
                  const iDelivery = item.deliveryDeadline ? new Date(item.deliveryDeadline) : null
                  return (
                    <div key={i}
                      // flexShrink 0: trong cột cuộn, thẻ không bị ép thấp rồi cắt mất ô LSX / kho thành phẩm.
                      style={{ flexShrink:0, border: !locked ? '2px solid var(--fg-2e7d32)' : '1px solid var(--border)', borderRadius:8, overflow:'hidden', background: locked ? 'var(--surface2)' : 'var(--bg-f0fdf4)', opacity: locked ? 0.6 : 1, userSelect:'none' }}>
                      {/* SKU info row */}
                      <div style={{ display:'flex', alignItems:'center', gap:10, padding:'10px 12px' }}>
                        {/* Chỉ để xem - không chọn lẻ được nữa (2026-08-24), mọi SKU sendable đều
                            sẽ được gửi cùng lúc. */}
                        {locked ? (
                          <CheckCircle2 size={18} color={approvalStatus === 'APPROVED' ? 'var(--fg-2e7d32)' : approvalStatus === 'WAITING_BOSS' ? 'var(--fg-0369a1)' : 'var(--fg-b45309)'} style={{ flexShrink:0 }} />
                        ) : (
                          <CheckCircle2 size={18} color="var(--fg-2e7d32)" style={{ flexShrink:0 }} />
                        )}
                        <div style={{ flex:1, minWidth:0 }}>
                          <div style={{ display:'flex', alignItems:'center', gap:8, overflow:'hidden' }}>
                            <span style={{ fontWeight:700, fontSize:13, color:'var(--fg-0369a1)', flexShrink:0 }}>{code}</span>
                            {name && <span style={{ fontSize:13, color:'var(--text2)', overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{name}</span>}
                            <MaterialChoiceTags wire={item.wireMaterial} cushion={item.cushionMaterial} />
                          </div>
                          <div style={{ display:'flex', gap:5, marginTop:3, flexWrap:'wrap' }}>
                            {qty != null && <span style={{ fontSize:11, color:'var(--text3)', background:'var(--surface2)', padding:'1px 7px', borderRadius:10 }}>×{qty.toLocaleString('vi-VN')}</span>}
                            {clr && <span style={{ fontSize:11, color:'var(--text3)', background:'var(--surface2)', padding:'1px 7px', borderRadius:10 }}>{clr}</span>}
                            {approvalStatus === 'APPROVED' && <span style={{ fontSize:11, color:'var(--fg-2e7d32)', fontWeight:600, background:'var(--bg-dcfce7)', padding:'1px 7px', borderRadius:10 }}>Đang sản xuất</span>}
                            {approvalStatus === 'WAITING_QLSX' && <span style={{ fontSize:11, color:'var(--fg-b45309)', fontWeight:600, background:'var(--bg-fef3c7)', padding:'1px 7px', borderRadius:10 }}>Chờ QLSX xử lý</span>}
                            {approvalStatus === 'WAITING_BOSS' && <span style={{ fontSize:11, color:'var(--fg-0369a1)', fontWeight:600, background:'var(--bg-e0f2fe)', padding:'1px 7px', borderRadius:10 }}>Chờ sếp duyệt</span>}
                            {approvalStatus === 'REJECTED' && <span style={{ fontSize:11, color:'var(--fg-b91c1c)', fontWeight:600, background:'var(--bg-fee2e2)', padding:'1px 7px', borderRadius:10 }}>Bị từ chối - Cập nhật thông tin để gửi lại</span>}
                          </div>
                          <div style={{ marginTop:3 }}><ContainerLoadHint containerLoad={item.containerLoad} qty={qty} /></div>
                          {/* Phần A – Đợt 2: số LSX bắt buộc trước khi gửi Sếp */}
                          {!locked && (
                            <div style={{ marginTop:6, userSelect:'text' }}>
                              <LsxCodeInput piId={latestPi.id} itemId={item.id} value={item.lsxCode} mode="edit" prefixes={lsxPrefixes} suggestedPrefix={suggestPrefixFor(item)} onSaved={() => refetch()} />
                            </div>
                          )}
                          {/* Kho thành phẩm riêng từng SKU (luồng mới 08/12/2026, trước đây QLSX chọn) */}
                          {!locked && finishedGoodsWarehouses.length > 0 && (
                            <div style={{ marginTop:6, userSelect:'text' }}>
                              <select aria-label={`Kho thành phẩm của ${code}`} value={whCodeOf(String(item.id))} disabled={!!confirmingProdId}
                                onChange={e => setKhsxWarehouseByItemId((m) => ({ ...m, [String(item.id)]: e.target.value }))}
                                style={whSelectStyle}>
                                <option value="" disabled>Chọn kho thành phẩm...</option>
                                {finishedGoodsWarehouses.map((w) => <option key={w.code} value={w.code}>Kho TP: {w.name}</option>)}
                              </select>
                            </div>
                          )}
                        </div>
                        {iDelivery && (
                          <div style={{ textAlign:'right', flexShrink:0 }}>
                            <div style={{ fontSize:10, color:'var(--fg-1d4ed8)', fontWeight:600 }}>Hạn giao</div>
                            <div style={{ fontSize:12, fontWeight:700, color: overdueDays(iDelivery) > 0 ? 'var(--red)' : 'var(--fg-1d4ed8)' }}>{format(iDelivery, 'dd/MM/yyyy')}</div>
                            {overdueDays(iDelivery) > 0 && <div style={{ fontSize:10, fontWeight:700, color:'var(--red)' }}>Quá hạn {overdueDays(iDelivery)} ngày</div>}
                          </div>
                        )}
                      </div>
                      {/* Timeline dates row */}
                      <div style={{ display:'grid', gridTemplateColumns:'repeat(5,minmax(0,1fr))', borderTop:'1px solid', borderColor: !locked ? 'var(--fg-bbf7d0)' : 'var(--border)', background: !locked ? 'var(--bg-dcfce7)' : 'var(--surface2)' }}>
                        {cols.map(({ label, hint, val, own, material }, ci) => (
                          <div key={label} style={{ padding:'5px 6px', borderRight: ci < cols.length - 1 ? '1px solid' : undefined, borderRightColor: !locked ? 'var(--fg-bbf7d0)' : 'var(--border)', textAlign:'center' }}>
                            <div title={hint} style={{ fontSize:10, color:'var(--text3)', fontWeight:600, marginBottom:1, lineHeight:'12px', minHeight:24, display:'flex', alignItems:'flex-end', justifyContent:'center' }}>{label}</div>
                            <div style={{ fontSize:11, fontWeight: own || overdueDays(val) > 0 ? 600 : 400, color: overdueDays(val) > 0 ? 'var(--red)' : own ? 'var(--text)' : 'var(--text3)' }}>
                              {format(val, 'dd/MM/yyyy')}
                              {material && <span style={{ display:'block', fontSize:9 }}>từ {format(materialArrivalFrom(val, ci === 3 ? capParams.finishedMaterialEarliestArrivalDays : capParams.materialEarliestArrivalDays) ?? val, 'dd/MM')}</span>}
                              {!own && <span style={{ display:'block', fontSize:9 }}>đề xuất</span>}
                              {overdueDays(val) > 0 && <span style={{ display:'block', fontSize:9, fontWeight:700 }}>Quá hạn {overdueDays(val)} ngày</span>}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )
                })}
              </div>

              {/* Kho thành phẩm - mỗi SKU chọn ở dòng của nó (luồng mới 08/12/2026); lệnh nhiều SKU có ô áp nhanh cho tất cả */}
              {finishedGoodsWarehouses.length === 0 ? (
                <div role="alert" style={{ marginTop:10, fontSize:12, color:'var(--fg-b91c1c)', flexShrink:0 }}>Không tải được danh sách kho thành phẩm - tải lại trang, vẫn lỗi thì báo Admin.</div>
              ) : sendableIds.length > 1 && (
                <div style={{ marginTop:10, flexShrink:0 }}>
                  <div style={{ fontSize:11, fontWeight:700, color:'var(--text3)', textTransform:'uppercase', letterSpacing:0.5, marginBottom:6 }}>
                    Kho thành phẩm - áp nhanh cho tất cả SKU
                  </div>
                  <select aria-label="Kho thành phẩm cho tất cả SKU" value="" disabled={!!confirmingProdId}
                    onChange={e => { const code = e.target.value; if (code) setKhsxWarehouseByItemId(Object.fromEntries(sendableIds.map((id) => [id, code]))) }}
                    style={whSelectStyle}>
                    <option value="">Chọn 1 kho để áp cho tất cả...</option>
                    {finishedGoodsWarehouses.map((w) => <option key={w.code} value={w.code}>{w.name}</option>)}
                  </select>
                  <div style={{ fontSize:11, color:'var(--text3)', marginTop:4 }}>Vẫn sửa được kho riêng ở từng dòng SKU phía trên.</div>
                </div>
              )}

              {/* Xưởng cơ khí: theo phương án cắt (MC Laser = Phú An, MC Tự động = KHSX đã chọn ở Tối ưu cắt sắt) */}
              <div style={{ marginTop:10, flexShrink:0 }}>
                <div style={{ fontSize:11, fontWeight:700, color:'var(--text3)', textTransform:'uppercase', letterSpacing:0.5, marginBottom:6 }}>
                  Xưởng cơ khí (cả lệnh) <span style={{ color:'var(--fg-b91c1c)' }}>*</span>
                </div>
                {workshopsError ? (
                  <div role="alert" style={{ fontSize:12, color:'var(--fg-b91c1c)' }}>Không tải được danh sách xưởng cơ khí: {String(workshopsError)}</div>
                ) : (
                  <select aria-label="Xưởng cơ khí gửi Sếp" value={sendWorkshopId} onChange={e => setKhsxWorkshopId(e.target.value)} disabled={!!confirmingProdId || lockKhsxWorkshop}
                    // Xưởng đã khoá theo phương án cắt (13/11/2026): nền xám + con trỏ cấm để nhìn là biết không đổi được ở đây.
                    style={{ width:'100%', padding:'8px 10px', border:'1px solid var(--border)', borderRadius:'var(--radius)', fontSize:13, background: lockKhsxWorkshop ? 'var(--surface2)' : 'var(--surface)', color: lockKhsxWorkshop ? 'var(--text2)' : 'var(--text)', cursor: lockKhsxWorkshop ? 'not-allowed' : undefined }}>
                    <option value="" disabled>Chọn xưởng cơ khí...</option>
                    {workshops.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
                  </select>
                )}
                <div style={{ fontSize:11, color:'var(--text3)', marginTop:4 }}>{lockKhsxWorkshop ? 'Xưởng theo phương án cắt. Cần xưởng khác: sau khi gửi thì bấm Đổi xưởng (rồi "Đã kiểm" phương án cắt).' : 'Lệnh cũ chưa có xưởng - chọn xưởng làm lệnh này.'}</div>
              </div>

              {/* Phần A – Đợt 2: thiếu số LSX -> khoá nút gửi */}
              {missingLsx.length > 0 && (
                <div role="alert" style={{ marginTop:10, padding:'8px 12px', background:'var(--bg-fef2f2)', border:'1px solid var(--fg-fecaca)', borderRadius:8, fontSize:12.5, color:'var(--fg-b91c1c)', flexShrink:0, wordBreak:'break-word' }}>
                  Chưa nhập số LSX: {missingLsx.map((it: any) => it.productVariant?.mfgProduct?.factoryCode ?? '—').join(', ')} - nhập ở ô Số LSX từng dòng
                </div>
              )}

              {/* Footer */}
              <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', gap:8, flexWrap:'wrap', marginTop:14, paddingTop:14, borderTop:'1px solid var(--border)', flexShrink:0 }}>
                <div style={{ fontSize:13, minWidth:0, overflow:'hidden' }}>
                  <span style={{ color:'var(--text2)' }}>
                    Sẽ gửi <strong style={{ color:'var(--fg-2e7d32)' }}>{sendableIds.length}</strong> SKU (cả lệnh){sendGroups.length > 1 ? `, về ${sendGroups.length} kho thành phẩm` : ''}
                  </span>
                </div>
                <div style={{ display:'flex', gap:8, flexShrink:0 }}>
                  <button onClick={() => setConfirmProdTarget(null)} disabled={!!confirmingProdId}
                    style={{ padding:'9px 18px', background:'transparent', border:'1px solid var(--border)', borderRadius:'var(--radius)', fontSize:13, cursor:'pointer', color:'var(--text2)' }}>
                    Hủy
                  </button>
                  <button
                    onClick={() => canSend && handleSendForApproval(confirmProdTarget.id, sendWorkshopId, sendGroups)}
                    disabled={!!confirmingProdId || !canSend}
                    style={{ display:'flex', alignItems:'center', gap:6, padding:'9px 20px', background: canSend ? ACCENT_SOLID : 'var(--bg-e5e7eb)', border:'none', borderRadius:'var(--radius)', fontSize:13, fontWeight:700, cursor: (confirmingProdId || !canSend) ? 'not-allowed' : 'pointer', color: canSend ? '#fff' : 'var(--fg-9ca3af)', opacity: confirmingProdId ? 0.7 : 1 }}>
                    <CheckCircle2 size={15}/>
                    {confirmingProdId
                      ? 'Đang gửi...'
                      : sendableIds.length > 1 ? `Gửi Sếp (${sendableIds.length} SKU)` : 'Gửi Sếp'}
                  </button>
                </div>
              </div>
            </div>
          </DialogOverlay>
        )
      })()}

      {/* QLSX chọn kho thành phẩm & gửi sếp duyệt */}
      {qlsxTarget && (() => {
        // Gửi lỗi giữa chừng rồi tải lại: vẽ theo PI mới nhất (nhóm đã gửi không còn WAITING_QLSX), cùng nguồn với handleQlsxSendToBoss.
        const pi: any = (Array.isArray(pis) ? pis : []).find((p: any) => p.id === qlsxTarget.id) ?? qlsxTarget
        const items: any[] = (pi.items ?? []).filter((it: any) => it.prodApproval?.status === 'WAITING_QLSX')
        // Phần A – Đợt 2: cần đủ kho từng SKU + xưởng cơ khí (một xưởng cho cả lệnh).
        const chosenWorkshop = workshops.find((w) => w.id === qlsxWorkshopId) ?? null
        // Lệnh đã có xưởng: khoá ô cho MỌI QLSX (xưởng do KHSX chọn, KHSX đổi - 16/11/2026). Lệnh chưa có xưởng (dữ liệu cũ) thì chọn như cũ.
        const lockWorkshop = (pi.items ?? []).some((it: { workshop?: { id?: string } | null }) => it.workshop?.id)
        const allChosen = items.length > 0 && !!qlsxWorkshopId && items.every((it: any) => !!qlsxWarehouseByItemId[String(it.id)])
        const closeModal = () => { setQlsxTarget(null); setQlsxWarehouseByItemId({}); setQlsxWorkshopId('') }
        return (
          <DialogOverlay onClose={sendingToBoss ? undefined : () => { closeModal() }} innerDialog
            style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.45)', display:'flex', alignItems:'center', justifyContent:'center', zIndex:1100, padding:16 }}>
            <div onClick={e => e.stopPropagation()} role="dialog" aria-modal="true" aria-labelledby="qlsx-send-boss-title"
              style={{ background:'var(--surface)', borderRadius:'var(--radius-lg)', padding: isMobile ? 16 : 24, width:460, maxWidth:'100%', maxHeight:'85dvh', overflowY:'auto', boxShadow:'0 8px 32px rgba(0,0,0,0.22)' }}>

              {/* Header */}
              <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:14 }}>
                <h3 id="qlsx-send-boss-title" style={{ margin:0, fontSize:16, fontWeight:700, display:'flex', alignItems:'center', gap:8 }}>
                  <Warehouse size={16} color="var(--fg-2e7d32)"/> Chọn kho thành phẩm &amp; xưởng cơ khí
                </h3>
                <button onClick={closeModal} disabled={sendingToBoss} aria-label="Đóng"
                  style={{ padding:4, background:'transparent', border:'none', cursor: sendingToBoss ? 'not-allowed' : 'pointer' }}>
                  <X size={18} color="var(--text3)"/>
                </button>
              </div>

              {/* PI + hạn hoàn thành */}
              <div style={{ display:'flex', gap:10, marginBottom:14, flexWrap:'wrap' }}>
                <div style={{ flex:1, minWidth:0, background:'var(--surface2)', borderRadius:8, padding:'8px 14px' }}>
                  <div style={{ fontSize:11, color:'var(--text3)', fontWeight:600, marginBottom:2 }}>Mã lệnh</div>
                  <LenhCode pi={pi} />
                </div>
                <div style={{ flex:1, minWidth:0, background:'var(--surface2)', borderRadius:8, padding:'8px 14px' }}>
                  <div style={{ fontSize:11, color:'var(--text3)', fontWeight:600, marginBottom:2 }}>Hạn hoàn thành</div>
                  <div style={{ fontWeight:700, fontSize:14, color:'var(--fg-1d4ed8)', display:'flex', alignItems:'baseline', gap:6, flexWrap:'wrap' }}><PiDeadlineText pi={pi} /></div>
                </div>
              </div>

              {/* Phần A – Đợt 2: MỘT ô chọn xưởng cơ khí cho cả lệnh (xuất sắt theo lệnh) */}
              <div style={{ marginBottom:10 }}>
                <div style={{ fontSize:11, fontWeight:700, color:'var(--text3)', textTransform:'uppercase', letterSpacing:0.5, marginBottom:6 }}>
                  Xưởng cơ khí (cả lệnh)
                </div>
                {workshopsError ? (
                  <div role="alert" style={{ fontSize:12, color:'var(--fg-b91c1c)' }}>Không tải được danh sách xưởng cơ khí: {String(workshopsError)}</div>
                ) : (
                  <select aria-label="Xưởng cơ khí cho cả lệnh" value={qlsxWorkshopId} onChange={e => setQlsxWorkshopId(e.target.value)} disabled={sendingToBoss || lockWorkshop}
                    style={{ width:'100%', padding:'8px 10px', border:'1px solid var(--border)', borderRadius:'var(--radius)', fontSize:13, background:'var(--surface)', color:'var(--text)' }}>
                    <option value="" disabled>Chọn xưởng cơ khí...</option>
                    {workshops.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
                  </select>
                )}
                <div style={{ fontSize:11, color:'var(--text3)', marginTop:4 }}>{lockWorkshop ? 'Xưởng do KHSX chọn - lệnh cần sang xưởng khác thì báo KHSX đổi xưởng.' : 'Mọi SKU của một lệnh làm cùng 1 xưởng (xuất sắt theo lệnh).'}</div>
              </div>

              {/* Áp dụng nhanh 1 kho cho mọi SKU - tiện cho ca thường (cùng đích đến), vẫn sửa lại
                  được riêng từng dòng bên dưới nếu cần tách kho. */}
              {items.length > 1 && (
                <div style={{ marginBottom:10 }}>
                  <div style={{ fontSize:11, fontWeight:700, color:'var(--text3)', textTransform:'uppercase', letterSpacing:0.5, marginBottom:6 }}>
                    Áp dụng nhanh cho tất cả SKU
                  </div>
                  <SearchableSelect
                    displayValue=""
                    options={finishedGoodsWarehouses}
                    getKey={(w: any) => w.code}
                    getSearchText={(w: any) => `${w.name} ${w.code ?? ''}`}
                    renderOption={(w: any) => <span>{w.name}</span>}
                    onSelect={(w: any) => setQlsxWarehouseByItemId(
                      Object.fromEntries(items.map((it: any) => [String(it.id), w.code])),
                    )}
                    placeholder="Chọn 1 kho để áp cho tất cả..."
                    emptyText="Không có kho thành phẩm"
                  />
                </div>
              )}

              {/* Danh sách SKU sẽ gửi - CẢ PI trong 1 lượt (2026-08-24), mỗi SKU chọn kho thành
                  phẩm riêng (điểm cuối sau khi hoàn thành) - PI nhiều SKU có thể cần giao về
                  nhiều kho khác nhau. */}
              <div style={{ fontSize:11, fontWeight:700, color:'var(--text3)', textTransform:'uppercase', letterSpacing:0.5, marginBottom:6 }}>
                SKU sẽ gửi — {items.length} SKU đang chờ QLSX
              </div>
              <div style={{ display:'flex', flexDirection:'column', gap:8, marginBottom:14, maxHeight:320, overflowY:'auto' }}>
                {items.map((item: any, i: number) => {
                  const itemWh = finishedGoodsWarehouses.find((w: any) => w.code === qlsxWarehouseByItemId[String(item.id)]) ?? null
                  return (
                    <div key={item.id ?? i} style={{ border:'1px solid var(--border)', borderRadius:8, padding:'8px 12px' }}>
                      <div style={{ display:'flex', alignItems:'center', gap:8, flexWrap:'wrap' }}>
                        <span style={{ fontWeight:700, fontSize:13, color:'var(--fg-0369a1)' }}>
                          {item.productVariant?.mfgProduct?.factoryCode ?? '—'}
                        </span>
                        {item.productVariant?.mfgProduct?.name && <span style={{ fontSize:12, color:'var(--text2)' }}>{item.productVariant.mfgProduct.name}</span>}
                        <MaterialChoiceTags wire={item.wireMaterial} cushion={item.cushionMaterial} />
                      </div>
                      <div style={{ display:'flex', gap:6, marginTop:4, marginBottom:8, flexWrap:'wrap', alignItems:'center' }}>
                        {/* Phần A – Đợt 2: mã LSX của dòng + xưởng đã chọn (chỉ đọc) */}
                        <span style={{ fontSize:11, fontWeight:700, color:'var(--fg-1d4ed8)', background:'var(--bg-dbeafe)', padding:'2px 8px', borderRadius:10, wordBreak:'break-word' }} title="Mã lệnh của dòng SKU">{lineCode(item, pi.code)}</span>
                        {item.quantity != null && <span style={{ fontSize:11, color:'var(--text3)', background:'var(--surface2)', padding:'2px 8px', borderRadius:10 }}>×{item.quantity.toLocaleString('vi-VN')}</span>}
                        {item.productVariant?.colorCode && <span style={{ fontSize:11, color:'var(--text3)', background:'var(--surface2)', padding:'2px 8px', borderRadius:10 }}>{item.productVariant.colorCode}</span>}
                        <WorkshopChip workshop={chosenWorkshop ?? item.workshop} />
                      </div>
                      <div style={{ marginBottom:8 }}><ContainerLoadHint containerLoad={item.containerLoad} qty={item.quantity} /></div>
                      {/* Phần A – Đợt 3 (V4-5): xưởng đang chọn cho số ngày Phôi/Hàn/Sơn khác xưởng đã dùng để đề xuất mốc -> báo, KHÔNG chặn gửi. */}
                      {chosenWorkshop && (() => {
                        const usedName: string = item.workshop?.name ?? 'Xưởng Phú An'
                        const xUsed = frameDaysOf(item.quantity ?? 0, item.containerLoad?.loadCont, modeOfWorkshop(item.workshop, workshops), tlCtx.params)
                        const xNew = frameDaysOf(item.quantity ?? 0, item.containerLoad?.loadCont, chosenWorkshop.capacityMode, tlCtx.params)
                        if (xUsed === xNew) return null
                        return (
                          <div role="status" style={{ marginBottom:8, fontSize:11.5, color:'var(--fg-b45309)', background:'var(--bg-fef3c7)', borderRadius:6, padding:'6px 10px', overflowWrap:'anywhere' }}>
                            {item.productVariant?.mfgProduct?.factoryCode ?? '—'}: ở {chosenWorkshop.name} Phôi/Hàn/Sơn cần {xNew} ngày mỗi công đoạn, mốc đang đặt theo {usedName} {xUsed} ngày - gửi Sếp thì KHSX được báo để đặt lại mốc.
                          </div>
                        )
                      })()}
                      <SearchableSelect
                        displayValue={itemWh?.name ?? ''}
                        options={finishedGoodsWarehouses}
                        getKey={(w: any) => w.code}
                        getSearchText={(w: any) => `${w.name} ${w.code ?? ''}`}
                        renderOption={(w: any) => <span>{w.name}</span>}
                        onSelect={(w: any) => setQlsxWarehouseByItemId((prev) => ({ ...prev, [String(item.id)]: w.code }))}
                        placeholder="Chọn kho thành phẩm cho SKU này..."
                        emptyText="Không có kho thành phẩm"
                      />
                    </div>
                  )
                })}
              </div>

              {qlsxWorkshopId && qlsxCapWarnings.length > 0 && (
                <div role="status" style={{ marginBottom:14, fontSize:11.5, color:'var(--fg-b45309)', background:'var(--bg-fef3c7)', borderRadius:6, padding:'8px 12px', overflowWrap:'anywhere' }}>
                  <div style={{ fontWeight:700, marginBottom:2 }}>Năng lực (chỉ cảnh báo)</div>
                  {Array.from(new Set(qlsxCapWarnings.map((w) => w.message))).slice(0, 8).map((m) => <div key={m}>{m}</div>)}
                </div>
              )}

              {/* Actions */}
              <div style={{ display:'flex', justifyContent:'flex-end', gap:8 }}>
                <button onClick={closeModal} disabled={sendingToBoss}
                  style={{ padding:'9px 18px', background:'transparent', border:'1px solid var(--border)', borderRadius:'var(--radius)', fontSize:13, cursor: sendingToBoss ? 'not-allowed' : 'pointer', color:'var(--text2)' }}>
                  Hủy
                </button>
                <button onClick={handleQlsxSendToBoss} disabled={sendingToBoss || !allChosen}
                  style={{ display:'inline-flex', alignItems:'center', gap:6, padding:'9px 20px', background: allChosen ? ACCENT_SOLID : 'var(--bg-e5e7eb)', border:'none', borderRadius:'var(--radius)', fontSize:13, fontWeight:700, cursor: (sendingToBoss || !allChosen) ? 'not-allowed' : 'pointer', color: allChosen ? '#fff' : 'var(--fg-9ca3af)', opacity: sendingToBoss ? 0.7 : 1 }}>
                  <CheckCircle2 size={15}/>
                  {sendingToBoss ? 'Đang gửi...' : items.length > 1 ? `Gửi sếp duyệt (${items.length} SKU)` : 'Gửi sếp duyệt'}
                </button>
              </div>
            </div>
          </DialogOverlay>
        )
      })()}

      {/* Duyệt PI — xác nhận trước khi tạo lệnh sản xuất, LUÔN cả PI (2026-08-24) */}
      {approveTarget && (() => {
        const pi = approveTarget
        const items: any[] = (pi.items ?? []).filter((it: any) => it.prodApproval?.status === 'WAITING_BOSS')
        if (items.length === 0) return null
        const piDeadline = new Date(pi.deadline)
        const busy = approvingKey === String(pi.id)

        return (
          <DialogOverlay onClose={busy ? undefined : () => { setApproveTarget(null) }} innerDialog
            style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.45)', display:'flex', alignItems:'center', justifyContent:'center', zIndex:1100, padding:16 }}>
            <div onClick={e => e.stopPropagation()} role="dialog" aria-modal="true" aria-labelledby="approve-sku-title"
              style={{ background:'var(--surface)', borderRadius:'var(--radius-lg)', padding: isMobile ? 16 : 24, width:480, maxWidth:'100%', maxHeight:'85dvh', overflowY:'auto', boxShadow:'0 8px 32px rgba(0,0,0,0.22)' }}>

              {/* Header */}
              <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:14 }}>
                <h3 id="approve-sku-title" style={{ margin:0, fontSize:16, fontWeight:700, display:'flex', alignItems:'center', gap:8 }}>
                  <ThumbsUp size={16} color="var(--fg-2e7d32)"/> Duyệt sản xuất — Tạo lệnh sản xuất
                </h3>
                <button onClick={() => setApproveTarget(null)} disabled={busy} aria-label="Đóng"
                  style={{ padding:4, background:'transparent', border:'none', cursor: busy ? 'not-allowed' : 'pointer' }}>
                  <X size={18} color="var(--text3)"/>
                </button>
              </div>

              {/* Đợt gộp: bấm Duyệt là duyệt TẤT CẢ SKU trong đợt cùng lúc. */}
              {pi.isMerged && (
                <div style={{ background:'var(--bg-f5f3ff)', border:'1px solid var(--fg-ddd6fe)', borderRadius:8, padding:'10px 14px', marginBottom:14, fontSize:12.5, color:'var(--fg-5b21b6)' }}>
                  <b>Đợt gộp {pi.displayCode || pi.code}</b> — duyệt sẽ cho sản xuất <b>cả {items.length} SKU</b> trong{' '}
                  {/* Luồng "Solve trước" (2026-09-30): phương án đã tính sẵn, duyệt KHÔNG chạy solver lại. */}
                  đợt và {pi.cuttingPlan ? (pi.cuttingPlan.source === 'IMPORT' ? 'dùng chung bảng cắt nhập từ tool bên dưới' : 'dùng chung phương án cắt đã tính bên dưới') : orderCutByImport(pi, cutSources) ? 'dùng chung một bảng cắt' : 'tính phương án cắt chung một lần'} cho cả nhóm:
                  <div style={{ marginTop:5, fontSize:12 }}>
                    {items.map((it: any) => it.productVariant?.mfgProduct?.factoryCode ?? '—').join(' · ')}
                  </div>
                </div>
              )}

              {/* Nhắc lại ngay trước nút bấm - đây là thứ Sếp đang thật sự chấp thuận về mặt tiền. */}
              {solverOverrideNote(pi, true)}
              <CuttingPlanNote key={pi.cuttingPlan?.proposalId} plan={pi.cuttingPlan} isMobile={isMobile} machine={pi.solverMachine} />

              {/* PI + hạn hoàn thành */}
              <div style={{ display:'flex', gap:10, marginBottom:14 }}>
                <div style={{ flex:1, minWidth:0, background:'var(--surface2)', borderRadius:8, padding:'8px 14px' }}>
                  <div style={{ fontSize:11, color:'var(--text3)', fontWeight:600, marginBottom:2 }}>Mã lệnh</div>
                  <LenhCode pi={pi} />
                </div>
                <div style={{ flex:1, minWidth:0, background:'var(--surface2)', borderRadius:8, padding:'8px 14px' }}>
                  <div style={{ fontSize:11, color:'var(--text3)', fontWeight:600, marginBottom:2 }}>Hạn hoàn thành</div>
                  <div style={{ fontWeight:700, fontSize:14, color:'var(--fg-1d4ed8)', display:'flex', alignItems:'baseline', gap:6, flexWrap:'wrap' }}><PiDeadlineText pi={pi} /></div>
                </div>
              </div>

              {/* Danh sách SKU sẽ duyệt */}
              <div style={{ display:'flex', flexDirection:'column', gap:8, marginBottom:14, maxHeight:220, overflowY:'auto' }}>
                {items.map((item: any, i: number) => (
                  <div key={item.id ?? i} style={{ border:'1px solid var(--border)', borderRadius:8, padding:'10px 12px' }}>
                    <div style={{ display:'flex', alignItems:'center', gap:8, flexWrap:'wrap' }}>
                      <span style={{ fontWeight:700, fontSize:14, color:'var(--fg-0369a1)' }}>
                        {item.productVariant?.mfgProduct?.factoryCode ?? '—'}
                      </span>
                      {item.productVariant?.mfgProduct?.name && <span style={{ fontSize:13, color:'var(--text2)' }}>{item.productVariant.mfgProduct.name}</span>}
                      <MaterialChoiceTags wire={item.wireMaterial} cushion={item.cushionMaterial} />
                    </div>
                    <div style={{ display:'flex', gap:6, marginTop:5, flexWrap:'wrap', alignItems:'center' }}>
                      {/* Phần A – Đợt 2 */}
                      {item.lsxCode && <span style={{ fontSize:11, fontWeight:700, color:'var(--fg-1d4ed8)', background:'var(--bg-dbeafe)', padding:'2px 8px', borderRadius:10, wordBreak:'break-word' }} title="Số lệnh sản xuất của nhà máy">LSX {item.lsxCode}</span>}
                      {item.quantity != null && <span style={{ fontSize:11, color:'var(--text3)', background:'var(--surface2)', padding:'2px 8px', borderRadius:10 }}>×{item.quantity.toLocaleString('vi-VN')}</span>}
                      {item.productVariant?.colorCode && <span style={{ fontSize:11, color:'var(--text3)', background:'var(--surface2)', padding:'2px 8px', borderRadius:10 }}>{item.productVariant.colorCode}</span>}
                      <WorkshopChip workshop={item.workshop} />
                    </div>
                    <div style={{ marginTop:4 }}><ContainerLoadHint containerLoad={item.containerLoad} qty={item.quantity} /></div>
                  </div>
                ))}
              </div>

              {/* Hệ quả của hành động */}
              <div style={{ display:'flex', gap:8, alignItems:'flex-start', background:'var(--bg-f0fdf4)', border:'1px solid var(--fg-bbf7d0)', borderRadius:8, padding:'10px 12px', fontSize:12, color:'var(--fg-166534)' }}>
                <CheckCircle2 size={14} style={{ flexShrink:0, marginTop:1 }}/>
                <span>
                  Duyệt sẽ tạo lệnh sản xuất cho {items.length > 1 ? 'cả ' + items.length + ' SKU' : 'SKU này'} — không thể hoàn tác. Xưởng làm được sau khi QLSX bấm “Bắt đầu”.
                </span>
              </div>

              {/* Actions */}
              <div style={{ display:'flex', justifyContent:'flex-end', gap:8, marginTop:16 }}>
                <button onClick={() => setApproveTarget(null)} disabled={busy}
                  style={{ padding:'9px 18px', background:'transparent', border:'1px solid var(--border)', borderRadius:'var(--radius)', fontSize:13, cursor: busy ? 'not-allowed' : 'pointer', color:'var(--text2)' }}>
                  Hủy
                </button>
                <button onClick={() => handleApproveItem(pi)} disabled={busy}
                  style={{ display:'inline-flex', alignItems:'center', gap:6, padding:'9px 20px', background:ACCENT_SOLID, border:'none', borderRadius:'var(--radius)', fontSize:13, fontWeight:700, cursor: busy ? 'not-allowed' : 'pointer', color:'#fff', opacity: busy ? 0.7 : 1 }}>
                  <ThumbsUp size={15}/> {busy ? 'Đang duyệt...' : 'Xác nhận duyệt'}
                </button>
              </div>
            </div>
          </DialogOverlay>
        )
      })()}

      {/* Từ chối SKU */}
      {rejectTarget && (
        <DialogOverlay onClose={rejecting ? undefined : () => { setRejectTarget(null); setRejectReason('') }}
          style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.45)', display:'flex', alignItems:'center', justifyContent:'center', zIndex:1100, padding:16 }}>
          <div onClick={e => e.stopPropagation()}
            style={{ background:'var(--surface)', borderRadius:'var(--radius-lg)', padding: isMobile ? 16 : 24, width:420, maxWidth:'100%', boxShadow:'0 8px 32px rgba(0,0,0,0.22)' }}>
            <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:14 }}>
              <h3 style={{ margin:0, fontSize:16, fontWeight:700, display:'flex', alignItems:'center', gap:8 }}>
                {rejectAsKhsxReturn
                  ? <><Undo2 size={16} color="var(--fg-b91c1c)"/> {rejectToTool ? 'Trả lệnh về chờ nhập bảng cắt' : 'Trả lệnh về Tối ưu cắt sắt'}</>
                  : <><ThumbsDown size={16} color="var(--fg-b91c1c)"/> Từ chối sản xuất</>}
              </h3>
              <button onClick={() => { setRejectTarget(null); setRejectReason('') }} disabled={rejecting}
                style={{ padding:4, background:'transparent', border:'none', cursor:'pointer' }}>
                <X size={18} color="var(--text3)"/>
              </button>
            </div>
            {(() => {
              // Từ chối ở BẤT KỲ cấp nào (QLSX hay Sếp, PI thường hay gộp) giờ đều là hành động
              // PHÁ HUỶ giống nhau (2026-08-28, thống nhất hành vi QLSX với Sếp đã có từ trước):
              // PI bị xoá, SKU trả về "chưa gom" để hiện lại ở "Tối ưu cắt sắt" - không còn ca nào
              // "SKU ở lại PI, gửi lại được ngay" như QLSX từ chối trước đây. Luôn cảnh báo rõ
              // trước khi bấm, kèm danh sách SKU bị ảnh hưởng - cùng 1 khối cho mọi trường hợp.
              const status = isBoss ? 'WAITING_BOSS' : 'WAITING_QLSX'
              const pending: any[] = rejectAsKhsxReturn
                ? (rejectTarget.items ?? [])
                : (rejectTarget.items ?? []).filter((it: any) => it.prodApproval?.status === status)
              const codes = pending.map((it: any) => it.productVariant?.mfgProduct?.factoryCode ?? '—').join(' · ')
              if (rejectAsKhsxReturn) return (
                <div style={{ fontSize:13, color:'var(--text2)', marginBottom:10 }}>
                  <div style={{ background:'var(--bg-fef2f2)', border:'1px solid var(--fg-fecaca)', borderRadius:8, padding:'10px 12px', color:'var(--fg-991b1b)' }}>
                    Trả về sẽ <b>xoá lệnh sản xuất {rejectTarget.displayCode || rejectTarget.code}</b> (chưa gửi Sếp) và đưa{' '}
                    {pending.length > 1 ? <b>{pending.length} SKU</b> : '1 SKU'}{' '}{rejectToTool ? 'về chờ nhập bảng cắt' : 'về màn "Tối ưu cắt sắt"'} kèm lý do. {rejectToTool ? 'Bảng cắt của lệnh bỏ đi - thống kê Phôi nhập lại, rồi KHSX tạo lệnh lại' : 'Phương án cắt của lệnh bỏ đi - QLSX tính lại, rồi KHSX tạo lệnh lại'} (số LSX đã nhập vẫn giữ).
                    <div style={{ marginTop:5, fontSize:12 }}>{codes}</div>
                  </div>
                </div>
              )
              return (
                <div style={{ fontSize:13, color:'var(--text2)', marginBottom:10 }}>
                  <div style={{ background:'var(--bg-fef2f2)', border:'1px solid var(--fg-fecaca)', borderRadius:8, padding:'10px 12px', color:'var(--fg-991b1b)' }}>
                    Từ chối sẽ <b>xoá lệnh sản xuất {rejectTarget.displayCode || rejectTarget.code}</b> và trả{' '}
                    {pending.length > 1 ? <b>{pending.length} SKU</b> : '1 SKU'} về đơn hàng gốc kèm
                    lý do. {rejectToTool
                      ? 'Bảng cắt của lệnh bỏ đi: thống kê Phôi nhập lại, rồi KHSX tạo lệnh lại.'
                      : `KHSX sẽ thấy ${pending.length > 1 ? 'chúng' : 'nó'} lại ở màn "Tối ưu cắt sắt" để gộp/cắt lại từ đầu.`}
                    <div style={{ marginTop:5, fontSize:12 }}>{codes}</div>
                  </div>
                </div>
              )
            })()}
            <textarea
              value={rejectReason}
              onChange={e => setRejectReason(e.target.value)}
              placeholder={rejectAsKhsxReturn ? (rejectToTool ? 'Nhập lý do trả về (VD: tồn kho đổi, cần nhập lại bảng cắt)...' : 'Nhập lý do trả về (VD: tồn kho đổi, cần tính lại)...') : 'Nhập lý do từ chối...'}
              rows={3}
              autoFocus
              style={{ width:'100%', padding:'8px 10px', border:'1px solid var(--border)', borderRadius:6, fontSize:13, background:'var(--surface)', color:'var(--text)', boxSizing:'border-box', resize:'vertical' }}
            />
            <div style={{ display:'flex', justifyContent:'flex-end', gap:8, marginTop:16 }}>
              <button onClick={() => { setRejectTarget(null); setRejectReason('') }} disabled={rejecting}
                style={{ padding:'9px 18px', background:'transparent', border:'1px solid var(--border)', borderRadius:'var(--radius)', fontSize:13, cursor:'pointer', color:'var(--text2)' }}>
                Hủy
              </button>
              <button onClick={handleRejectItem} disabled={rejecting || !rejectReason.trim()}
                style={{ display:'flex', alignItems:'center', gap:6, padding:'9px 20px', background:'var(--bg-b91c1c)', border:'none', borderRadius:'var(--radius)', fontSize:13, fontWeight:700, cursor: (rejecting || !rejectReason.trim()) ? 'not-allowed' : 'pointer', color:'#fff', opacity: (rejecting || !rejectReason.trim()) ? 0.6 : 1 }}>
                {rejectAsKhsxReturn ? <Undo2 size={15}/> : <ThumbsDown size={15}/>} {rejecting ? 'Đang gửi...' : rejectAsKhsxReturn ? 'Trả lệnh về' : 'Từ chối'}
              </button>
            </div>
          </div>
        </DialogOverlay>
      )}

      {/* Modal sửa timeline PI */}
      {editingPI && (
        <DialogOverlay onClose={savingPI ? undefined : () => { setEditingPI(null) }}
          style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.45)', display:'flex', alignItems:'center', justifyContent:'center', zIndex:1000, padding:16 }}>
          <div onClick={e => e.stopPropagation()}
            style={{ background:'var(--surface)', borderRadius:'var(--radius-lg)', padding: isMobile ? 16 : 28, width:560, maxWidth:'100%', maxHeight:'90dvh', overflowY:'auto', boxShadow:'0 8px 32px rgba(0,0,0,0.22)' }}>

            {/* Header */}
            <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:20 }}>
              <h3 style={{ margin:0, fontSize:16, fontWeight:700, display:'flex', alignItems:'center', gap:8, flexWrap:'wrap' }}>
                <CalendarClock size={16} color="var(--module-accent, var(--blue))"/> Sửa thời hạn — <span style={{ fontWeight:600 }}>{getLsxCode(editingPI)}</span>
              </h3>
              <button onClick={() => setEditingPI(null)} disabled={savingPI}
                style={{ padding:4, background:'transparent', border:'none', cursor:'pointer' }}>
                <X size={18} color="var(--text3)"/>
              </button>
            </div>

            {/* SKU timelines */}
            <div style={{ display:'flex', flexDirection:'column', gap:12, marginBottom:16 }}>
              {(Array.isArray(editingPI.items) ? editingPI.items : []).map((item: any, idx: number) => {
                const code = item.productVariant?.mfgProduct?.factoryCode ?? '—'
                const name = item.productVariant?.mfgProduct?.name ?? ''
                const qty  = item.quantity
                const vals: EditVals = editValues.items[idx] ?? EMPTY_EDIT_VALS
                const est = editEstimated[idx]
                const lockedAll = itemDeadlineState(item) === 'ENDED' || itemDeadlineState(item) === 'PENDING' || itemDeadlineState(item) === 'STARTED'
                const lockDelivery = lockedAll || itemDeadlineState(item) === 'APPROVED'
                // Ô còn là đề xuất (chưa lưu, chưa sửa) hiện viền/nền nhạt hơn + nhãn "đề xuất" — cùng quy ước với bảng SKU
                // timeline, để người dùng biết giá trị nào là gợi ý, giá trị nào đã chốt thật.
                const isEstimate = (field: string, touched: Set<string> = editTouched) =>
                  !!est?.[field as EditField] && !touched.has(`${idx}:${field}`)
                const estOf = (touched: Set<string>) => (f: EditField) => isEstimate(f, touched)
                // Phần A – Đợt 3: mốc đề xuất theo năng lực từ CÁC Ô ĐÃ CHỐT (đã lưu hoặc vừa sửa tay) + hạn giao trong ô.
                const sug = recalcDates(item, vals, estOf(editTouched), tlCtx)
                const x = sug?.frameDays ?? 1
                const xPack = sug?.packagingDays ?? 1
                const labels = offsetLabels(x, xPack)
                // Ô đã chốt: "đề xuất" tính bỏ chính ô đó ra (tính theo các ô chốt còn lại); ô chưa chốt: chính là giá trị đang hiện.
                const proposal = (field: EditField): string => {
                  const dateKey = FORM_TO_DATE[field]
                  if (!dateKey) return ''
                  const s = SAVED_KEYS.some(([k]) => k === field) ? recalcDates(item, vals, estOf(editTouched), tlCtx, field) : sug
                  return s ? s.dates[dateKey] : ''
                }
                const setField = (field: EditField, val: string) => {
                  const touched = new Set(editTouched).add(`${idx}:${field}`)
                  let next: EditVals = { ...vals, [field]: val }
                  // Phần A – Đợt 9 phần 2 (Q9-1): dời 1 mốc sản xuất thì các mốc sản xuất sau tự dời cùng số ngày (chỉ dòng sửa được; mốc chưa lưu không tự dời).
                  let autoNow: Partial<Record<DeadlineFormField, number>> = {}
                  const prevAuto = new Set(DEADLINE_FORM_FIELDS.filter((f) => editAuto[`${idx}:${f}`] !== undefined))
                  if (!lockedAll) {
                    const touchedFields = new Set(DEADLINE_FORM_FIELDS.filter((f) => touched.has(`${idx}:${f}`)))
                    const shifted = applyFormAutoShift({ saved: savedFormValues(item), vals: next, touched: touchedFields, prevAuto })
                    next = shifted.vals
                    autoNow = shifted.auto
                  }
                  // Đổi ô chốt (Bắt đầu Phôi, Phôi xong, Khung, Bắt đầu đóng gói, Đóng gói xong, hạn giao) hoặc có ô tự dời đổi: mọi ô còn là đề xuất tính lại.
                  if (RECALC_TRIGGERS.includes(field) || Object.keys(autoNow).length > 0 || prevAuto.size > 0) {
                    const sg = recalcDates(item, next, estOf(touched), tlCtx)
                    if (sg) for (const f of Object.keys(next) as EditField[]) {
                      const k = FORM_TO_DATE[f]
                      if (k && isEstimate(f, touched)) next[f] = sg.dates[k]
                    }
                  }
                  setEditValues(prev => ({ ...prev, items: prev.items.map((it, i) => (i === idx ? next : it)) }))
                  setEditAuto(prev => {
                    const rest = Object.fromEntries(Object.entries(prev).filter(([k]) => !k.startsWith(`${idx}:`)))
                    for (const [f, d] of Object.entries(autoNow)) rest[`${idx}:${f}`] = d as number
                    return rest
                  })
                  setEditTouched(touched)
                  // Câu lỗi BE của lần lưu trước nói về giá trị CŨ - sửa tiếp thì bỏ đi, khỏi đọc nhầm.
                  setEditError('')
                }
                // Dòng dưới ô: ngày kiểu ngày/tháng kèm thứ (ô chọn ngày hiện theo ngôn ngữ trình duyệt, có máy ra tháng/ngày).
                // Ô đã chốt mà khác ngày đề xuất thì có nút "đề xuất …" để điền nhanh - vẫn phải bấm Lưu mới ghi.
                const dayLine = (field: EditField) => {
                  const value = vals[field] ?? ''
                  const p = proposal(field)
                  const showHint = !lockedAll && !isEstimate(field) && !!value && !!p && p !== value
                  const isFinished = field === 'finishedMaterialDeadline'
                  const dateKey = FORM_TO_DATE[field]
                  const offsetText = isFinished ? FINISHED_MATERIAL_OFFSET_LABEL : dateKey ? labels[dateKey] : undefined
                  // Hạn vật tư: thêm dòng "về từ" = hạn − N (khung: mặc định 4; còn lại: mặc định 6; chỉ hiển thị, đi theo ngày trong ô kể cả khi sửa tay).
                  const arrivalN = isFinished ? capParams.finishedMaterialEarliestArrivalDays : capParams.materialEarliestArrivalDays
                  const arrival = field === 'materialDeadline' || isFinished ? materialArrivalFrom(value, arrivalN) : null
                  // Ngày trong ô đã qua so với hôm nay: chữ đỏ + "Quá hạn N ngày" (test tay 09/11 điểm 14) - chỉ hiển thị, không chặn.
                  const lateDays = value ? overdueDays(new Date(`${value}T00:00:00`)) : 0
                  return (
                    <div style={{ flex:1, minWidth:0, fontSize:10.5, color: lateDays > 0 ? 'var(--red)' : 'var(--text3)', fontWeight: lateDays > 0 ? 700 : undefined, lineHeight:'16px' }}>
                      {fmtDayVN(value)}
                      {lateDays > 0 && <> · Quá hạn {lateDays} ngày</>}
                      {isEstimate(field) && p && offsetText && <> · {offsetText}</>}
                      {showHint && <> · <button type="button" onClick={() => setField(field, p)}
                        title="Điền ngày đề xuất theo năng lực (vẫn phải bấm Lưu)"
                        style={{ border:'none', background:'none', padding:0, color:'var(--fg-1d4ed8)', fontSize:10.5, cursor:'pointer', textDecoration:'underline', textUnderlineOffset:2 }}>
                        đề xuất {p.slice(8, 10)}/{p.slice(5, 7)}
                      </button></>}
                      {arrival && <div title={`Ngày sớm nhất hàng được về (hạn chót − ${arrivalN})`}>về từ {fmtDayVN(arrival)}</div>}
                    </div>
                  )
                }
                // Nút phụ (Phôi/Hàn/Sơn của Khung) nằm ở dòng ngày DƯỚI ô, không chung dòng nhãn: chung dòng thì khung hẹp
                // nhãn "Khung cơ khí" bị đẩy xuống 2 dòng, ô lệch hàng với các ô bên cạnh. Nhãn dài (2 mốc vật tư) được xuống
                // 2 dòng: chừa sẵn chiều cao 2 dòng cho MỌI nhãn để các ô cùng hàng vẫn thẳng nhau.
                const dateInput = (label: string, field: EditField, extra?: React.ReactNode, hint?: string) => (
                  <div style={{ flex:'1 1 120px', minWidth:0 }}>
                    <div title={hint} style={{ fontSize:10, color:'var(--text3)', fontWeight:600, marginBottom:4, lineHeight:'13px', minHeight:26, display:'flex', alignItems:'flex-end' }}>
                      <span>{label}{isEstimate(field) && <span style={{ fontStyle:'italic' }}> (đề xuất)</span>}{editAuto[`${idx}:${field}`] !== undefined && <span style={{ fontStyle:'italic', fontWeight:400, color:'var(--fg-1d4ed8)', opacity:0.85 }}> ({autoShiftLabel(editAuto[`${idx}:${field}`])})</span>}</span>
                    </div>
                    <input type="date" value={vals[field] ?? ''} disabled={lockedAll}
                      onChange={e => setField(field, e.target.value)}
                      style={{ width:'100%', padding:'5px 6px', border:`1px solid ${isEstimate(field) || lockedAll ? 'var(--border)' : 'var(--fg-1d4ed8)'}`, borderRadius:5, fontSize:12, background: lockedAll ? 'var(--surface2)' : 'var(--surface)', color: isEstimate(field) || lockedAll ? 'var(--text3)' : 'var(--text)', boxSizing:'border-box', cursor: lockedAll ? 'not-allowed' : undefined }}
                    />
                    <div style={{ display:'flex', alignItems:'center', gap:6, marginTop:3, minHeight:18 }}>
                      {dayLine(field)}
                      {extra}
                    </div>
                  </div>
                )
                // Dòng thông tin số ngày dưới hạn giao (v8 10.16) + nguồn của N.
                const loadCont: number | null | undefined = item.containerLoad?.loadCont
                const hasLoad = typeof loadCont === 'number' && loadCont > 0
                // Phần A – Đợt 9 (YC2): Kết thúc / đang chờ Sếp duyệt lại -> khoá mọi ô; Sếp đã duyệt -> chỉ khoá hạn giao (lưu sẽ gửi Sếp duyệt lại).
                const dlState = itemDeadlineState(item)
                const pend = item.pendingDeadlineChange as { requestId: string; requestedAt: string; changes: { key: string; label: string; from: string | null; to: string | null }[] } | null | undefined
                const mode = modeOfWorkshop(item.workshop, workshops)
                const wsName: string = item.workshop?.name ?? DEFAULT_WORKSHOP_NAME
                const capText = mode === 'DAYS_PER_CONT' ? `${fmtVN(capParams.daysPerContPhuocAn)} ngày/cont` : `${fmtVN(capParams.capacityContPerDay)} cont/ngày`
                const ddmm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`
                const nFrom = !sug ? '' : sug.nSource === 'PHOI_START'
                  ? (editTouched.has(`${idx}:PHOI_START`) ? 'Bắt đầu Phôi vừa nhập' : 'Bắt đầu Phôi đã lưu')
                  : sug.nSource === 'FRAME_PHOI' ? `Phôi xong ${ddmm(vals.PHOI)}`
                  : sug.nSource === 'FRAME' ? `Khung cơ khí ${ddmm(vals.FRAME)}`
                  : `hạn giao ${ddmm(vals.deliveryDeadline)} (đóng gói xong trước 3 ngày)`
                const orderErrs = orderErrorsByRow[idx] ?? []
                return (
                  <div key={idx} style={{ border:'1px solid var(--border)', borderRadius:8, overflow:'hidden' }}>
                    <div style={{ background:'var(--surface2)', padding:'7px 12px', display:'flex', alignItems:'center', gap:8, flexWrap:'wrap' }}>
                      <span style={{ fontWeight:700, fontSize:13, color:'var(--fg-0369a1)' }}>{code}</span>
                      {name && <span style={{ fontSize:12, color:'var(--text2)' }}>{name}</span>}
                      <MaterialChoiceTags wire={item.wireMaterial} cushion={item.cushionMaterial} />
                      {item.lsxCode && <span title="Số lệnh sản xuất của nhà máy" style={{ fontSize:11, fontWeight:700, color:'var(--fg-1d4ed8)', background:'var(--bg-dbeafe)', padding:'1px 8px', borderRadius:10 }}>LSX {item.lsxCode}</span>}
                      {qty != null && <span style={{ marginLeft:'auto', fontSize:11, color:'var(--text3)', background:'var(--surface)', padding:'1px 8px', borderRadius:10 }}>×{qty.toLocaleString('vi-VN')}</span>}
                      {item.id != null && (
                        <button type="button" onClick={() => setHistoryTarget({ itemId: String(item.id), title: [item.lsxCode, code].filter(Boolean).join(' · ') })}
                          title="Xem các lần đổi mốc của dòng này"
                          style={{ display:'inline-flex', alignItems:'center', gap:4, padding:'2px 8px', border:'1px solid var(--border)', borderRadius:10, background:'var(--surface)', color:'var(--text2)', fontSize:11, fontWeight:600, cursor:'pointer', marginLeft: qty != null ? 0 : 'auto' }}>
                          <History size={11}/> Lịch sử đổi mốc
                        </button>
                      )}
                    </div>
                    <div style={{ padding:'12px', display:'flex', flexDirection:'column', gap:10 }}>
                      {/* Phần A – Đợt 9 (YC2): trạng thái đổi mốc của dòng */}
                      {dlState === 'ENDED' && (
                        <div role="status" style={{ fontSize:12, fontWeight:600, color:'var(--text3)', background:'var(--surface2)', borderRadius:6, padding:'7px 10px' }}>
                          Đã kết thúc — lệnh này không sửa mốc được nữa.
                        </div>
                      )}
                      {dlState === 'STARTED' && (
                        <div role="status" style={{ fontSize:12, fontWeight:600, color:'var(--text3)', background:'var(--surface2)', borderRadius:6, padding:'7px 10px' }}>
                          {FLOOR_STARTED_TEXT}
                        </div>
                      )}
                      {dlState === 'APPROVED' && (
                        <div role="status" style={{ fontSize:12, color:'var(--fg-1d4ed8)', background:'var(--bg-dbeafe)', borderRadius:6, padding:'7px 10px', overflowWrap:'anywhere' }}>
                          Lệnh đã Sếp duyệt – lưu sẽ gửi Sếp duyệt lại, mốc cũ vẫn chạy tới khi Sếp duyệt. Hạn giao không sửa được.
                        </div>
                      )}
                      {dlState === 'PENDING' && pend && (
                        <div role="status" style={{ fontSize:12, color:'var(--fg-b45309)', background:'var(--bg-fef3c7)', borderRadius:6, padding:'8px 10px', overflowWrap:'anywhere' }}>
                          <div style={{ display:'flex', alignItems:'center', gap:8, flexWrap:'wrap' }}>
                            <b>Chờ Sếp duyệt lại</b>
                            <span style={{ fontSize:11 }}>gửi lúc {fmtDateTime(pend.requestedAt)}</span>
                            <button type="button" onClick={() => setCancelReqTarget({ requestId: pend.requestId, label: [item.lsxCode, code].filter(Boolean).join(' · ') })}
                              style={{ marginLeft:'auto', padding:'3px 10px', border:'1px solid var(--fg-b45309)', borderRadius:6, background:'var(--surface)', color:'var(--fg-b45309)', fontSize:11.5, fontWeight:700, cursor:'pointer' }}>
                              Huỷ yêu cầu
                            </button>
                          </div>
                          <ul style={{ margin:'6px 0 0', paddingLeft:18, lineHeight:1.55 }}>
                            {pend.changes.map((c) => <li key={c.key}>{fmtChange(c)}</li>)}
                          </ul>
                          {isFloorStarted(item.floorStage) && <div style={{ marginTop:4, fontWeight:700 }}>Lệnh đã bắt đầu cắt phôi – Sếp không duyệt được nữa, nên Huỷ yêu cầu.</div>}
                          <div style={{ marginTop:4, fontSize:11 }}>Mốc cũ vẫn chạy tới khi Sếp duyệt. Muốn sửa tiếp thì Huỷ yêu cầu trước.</div>
                        </div>
                      )}
                      {/* Hạn giao hàng riêng cho SKU này */}
                      <div>
                        <div style={{ fontSize:10, color:'var(--fg-1d4ed8)', fontWeight:700, marginBottom:4 }}>Hạn giao hàng{isEstimate('deliveryDeadline') && <span style={{ fontStyle:'italic', fontWeight:400 }}> (từ PO)</span>}{lockDelivery && <span style={{ fontWeight:400, color:'var(--text3)' }}> (chỉ xem)</span>}</div>
                        <input type="date" value={vals.deliveryDeadline ?? ''} disabled={lockDelivery}
                          onChange={e => setField('deliveryDeadline', e.target.value)}
                          style={{ width:'100%', padding:'5px 8px', border:`1px solid ${isEstimate('deliveryDeadline') || lockDelivery ? 'var(--border)' : 'var(--fg-1d4ed8)'}`, borderRadius:5, fontSize:12, background: lockDelivery ? 'var(--surface2)' : 'var(--surface)', color: isEstimate('deliveryDeadline') || lockDelivery ? 'var(--text3)' : 'var(--text)', boxSizing:'border-box', cursor: lockDelivery ? 'not-allowed' : undefined }}
                        />
                        <div style={{ display:'flex', marginTop:3 }}>{dayLine('deliveryDeadline')}</div>
                      </div>
                      <div style={{ fontSize:11.5, color: hasLoad ? 'var(--text2)' : 'var(--fg-b45309)', background: hasLoad ? 'var(--surface2)' : 'var(--bg-fef3c7)', borderRadius:6, padding:'6px 10px', overflowWrap:'anywhere' }}>
                        {hasLoad ? (
                          <div>
                            {fmtVN(qty ?? 0, 0)} bộ · load cont {fmtVN(loadCont!)} = {fmtVN((qty ?? 0) / loadCont!)} cont → Phôi, Hàn, Sơn mỗi công đoạn <b>{x} ngày</b> ({wsName}, {capText}) · Đóng gói <b>{xPack} ngày</b>
                          </div>
                        ) : (
                          <div>SKU chưa có load cont - số ngày tạm tính 1 (nhập load cont ở Chi tiết SKU / tab Bao bì định mức)</div>
                        )}
                        {!lockedAll && (
                          <div style={{ marginTop:4 }}>
                            Dời 1 mốc sản xuất thì các mốc sau tự dời cùng số ngày (Mua VT, hạn giao không dời). Muốn giữ mốc nào thì sửa lại ô đó.
                          </div>
                        )}
                        {sug && (
                          <div style={{ marginTop:4 }}>
                            Bắt đầu Phôi{sug.nSource === 'PHOI_START' ? '' : ' đề xuất'} (N): <b>{fmtDayVN(sug.n)}</b>, tính từ {nFrom}.{dlState === 'FREE' && ' Sửa ô nào thì lưu ô đó; Bắt đầu Phôi và Bắt đầu đóng gói luôn được lưu.'}{dlState === 'APPROVED' && ' Chỉ ô bạn sửa (và ô tự dời theo) mới được gửi Sếp duyệt.'}
                          </div>
                        )}
                      </div>
                      {/* Thứ tự đọc: [Mua VT khung & đan, Bắt đầu Phôi, Khung cơ khí (nút mở Phôi/Hàn/Sơn xong)] / [Nhập đan, Chuyền kiểm, Mua VT còn lại] /
                          [Bắt đầu đóng gói, Đóng gói xong]. Mỗi lưới cố định 3 cột (điện thoại 2 cột) nên ô thẳng hàng; ô Phôi/Hàn/Sơn xong mở ra
                          NGAY DƯỚI hàng có Khung cơ khí. 2026-09-11 lần 2: mỗi mốc con chỉ còn 1 deadline - xem SUB_STAGE_DEFS. */}
                      <div style={{ display:'grid', gridTemplateColumns: isMobile ? 'repeat(2, minmax(0, 1fr))' : 'repeat(3, minmax(0, 1fr))', gap:8 }}>
                        {dateInput(MATERIAL_MILESTONES.materialDeadline.short, 'materialDeadline', undefined, MATERIAL_MILESTONES.materialDeadline.hint)}
                        {dateInput('Bắt đầu Phôi', 'PHOI_START')}
                        {dateInput('Khung cơ khí', 'FRAME', (
                          <button type="button"
                            onClick={() => setExpandedFrame(prev => ({ ...prev, [idx]: !prev[idx] }))}
                            aria-expanded={!!expandedFrame[idx]}
                            style={{ display:'inline-flex', alignItems:'center', gap:2, flex:'none', padding:'1px 6px', border:'1px solid var(--border)', borderRadius:4, background:'var(--surface)', color:'var(--text2)', fontSize:10, fontWeight:600, cursor:'pointer', whiteSpace:'nowrap' }}>
                            Phôi/Hàn/Sơn {expandedFrame[idx] ? <ChevronUp size={11}/> : <ChevronDown size={11}/>}
                          </button>
                        ))}
                      </div>
                      {expandedFrame[idx] && (
                        <div style={{ display:'flex', gap:8, flexWrap:'wrap', paddingLeft:12, borderLeft:'2px solid var(--border)' }}>
                          {SUB_STAGE_DEFS.map(({ field, label }) => (
                            <div key={field} style={{ flex:'1 1 110px', minWidth:0, display:'flex' }}>{dateInput(`${label} xong`, field)}</div>
                          ))}
                        </div>
                      )}
                      <div style={{ display:'grid', gridTemplateColumns: isMobile ? 'repeat(2, minmax(0, 1fr))' : 'repeat(3, minmax(0, 1fr))', gap:8 }}>
                        {/* Chỉ lệnh Phú Tài mới có mốc này; lệnh khác lỡ có ngày cũ thì vẫn hiện để còn thấy/sửa. */}
                        {(item.workshop?.code === 'PHU_TAI' || !!vals.OUTSOURCE_FRAME) && dateInput('Phú Tài giao khung', 'OUTSOURCE_FRAME')}
                        {dateInput('Nhập đan', 'WEAVING')}
                        {dateInput('Bắt đầu lắp ráp (hàng gỗ)', 'ASSEMBLY_START')}
                        {dateInput('Lắp xong (hàng gỗ)', 'ASSEMBLY_DONE')}
                        {dateInput('Chuyền kiểm', 'TRANSFER_CHECK')}
                        {dateInput(MATERIAL_MILESTONES.finishedMaterialDeadline.short, 'finishedMaterialDeadline', undefined, MATERIAL_MILESTONES.finishedMaterialDeadline.hint)}
                      </div>
                      <div style={{ display:'grid', gridTemplateColumns: isMobile ? 'repeat(2, minmax(0, 1fr))' : 'repeat(3, minmax(0, 1fr))', gap:8 }}>
                        {dateInput('Bắt đầu đóng gói', 'PACKAGING_START')}
                        {dateInput('Đóng gói xong', 'PACKAGING')}
                      </div>
                      {orderErrs.length > 0 && (
                        <div role="alert" style={{ fontSize:11.5, color:'var(--fg-b91c1c)', background:'var(--bg-fef2f2)', border:'1px solid var(--fg-fca5a5)', borderRadius:6, padding:'6px 10px', overflowWrap:'anywhere' }}>
                          <div style={{ fontWeight:700 }}>Thứ tự mốc ngược – sửa lại mới lưu được:</div>
                          {orderErrs.map((m) => <div key={m}>{m}</div>)}
                        </div>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>

            {editingPI && editCapWarnings.length > 0 && (
              <div role="status" style={{ marginBottom:16, fontSize:11.5, color:'var(--fg-b45309)', background:'var(--bg-fef3c7)', borderRadius:6, padding:'8px 12px', overflowWrap:'anywhere' }}>
                <div style={{ fontWeight:700, marginBottom:2 }}>Năng lực (chỉ cảnh báo)</div>
                {Array.from(new Set(editCapWarnings.map((w) => w.message))).slice(0, 8).map((m) => <div key={m}>{m}</div>)}
                {new Set(editCapWarnings.map((w) => w.message)).size > 8 && <div>… và {new Set(editCapWarnings.map((w) => w.message)).size - 8} cảnh báo khác</div>}
              </div>
            )}

            {/* Đợt gộp: luật mốc cần sắt. Vi phạm -> câu đỏ nêu SKU sớm/muộn nhất + khoá nút Lưu; đang
                đúng luật -> nhắc luật bằng dòng mờ để người dùng biết trước khi sửa. */}
            {editingPI.isMerged && mergeWindowDays != null && (
              steelNeedError ? (
                <div role="alert" style={{ marginBottom:16, padding:'8px 12px', background:'var(--bg-fef2f2)', border:'1px solid var(--fg-fca5a5)', borderRadius:6, fontSize:12, color:'var(--fg-b91c1c)' }}>
                  {steelNeedError}
                </div>
              ) : (
                <div style={{ marginBottom:16, fontSize:11.5, color:'var(--text3)' }}>
                  Đợt gộp: nên giữ mốc cần sắt (Mua VT khung & đan, chưa có thì Khung cơ khí) của các SKU gần nhau; không còn chặn theo số ngày chênh.
                </div>
              )
            )}

            {editError && (
              <div style={{ marginBottom:16, padding:'8px 12px', background:'var(--bg-fef2f2)', border:'1px solid var(--fg-fca5a5)', borderRadius:6, fontSize:12, color:'var(--fg-b91c1c)', whiteSpace:'pre-line', overflowWrap:'anywhere' }}>
                {editError}
              </div>
            )}

            {/* Actions */}
            <div style={{ display:'flex', justifyContent:'flex-end', gap:8 }}>
              <button onClick={() => setEditingPI(null)} disabled={savingPI}
                style={{ padding:'9px 18px', background:'transparent', border:'1px solid var(--border)', borderRadius:'var(--radius)', fontSize:13, cursor: savingPI ? 'not-allowed' : 'pointer', color:'var(--text2)' }}>
                Hủy
              </button>
              <button onClick={handleSavePI} disabled={savingPI || !!saveBlockedReason}
                title={saveBlockedReason ?? undefined}
                style={{ display:'inline-flex', alignItems:'center', gap:6, padding:'9px 20px', background:ACCENT_SOLID, border:'none', borderRadius:'var(--radius)', fontSize:13, fontWeight:700, cursor: (savingPI || saveBlockedReason) ? 'not-allowed' : 'pointer', color:'#fff', opacity: (savingPI || saveBlockedReason) ? 0.5 : 1 }}>
                {savingPI ? 'Đang lưu...' : 'Lưu'}
              </button>
            </div>
          </div>
        </DialogOverlay>
      )}

      {/* Phần A – Đợt 9 (YC2): xác nhận Huỷ yêu cầu đổi mốc đang chờ Sếp */}
      {cancelReqTarget && (
        <DialogOverlay onClose={cancellingReq ? undefined : () => { setCancelReqTarget(null) }} innerDialog
          style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.45)', display:'flex', alignItems:'center', justifyContent:'center', zIndex:1200, padding:16 }}>
          <div onClick={e => e.stopPropagation()} role="alertdialog" aria-label="Huỷ yêu cầu đổi mốc"
            style={{ background:'var(--surface)', borderRadius:'var(--radius-lg)', padding: isMobile ? 16 : 22, width:420, maxWidth:'100%', boxShadow:'0 8px 32px rgba(0,0,0,0.22)' }}>
            <h3 style={{ margin:'0 0 10px', fontSize:15, fontWeight:700 }}>Huỷ yêu cầu đổi mốc?</h3>
            <p style={{ margin:'0 0 16px', fontSize:13, color:'var(--text2)', lineHeight:1.5 }}>
              Yêu cầu của <b>{cancelReqTarget.label}</b> sẽ bị rút lại, Sếp không còn thấy nữa. Mốc hiện tại giữ nguyên và dòng này sửa lại được ngay.
            </p>
            <div style={{ display:'flex', justifyContent:'flex-end', gap:8 }}>
              <button onClick={() => setCancelReqTarget(null)} disabled={cancellingReq}
                style={{ padding:'8px 16px', background:'transparent', border:'1px solid var(--border)', borderRadius:'var(--radius)', fontSize:13, cursor:'pointer', color:'var(--text2)' }}>
                Giữ yêu cầu
              </button>
              <button onClick={handleCancelRequest} disabled={cancellingReq}
                style={{ padding:'8px 16px', background:'var(--fg-b91c1c)', border:'none', borderRadius:'var(--radius)', fontSize:13, fontWeight:700, cursor: cancellingReq ? 'not-allowed' : 'pointer', color:'#fff', opacity: cancellingReq ? 0.6 : 1 }}>
                {cancellingReq ? 'Đang huỷ...' : 'Huỷ yêu cầu'}
              </button>
            </div>
          </div>
        </DialogOverlay>
      )}

      {/* Phần A – Đợt 9 (YC2): lịch sử đổi mốc 1 dòng + xem trước Excel */}
      {historyTarget && <DeadlineHistoryModal itemId={historyTarget.itemId} title={historyTarget.title} onClose={() => setHistoryTarget(null)} />}
      {importFile && (
        <DeadlinePlanImportModal
          file={importFile}
          onClose={() => setImportFile(null)}
          onCommitted={(summary) => { setSaveNotice(summary); refetch() }}
        />
      )}
      {signedPlanFile && (
        <PlanFileImportModal
          file={signedPlanFile}
          onClose={() => setSignedPlanFile(null)}
          onCommitted={(summary) => { setSaveNotice(summary); refetch() }}
        />
      )}

      {/* Phần A – Đợt 2: KHSX đổi xưởng cơ khí cho cả lệnh (16/11/2026) */}
      {changeWorkshopPi && (
        <ChangeWorkshopDialog
          pi={changeWorkshopPi}
          waitingQlsx={hasItemWithStatus(changeWorkshopPi, 'WAITING_QLSX')}
          onClose={() => setChangeWorkshopPi(null)}
          onDone={() => { setChangeWorkshopPi(null); refetch() }}
        />
      )}

    </div>
  )
}
