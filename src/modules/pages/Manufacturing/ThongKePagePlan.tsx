import { useEffect, useMemo, useState } from 'react'
import { focusAttr, focusAttrAny, focusKey } from '../../../utils/notificationLink'
import { format } from 'date-fns'
import { AlertTriangle, ArrowLeft, CheckCircle2, ChevronLeft, ChevronRight, ClipboardCheck, Factory, PackageCheck, Pause, Play, Search, ShoppingCart, Square, Wrench, type LucideIcon } from 'lucide-react'
import { useConfirm } from '../../../hooks/useConfirm'
import { buildStartPrompt, shouldCheckBeforeStart, type StartPrompt } from './floorStartCheckModel'
import ReasonModal from '../../../components/ReasonModal'
import { useFetch } from '../../../hooks/useFetch'
import { useAuth } from '../../../context/AuthContext'
import { useWorkQueue } from '../../../context/WorkQueueContext'
import { useScopedWorkshop } from '../../../hooks/useScopedWorkshop'
import { getWorkshops } from '../../../services/workshops-api'
import { useIsMobile } from '../../../hooks/useMediaQuery'
import { errMsg } from '../../../utils/errors'
import * as api from '../../../services/api'
import { useInspection, type PurchaseProposal } from '../../../context/InspectionContext'
import type { Sku, MaterialChoice } from '../../../types/sku'
import MaterialChoiceTags from '../../../components/MaterialChoiceTags'
import { scopePurchasingRows } from '../../../utils/purchaseScope'
import LenhSanXuatBoard, { type BoardColumn } from '../../../components/sanxuat/LenhSanXuatBoard'
import { PROCESS_STEP_LABELS } from '../../../constants/processSteps'
import type { ProcessStep } from '../../../types/sku'
import { VatTuDetailBoard, PHOI_CFG, HAN_CFG, SON_CFG, VAT_TU_TP_CFG, lechOf, type ProcLine, type StageCfg } from '../../../components/sanxuat/core'
import type { ManhLine } from '../../../types/manh'
import ManhSkuDetail from '../InboundWarehouse/ManhSkuDetail'
import type { MockPiece } from '../../../lib/mock/chuyen-kiem-fixtures'
import { tabBtn, btnSecondary } from '../../../styles/buttons'
import { buttonStyle } from '../../../components/ui/Button'
import ProgressBar from '../../../components/ProgressBar'
import LoadErrorState from '../../../components/LoadErrorState'
import type { BePhoiProgressItem } from '../../../services/steel-issues-api'
import { mapBatchPlanToLines } from './batchPlanLines'
import { mapPhoiProgress, PhoiMaterialBoard, type PhoiMaterialView } from '../../../components/sanxuat/PhoiMaterialBoard'
import type { BeProductionBatchPlan } from '../../../services/production-batches-api'
import type { BeWeavingIssuePlanItem } from '../../../services/weaving-issues-api'
import type { BeTransferCheckPiece } from '../../../services/transfer-check-api'
import type { BePackagingProgress } from '../../../services/packaging-api'
import { useRealtimeRefetch } from '../../../realtime/hooks'
import { useUrlState } from '../../../hooks/useUrlState'
import MilestoneBoardView from './MilestoneBoardView'
import CapacityView from './CapacityView'
import PieceSyncView from './PieceSyncView'
import { BossPageHeader, UnderlineTabs } from '../Boss/bossUi'
import FilterPills from '../../../components/FilterPills'
import LenhCodeText from '../../../components/LenhCodeText'
// Phần A – Đợt 2: số LSX + xưởng cơ khí
import { lineCode, matchesLenhSearch } from '../../../utils/lenhCode'
import type { Workshop, WorkshopRef } from '../../../types/workshop'
import { useLsxPrefixes } from '../../../hooks/useLsxPrefixes'
import LsxCodeInput from '../../../components/LsxCodeInput'
import ChangeWorkshopDialog from '../../../components/ChangeWorkshopDialog'
import { canChangeWorkshop, WORKSHOP_LOCKED_TEXT } from '../../../components/changeWorkshopRules'
import { matchesPlanFilter, countPlanFilters, sortForPlanFilter, planFilterOptions, type PlanListFilter } from './planListFilter'
import { distinctSkuName } from './skuLabel'
import { isAwaitingFinish, pickCurrentStage, type ParallelStageInput } from './currentStagePick'
import { earliestOpenDeadline, isDeliveryOverdue } from './orderDeadline'

// ─── Types ───────────────────────────────────────────────────────────────────

type OrderStatus = 'PRODUCING' | 'DONE'
type MfgStage = 'PURCHASING' | 'FRAME' | 'WEAVING' | 'CHUYEN_KIEM' | 'PACKAGING'
// 'na' = KHÔNG ÁP DỤNG cho lệnh này (vd sản phẩm không có mảnh đan/không cần sơn) - khác 'pending' (có
// việc nhưng chưa làm). Bước 'na' bị bỏ khỏi phép tính % và điều kiện "Hoàn thành" (audit 2026-09-19 N2).
type SubStatus = 'done' | 'in-progress' | 'pending' | 'na'

// `ncc`/`unitPrice` đã gỡ 2026-08-27 cùng luồng báo giá - giá và NCC nay nằm trong file Excel Sếp
// ký (PurchaseProposalItem.approvalFileUrl), phần mềm không lưu tách ra.
interface MaterialItem {
  name: string
  qty: number      // Tổng SL
  unit: string
  boughtQty: number // Đã mua
  /** Material.id - để lọc dây/nệm theo lựa chọn của từng SKU (xem scopePurchasingRows). */
  materialId?: string
  /** true = mua CHUNG cho cả PI (nhiều SKU) - số lượng là tổng của mọi SKU trong PI, không phải riêng SKU đang xem. */
  sharedPi?: boolean
}

// Công đoạn Đan dùng chung cấu trúc ManhLine/ManhAllocation + component ManhSkuDetail với "Theo dõi
// xuất đan" (khovttp@demo.com) và "Theo dõi nhập đan" (khotp@demo.com) — xem StageDetailCard.
// BE weaving-points không có field `name` riêng — `code` đóng vai trò tên/định danh chính.
interface WeavingPointLite { id: number; code: string; fullName?: string }

interface StageDetails {
  /** `materials` = phần hiển thị cho RIÊNG dòng/SKU này; `piMaterials` = toàn bộ đề xuất mua của PI (chế độ xem cả PI). */
  purchasing: { materials: MaterialItem[]; piMaterials: MaterialItem[] }
  frame: {
    phoi: SubStatus; han: SubStatus; son: SubStatus
    // Dữ liệu chi tiết từng công đoạn nhỏ — cùng cấu trúc ProcLine dùng ở màn
    // Lệnh sản xuất Phôi/Hàn/Sơn, để hiển thị lại y hệt cho KHSX xem (xem FrameSubStages).
    phoiMaterials: PhoiMaterialView[]
    /** Vật tư thành phẩm (vd chân nhôm - Phôi tự báo theo MẢNH, cái) - cùng nguồn Hàn/Sơn, stage=PHOI. */
    phoiVtTpLines: ProcLine[]
    phoiMaterialYieldRows: MaterialYieldRow[]
    /** Số lệnh (đã duyệt) cùng PI - Phôi cắt chung cho cả PI nên >1 nghĩa là số Phôi dùng chung các lệnh. */
    /** Số đoạn cắt từ đợt CŨ chưa gắn SKU của PI này (không thuộc SKU nào) - chỉ để ghi chú. */
    phoiUnassignedDone: number
    hanLines: ProcLine[]
    sonLines: ProcLine[]
  }
  weaving: { nhapDan: SubStatus; xuatDan: SubStatus; lines: ManhLine[]; skuQty: number }
  // Chuyền kiểm/Đóng gói đọc thật qua getTransferCheckPieces()/getPackaging() — cùng nguồn 2 trang
  // Chuyền kiểm/Đóng gói thật của thủ kho thành phẩm (khotp@demo.com) — xem ChuyenKiemContent/PackagingContent.
  chuyenKiem: { daKiem: SubStatus; pieces: (MockPiece & { daKiemQty: number })[] }
  packaging: { dongGoi: SubStatus; totalBoxes: number; daDongQty: number }
}

interface MfgOrder {
  /** ApprovedRow.itemId (ProductionInvoiceItem.id thật) - KHÔNG dùng pf.id (Sku): nhiều item đã
   *  duyệt có thể fallback về CHUNG 1 Sku (skuByProduct.get(mfgProductId) ở dưới) khi không có Sku
   *  khớp đúng theo cặp PI+product, khiến 2 dòng khác nhau trùng id nếu lấy theo pf.id (React
   *  "duplicate key" ở bảng, 2026-09-01). itemId luôn duy nhất 1-1 theo đúng ý nghĩa "mỗi item đã
   *  duyệt = đúng 1 dòng" (xem comment ApprovedRow). */
  id: string
  code: string        // Mã PO — lấy từ exportOrder.poNumber (dữ liệu thật)
  piCode: string       // Mã PI — 1 SKU trong 1 PO chỉ có đúng 1 PI (xem skus.service.ts)
  /** Phần A – Đợt 2: số LSX của CHÍNH dòng SKU này (null = lệnh cũ chưa có) và xưởng cơ khí của dòng. */
  lsxCode: string | null
  workshop: WorkshopRef | null
  /** QLSX theo xưởng: false = lệnh chỉ XEM (xưởng sơn nhờ), ẩn mọi nút thao tác. */
  canManage: boolean
  sku: string
  productName: string
  /** Số lượng của dòng lệnh (ProductionInvoiceItem.quantity). */
  quantity: number
  customer: string
  deadline?: string
  approvedAt: string
  status: OrderStatus
  mfgStage?: MfgStage
  hasVariance: boolean // lệch định mức ở công đoạn Khung cơ khí (Phôi/Hàn/Sơn) — xem phoiStageStats/aggLineStats
  /** ProductionOrder.id thật - null nếu item duyệt xong nhưng lệnh chưa tạo được ("kẹt", race hiếm).
   *  Cần để gọi nút Bắt đầu/Kết thúc (QLSX) - xem FloorStageCell. */
  orderId: string | null
  /** QLSX kiểm soát qua nút Bắt đầu/Kết thúc ở chính bảng này (2026-08-31) - null nếu orderId null. */
  floorStage: FloorStage | null
  /** Việc 3b (2026-09-21) - true thì hiện nút "Nạp lại định mức" cạnh FloorStageCell. */
  bomOutOfDate: boolean | null
  /** Loại dây/nệm Sales đã chọn cho dòng đơn (2026-10-22) - phân biệt các dòng cùng SKU khác dây/nệm. */
  wireMaterial: MaterialChoice | null
  cushionMaterial: MaterialChoice | null
  /** Đóng gói đủ số (02/12): đã giao xong theo nghĩa "Quá hạn" - khớp Bảng mốc coi Hạn giao "Xong" khi đóng đủ,
   *  dù QLSX chưa bấm Kết thúc (status vẫn PRODUCING). */
  packedFull: boolean
  /** SKU đã huỷ theo SKU (03/12, nghiệp vụ 1b): hiện xám "Đã huỷ" ở chi tiết lệnh, không cộng vào lệnh. null = đang chạy. */
  cancelledAt: string | null
}

// ─── Stage config ─────────────────────────────────────────────────────────────

const MFG_STAGES: { key: MfgStage; label: string; icon: React.ReactNode }[] = [
  { key: 'PURCHASING',  label: 'Mua hàng',     icon: <ShoppingCart size={16} /> },
  { key: 'FRAME',       label: 'Khung cơ khí', icon: <Wrench size={16} /> },
  { key: 'WEAVING',     label: 'Đan',          icon: <Factory size={16} /> },
  { key: 'CHUYEN_KIEM', label: 'Chuyền kiểm',  icon: <ClipboardCheck size={16} /> },
  { key: 'PACKAGING',   label: 'Đóng gói',     icon: <PackageCheck size={16} /> },
]

// Icon riêng cho MfgStageTracker (size nhỏ hơn để vừa vòng tròn 22px) — dùng component thay vì
// element đã dựng sẵn ở MFG_STAGES.icon để tự chọn size khi render.
const STAGE_TRACKER_ICONS: Record<MfgStage, LucideIcon> = {
  PURCHASING: ShoppingCart,
  FRAME: Wrench,
  WEAVING: Factory,
  CHUYEN_KIEM: ClipboardCheck,
  PACKAGING: PackageCheck,
}

// ─── Dữ liệu thật: Sku + PurchaseProposal ───────────────────────────────
// "Danh sách" và "Nội dung mua hàng" đọc trực tiếp từ Sku/PurchaseProposal thật
// (giống TheoDoiMuaHangPage.tsx). Khung cơ khí/Đan/Chuyền kiểm/Đóng gói cũng đã thật —
// xem buildFrame/buildWeaving/buildChuyenKiem/buildPackaging bên dưới.

// Ghép đề xuất mua với lệnh theo MÃ PI (2026-09-19, audit N1): trước đây so p.skuId (placeholder =
// cuttingProposalId) với Sku.id nên KHÔNG BAO GIỜ khớp -> bước Mua hàng luôn "xong". Đề xuất mua vốn
// gộp theo PI nên PI có nhiều lệnh sẽ dùng chung danh sách vật tư (cùng cách Phôi đang gộp theo PI).
function getPurchasingRows(piCode: string, proposals: PurchaseProposal[]): MaterialItem[] {
  const items = proposals.filter(p => p.piCode === piCode).flatMap(p => p.items)
  // Cùng 1 vật tư ra nhiều dòng mua (nệm khác quy cách giữa các SKU/dòng định mức) thì ghi thêm quy cách để phân biệt.
  const lineCount = new Map<number | undefined, number>()
  for (const item of items) lineCount.set(item.materialId, (lineCount.get(item.materialId) ?? 0) + 1)
  return items
    .map(item => ({
      // Sắt mua theo cây: ghi chiều dài cây để 2 dòng cùng vật tư khác chiều dài không trông như nhau (test thật 32.27 - cùng
      // cách Bảng mốc). Đơn vị "cây" đã đổi sẵn ở purchasing-api.
      name: item.stockLengthMm != null
        ? `${item.name} (${item.stockLengthMm.toLocaleString('vi-VN')} mm)`
        : item.spec && item.materialId != null && (lineCount.get(item.materialId) ?? 0) > 1 ? `${item.name} · ${item.spec}` : item.name,
      qty: item.buyQty,
      unit: item.unit,
      boughtQty: item.receivedQty ?? 0,
      materialId: item.materialId != null ? String(item.materialId) : undefined,
    }))
}

function getPurchasingPercent(materials: MaterialItem[]): number {
  if (materials.length === 0) return 100 // không có gì cần mua → coi như xong bước mua hàng
  // qty<=0 = không có gì cần mua ở dòng này -> coi như đủ (trước đây tính 0 làm % kẹt vĩnh viễn)
  const w = (m: MaterialItem) => m.qty <= 0 ? 1 : Math.min(1, m.boughtQty / m.qty)
  // Làm tròn XUỐNG như pctOf / Bảng mốc (test thật 32.27): Math.round đưa 99,67% thành 100% -> isAllDone coi mua hàng xong
  // trong khi còn 1 kg chưa về. Đã về chút ít thì tối thiểu 1%.
  const sum = materials.reduce((s, m) => s + w(m), 0)
  return Math.min(100, Math.max(sum > 0 ? 1 : 0, Math.floor(sum / materials.length * 100)))
}

// ─── Dữ liệu chi tiết Khung cơ khí/Đan/Chuyền kiểm/Đóng gói: API thật, tải theo BATCH ────────
// 2026-08-31: BE đã có 5 endpoint "*-batch" (steel-issues-batch, production-batch-plan-batch,
// weaving-issue-plan-batch, transfer-check-batch, packaging-batch) - trước đây mỗi dòng SKU tự
// gọi 1 loạt API riêng (N dòng x tới 6 request/dòng), với PI/PO nào bị nhiều SKU dùng chung thì
// tải trùng lặp y hệt nhau nhiều lần. Giờ CẢ TRANG chỉ gọi đúng 5 request 1 lần (buildBatchProgressData,
// xem cuối file component) rồi map lại từng dòng ĐỒNG BỘ (không async nữa) qua buildOrderRow.

// need<=0 = lệnh không có việc ở bước này -> 'na' (KHÔNG phải 'pending'). Chỉ đúng khi ĐÃ BIẾT chắc
// nguồn dữ liệu tải được - nếu không (tải lỗi / chưa có lệnh) truyền known=false để ra 'pending', tránh
// hiện "xong" giả khi nguồn lỗi.
function subStatusOf(need: number, done: number, known = true): SubStatus {
  if (!known) return 'pending'
  if (need <= 0) return 'na'
  if (done <= 0) return 'pending'
  return done >= need ? 'done' : 'in-progress'
}

// "Đã làm" của MỖI dòng/mảnh bị chặn trần bằng định mức của chính nó (2026-09-19, audit T2): hệ thống cho phép
// báo dư, nên mảnh A báo dư không được bù cho mảnh B còn thiếu, và % không vượt 100.
function lineTotals(lines: ProcLine[]): { need: number; done: number } {
  return { need: lines.reduce((s, l) => s + l.needQty, 0), done: lines.reduce((s, l) => s + Math.min(l.doneQty, l.needQty), 0) }
}

// % nguyên, CHỈ ra 100 khi thật sự đủ (làm tròn xuống - 99,6% không được hiện 100%). Mọi nơi hiển thị % tiến độ
// (thanh công đoạn, tab con, bảng danh sách) đều đi qua hàm này để khớp nhau (audit T1).
function pctOf(need: number, done: number): number {
  if (need <= 0) return 0
  // Đã có làm dù rất nhỏ thì tối thiểu 1% - hiện 0% sẽ như "chưa làm gì" và làm công đoạn bị ẩn khỏi thanh trạng thái.
  return Math.min(100, Math.max(done > 0 ? 1 : 0, Math.floor(Math.min(done, need) / need * 100)))
}

// Đan: xuất/nhập cộng theo TỪNG mảnh đã chặn trần theo tổng cần của mảnh đó.
function weavingTotals(lines: ManhLine[]): { need: number; issued: number; received: number } {
  const sum = (l: ManhLine, k: 'xuatQty' | 'nhapQty') => l.allocations.reduce((a, x) => a + x[k], 0)
  return {
    need: lines.reduce((a, l) => a + l.totalQty, 0),
    issued: lines.reduce((a, l) => a + Math.min(sum(l, 'xuatQty'), l.totalQty), 0),
    received: lines.reduce((a, l) => a + Math.min(sum(l, 'nhapQty'), l.totalQty), 0),
  }
}

// Chuyền kiểm: đã kiểm cộng theo từng mảnh đã chặn trần theo tổng cần của mảnh đó.
function chuyenKiemTotals(pieces: StageDetails['chuyenKiem']['pieces']): { need: number; done: number } {
  return { need: pieces.reduce((a, p) => a + p.totalQty, 0), done: pieces.reduce((a, p) => a + Math.min(p.daKiemQty, p.totalQty), 0) }
}

// Số đoạn đã làm từ các đợt CŨ (trước 2026-09-21) chưa gắn SKU - chỉ hiện ở mức PI (PI nhiều SKU).
function unassignedCutOf(items: BePhoiProgressItem[]): number {
  const one = (segs: BePhoiProgressItem['segments']) => segs.reduce((a, s) => a + ((s.byOrder ?? []).find(o => o.productionOrderId === null)?.done ?? 0), 0)
  return items.reduce((t, it) => t + one(it.segments) + (it.steps ?? []).reduce((a, st) => a + one(st.segments), 0), 0)
}

// mapBatchPlanToLines: chuyển sang batchPlanLines.ts (2026-11-17, để test + thêm perManh).

// Vật tư thành phẩm không gắn mảnh (chân nhôm) - KHÔNG phải mảnh nên hiển thị bảng riêng (xem
// MaterialYieldTable). Vẫn đưa vào tổng tiến độ Phôi qua phoiVtTpLines, id ÂM để không trùng id mảnh.
interface MaterialYieldRow {
  code: string
  name: string
  spec: string | null
  need: number
  /** Đã báo = đạt + chờ KCS (vật tư thành phẩm không có đợt "chưa gửi" ở batch-plan). */
  done: number
  awaiting: number
  lastUpdatedAt: string | null
}
function mapMaterialYieldToRows(plan: BeProductionBatchPlan | null): MaterialYieldRow[] {
  return (plan?.materialYieldItems ?? []).map(item => ({
    code: item.materialCode,
    name: item.materialName,
    spec: item.materialSpec ?? null,
    need: item.plannedQty,
    done: item.passedQty + item.awaitingQcQty,
    awaiting: item.awaitingQcQty,
    lastUpdatedAt: item.lastUpdatedAt ?? null,
  }))
}
function mapMaterialYieldToLines(plan: BeProductionBatchPlan | null): ProcLine[] {
  return (plan?.materialYieldItems ?? []).map(item => ({
    id: -Number(item.materialId),
    itemName: item.materialName,
    spec: item.materialCode,
    needQty: item.plannedQty,
    doneQty: item.passedQty + item.awaitingQcQty,
    kcs: { awaiting: item.awaitingQcQty, open: 0 },
    lastInputAt: null,
  }))
}

interface BatchProgressData {
  phoiProgressByPi: Record<string, BePhoiProgressItem[]>
  phoiVtTpPlanByOrder: Record<string, BeProductionBatchPlan>
  hanPlanByOrder: Record<string, BeProductionBatchPlan>
  sonPlanByOrder: Record<string, BeProductionBatchPlan>
  weavingPlanByOrder: Record<string, BeWeavingIssuePlanItem[]>
  transferCheckByItem: Record<string, BeTransferCheckPiece[]>
  packagingByItem: Record<string, BePackagingProgress>
  /** Nhãn các nguồn tải LỖI (rỗng = tải đủ) - nguồn lỗi coi như "không biết", KHÔNG được hiểu là "không có
   *  việc" (audit 2026-09-19 T5) và được báo lên đầu trang. */
  failed: string[]
  /** Chữ ký danh sách dòng mà dữ liệu này được tải cho (xem batchKeyOf) - chỉ dùng được khi khớp đúng danh sách
   *  hiện tại, tránh dùng dữ liệu của danh sách cũ/rỗng cho các lệnh mới (bug 2026-09-21). */
  key: string
}
const EMPTY_BATCH_DATA: BatchProgressData = {
  phoiProgressByPi: {}, phoiVtTpPlanByOrder: {}, hanPlanByOrder: {}, sonPlanByOrder: {},
  weavingPlanByOrder: {}, transferCheckByItem: {}, packagingByItem: {}, failed: [], key: '',
}

function batchKeyOf(rows: ApprovedRow[]): string {
  return rows.map(r => `${r.piId}:${r.orderId ?? ''}:${r.itemId}`).sort().join(',')
}

// 7 request CỐ ĐỊNH cho CẢ TRANG, bất kể có bao nhiêu dòng SKU đã duyệt (trước đây tới 6×N) - mỗi
// dimension bắt lỗi riêng (không gộp vào 1 Promise.all lớn): 1 trong 7 lỗi mạng/429 thoáng qua chỉ
// khiến ĐÚNG dimension đó rỗng (mọi dòng hiện tạm "pending" ở phần đó), không kéo sập 5 dimension
// còn lại hay làm cả trang trắng trơn "Không có lệnh nào" (bug đã gặp thật ở tài khoản Boss
// 2026-08-31, lúc còn 1 Promise.all lớn không bắt lỗi riêng từng phần).
async function buildBatchProgressData(rows: ApprovedRow[]): Promise<BatchProgressData> {
  const piIds = [...new Set(rows.map(r => r.piId))]
  const orderIds = [...new Set(rows.map(r => r.orderId).filter((id): id is string => !!id))]
  const itemIds = [...new Set(rows.map(r => r.itemId))]

  const failed: string[] = []
  const safeFetch = <T extends Record<string, unknown>>(label: string, p: Promise<T>): Promise<T> =>
    p.catch(err => {
      console.error(`ThongKePagePlan: batch fetch '${label}' failed`, err)
      failed.push(label)
      return {} as T
    })

  const [phoiProgressByPi, phoiVtTpPlanByOrder, hanPlanByOrder, sonPlanByOrder, weavingPlanByOrder, transferCheckByItem, packagingByItem] =
    await Promise.all([
      safeFetch('phoi-progress', api.getPhoiProgressBatch(piIds)),
      safeFetch('production-batch-plan(PHOI)', api.getProductionBatchPlanBatch(orderIds, 'PHOI')),
      safeFetch('production-batch-plan(HAN)', api.getProductionBatchPlanBatch(orderIds, 'HAN')),
      safeFetch('production-batch-plan(SON)', api.getProductionBatchPlanBatch(orderIds, 'SON')),
      safeFetch('weaving-issue-plan', api.getWeavingIssuePlanBatch(orderIds)),
      safeFetch('transfer-check', api.getTransferCheckPiecesBatch(itemIds)),
      safeFetch('packaging', api.getPackagingBatch(itemIds)),
    ])
  // Backend BỎ KHỎI kết quả PI nào lấy tiến độ Phôi lỗi (thay vì trả rỗng) - thiếu khoá = không biết, phải báo lỗi.
  if (!failed.includes('phoi-progress') && piIds.some(id => !(id in phoiProgressByPi))) failed.push('phoi-progress')
  return { phoiProgressByPi, phoiVtTpPlanByOrder, hanPlanByOrder, sonPlanByOrder, weavingPlanByOrder, transferCheckByItem, packagingByItem, failed, key: batchKeyOf(rows) }
}

function buildFrame(
  phoiProgress: BePhoiProgressItem[] | null, vtTpPlan: BeProductionBatchPlan | null,
  hanPlan: BeProductionBatchPlan | null, sonPlan: BeProductionBatchPlan | null, orderId: string | null,
): StageDetails['frame'] {
  const phoiMaterials = mapPhoiProgress(phoiProgress ?? [], orderId)
  const phoiVtTpLines = [...mapBatchPlanToLines(vtTpPlan), ...mapMaterialYieldToLines(vtTpPlan)]
  const hanLines = mapBatchPlanToLines(hanPlan)
  const sonLines = mapBatchPlanToLines(sonPlan)
  const vtTpTotals = lineTotals(phoiVtTpLines)
  const phoiNeed = phoiMaterials.reduce((a, m) => a + m.need, 0) + vtTpTotals.need
  const phoiDone = phoiMaterials.reduce((a, m) => a + m.done, 0) + Math.min(vtTpTotals.done, vtTpTotals.need)
  // Cần đủ CẢ 2 nguồn (định mức cắt + vật tư thành phẩm) mới biết chắc; thiếu 1 nguồn -> 'pending'.
  const phoi = subStatusOf(phoiNeed, phoiDone, phoiProgress !== null && vtTpPlan !== null)
  const hanTotals = lineTotals(hanLines)
  const sonTotals = lineTotals(sonLines)
  // plan null = không biết (chưa có lệnh/tải lỗi) -> 'pending'; plan có nhưng không mảnh nào cần Hàn/Sơn -> 'na'.
  return {
    phoi,
    han: subStatusOf(hanTotals.need, hanTotals.done, hanPlan !== null),
    son: subStatusOf(sonTotals.need, sonTotals.done, sonPlan !== null),
    phoiMaterials, phoiVtTpLines, phoiMaterialYieldRows: mapMaterialYieldToRows(vtTpPlan), phoiUnassignedDone: unassignedCutOf(phoiProgress ?? []), hanLines, sonLines,
  }
}

// Đan: dùng nguyên component thật ManhSkuDetail (đã dùng cho 2 màn thủ kho thật) — chỉ đổi nguồn
// dữ liệu nạp vào từ mock sang weaving-issue-plan-batch thật.
function buildWeaving(itemsOrNull: BeWeavingIssuePlanItem[] | null, skuQty: number): StageDetails['weaving'] {
  const items = itemsOrNull ?? []
  const lines: ManhLine[] = items.map(it => ({
    id: Number(it.pieceId),
    name: it.pieceName,
    unit: 'cái',
    // Q6 huỷ lệnh (26/11/2026): khung đã lấy từ tồn khung đan kho thành phẩm không phải đan - không tính vào phần cần xuất/nhập đan.
    totalQty: it.totalQty - (it.fromStockQty ?? 0),
    tonThuc: it.remainingToIssue,
    allocations: it.allocations.map((a, ai) => ({
      id: Number(it.pieceId) * 1000 + ai,
      weavingPointId: Number(a.weavingPointId),
      xuatQty: a.issuedQty,
      nhapQty: a.receivedQty,
    })),
  }))
  const { need: totalQty, issued: issuedQty, received: receivedQty } = weavingTotals(lines)
  // "Nhập đan" so với TỔNG cần (không phải với số đã xuất - audit T4): xuất 5/100 rồi nhận đủ 5 mới là 5%.
  const known = itemsOrNull !== null
  return { xuatDan: subStatusOf(totalQty, issuedQty, known), nhapDan: subStatusOf(totalQty, receivedQty, known), lines, skuQty }
}

// Chuyền kiểm: readyQty ("chờ thực thi") là luỹ kế SUM(WeavingReceipt.qty), KHÔNG trừ phần đã kiểm
// (xem transfer-check-api.ts) — "chờ thực thi hiện tại" = readyQty - checkedQty, khớp đúng ý nghĩa
// cột "Chờ thực thi" của ChuyenKiemContent bên dưới (remaining = totalQty - choThucThi - daKiemQty).
function buildChuyenKiem(pieces: BeTransferCheckPiece[], known: boolean): StageDetails['chuyenKiem'] {
  const mapped = pieces.map(p => ({
    id: p.pieceId, name: p.pieceName, totalQty: p.totalQty,
    choThucThi: Math.max(0, p.readyQty - p.checkedQty),
    daKiemQty: p.checkedQty,
  }))
  const { need, done } = chuyenKiemTotals(mapped)
  return { daKiem: subStatusOf(need, done, known), pieces: mapped }
}

// Đóng gói luôn áp dụng cho mọi lệnh (tổng = số lượng lệnh) - totalQty 0 chỉ xảy ra khi chưa có lệnh/tải lỗi
// nên là 'pending', không phải 'na'.
function buildPackaging(progress: BePackagingProgress | undefined): StageDetails['packaging'] {
  const p = progress ?? { totalQty: 0, packedQty: 0, remainingQty: 0 }
  return { dongGoi: p.totalQty > 0 ? subStatusOf(p.totalQty, p.packedQty) : 'pending', totalBoxes: p.totalQty, daDongQty: p.packedQty }
}

function emptyExecutionStages(skuQty: number): Pick<StageDetails, 'frame' | 'weaving' | 'chuyenKiem' | 'packaging'> {
  return {
    frame: { phoi: 'pending', han: 'pending', son: 'pending', phoiMaterials: [], phoiVtTpLines: [], phoiMaterialYieldRows: [], phoiUnassignedDone: 0, hanLines: [], sonLines: [] },
    weaving: { nhapDan: 'pending', xuatDan: 'pending', lines: [], skuQty },
    chuyenKiem: { daKiem: 'pending', pieces: [] },
    packaging: { dongGoi: 'pending', totalBoxes: 0, daDongQty: 0 },
  }
}

function buildExecutionStages(row: ApprovedRow, skuQty: number, batch: BatchProgressData): Pick<StageDetails, 'frame' | 'weaving' | 'chuyenKiem' | 'packaging'> {
  const phoiProgress = batch.phoiProgressByPi[row.piId] ?? null
  const vtTpPlan = row.orderId ? (batch.phoiVtTpPlanByOrder[row.orderId] ?? null) : null
  const hanPlan = row.orderId ? (batch.hanPlanByOrder[row.orderId] ?? null) : null
  const sonPlan = row.orderId ? (batch.sonPlanByOrder[row.orderId] ?? null) : null
  const weavingItems = row.orderId ? (batch.weavingPlanByOrder[row.orderId] ?? null) : null
  const transferCheckPieces = batch.transferCheckByItem[row.itemId] ?? []
  // BE luôn trả mảng (rỗng) cho mọi itemId kể cả khi tải lỗi/chưa có lệnh -> phải tự xác định "đã biết chắc".
  const transferKnown = !!row.orderId && !batch.failed.includes('transfer-check')
  const packagingProgress = batch.packagingByItem[row.itemId]
  return {
    frame: buildFrame(phoiProgress, vtTpPlan, hanPlan, sonPlan, row.orderId),
    weaving: buildWeaving(weavingItems, skuQty),
    chuyenKiem: buildChuyenKiem(transferCheckPieces, transferKnown),
    packaging: buildPackaging(packagingProgress),
  }
}

// Đồng bộ hoàn toàn (không còn gọi API riêng/dòng) - mọi dữ liệu tiến độ đã có sẵn trong `batch`
// (tải 1 lần cho cả trang, xem buildBatchProgressData). Nguồn định danh (piId/orderId/itemId/
// poCode/piCode/deadline) lấy thẳng từ `row` (ProductionInvoiceItem thật), KHÔNG qua pf.exportOrder/
// pf.piCode tĩnh nữa - chính xác hơn cả cách "H6 fix" trước đây (poInfoMap dò theo mfgProductId,
// "lấy ProductionOrder đầu tiên tìm thấy") vì đây là đúng-1-1 theo chính item đang xét.
function buildOrderRow(row: ApprovedRow, proposals: PurchaseProposal[], batch: BatchProgressData, piRows: ApprovedRow[] = []): { order: MfgOrder; details: StageDetails } {
  const { pf, skuQty } = row
  // Đề xuất mua gộp theo PI: dây/nệm chỉ giữ loại của RIÊNG dòng này, vật tư còn lại là số mua chung cả PI.
  const choiceIds = (r: ApprovedRow) => [r.wireMaterial, r.cushionMaterial].flatMap(m => (m ? [m.materialId] : []))
  const piMaterials = getPurchasingRows(row.piCode, proposals)
  const materials = scopePurchasingRows(piMaterials, choiceIds(row), piRows.filter(r => r.itemId !== row.itemId).map(choiceIds))
  const purchPct = getPurchasingPercent(materials)
  // Luôn dựng tiến độ thực thi từ dữ liệu thật, KHÔNG còn ẩn khi Mua hàng <100% (2026-09-19): mua hàng
  // giờ đã ghép đúng nên có thể <100% trong khi Phôi/Đan... đã chạy (các công đoạn song song); dữ liệu
  // thật tự nói lên việc đã làm, ẩn đi chỉ khiến Giám đốc thấy sai lệch.
  const stages = row.orderId ? buildExecutionStages(row, skuQty, batch) : emptyExecutionStages(skuQty)
  const { frame, weaving, chuyenKiem, packaging } = stages
  const details: StageDetails = { purchasing: { materials, piMaterials }, frame, weaving, chuyenKiem, packaging }
  // "Đã kết thúc" của xưởng (QLSX bấm Kết thúc, không hoàn tác được - xem FloorStageCell) cũng là hoàn thành:
  // nhiều lệnh không có phiếu xuất sắt/mảnh đan nên các bước con không bao giờ tự "xong" (audit N2).
  // Ngược lại, lệnh ĐÃ CÓ trạng thái xưởng thì đóng gói đủ vẫn CHƯA là hoàn thành - phải chờ QLSX bấm
  // Kết thúc (khớp BE: "Hoàn thành = đóng gói đủ VÀ QLSX bấm Kết thúc"). Chỉ lệnh chưa có xưởng
  // (không có nút Kết thúc để bấm) mới tự suy ra từ các bước con.
  const done = row.floorStage ? row.floorStage === 'FINISHED' : isAllDone(details)
  const anyExecProgress = Array.from(PARALLEL_STAGE_KEYS).some(k => !isStageNA(k, details) && getStagePercent(k, details) > 0)
  const hasVariance = aggLineStats(frame.hanLines).lech || aggLineStats(frame.sonLines).lech
  const order: MfgOrder = {
    id: row.itemId,
    code: row.poCode ?? 'Chưa gắn đơn hàng',
    piCode: row.piCode,
    lsxCode: row.lsxCode,
    workshop: row.workshop,
    canManage: row.canManage,
    sku: pf.mfgProduct?.factoryCode ?? '—',
    productName: pf.mfgProduct?.name ?? '',
    quantity: skuQty,
    customer: pf.customerName ?? '—',
    deadline: row.deliveryDeadline,
    approvedAt: pf.createdAt,
    status: done ? 'DONE' : 'PRODUCING',
    // Còn ở "Mua hàng" chỉ khi chưa mua đủ VÀ chưa có công đoạn nào bắt đầu chạy.
    mfgStage: done ? undefined : (purchPct < 100 && !anyExecProgress ? 'PURCHASING' : 'FRAME'),
    hasVariance,
    orderId: row.orderId,
    floorStage: row.floorStage,
    bomOutOfDate: row.bomOutOfDate,
    wireMaterial: row.wireMaterial,
    cushionMaterial: row.cushionMaterial,
    packedFull: !isStageNA('PACKAGING', details) && getStagePercent('PACKAGING', details) >= 100,
    cancelledAt: row.cancelledAt,
  }
  return { order, details }
}

// ─── Status meta ──────────────────────────────────────────────────────────────

const STATUS_META: Record<OrderStatus, { label: string; bg: string; color: string; border: string }> = {
  PRODUCING: { label: 'Đang sản xuất', bg: 'var(--amber-bg)', color: 'var(--amber)', border: 'var(--amber)' },
  DONE:      { label: 'Hoàn thành',    bg: 'var(--green-bg)', color: 'var(--green)', border: 'var(--green)' },
}

// ─── Trạng thái xưởng (QLSX Bắt đầu/Kết thúc, 2026-08-31) ──────────────────────
// ĐỘC LẬP với STATUS_META ở trên (đó là trạng thái tổng hợp CÔNG VIỆC của lệnh, còn đây là cổng
// hiển thị do QLSX kiểm soát cho Phôi/Hàn/Sơn thấy hay không - xem ProductionOrderFloorStage BE).

const FLOOR_STAGE_META: Record<FloorStage, { label: string; color: string; bg: string }> = {
  PENDING:  { label: 'Chưa bắt đầu', color: 'var(--text2)', bg: 'var(--surface2)' },
  ACTIVE:   { label: 'Đang chạy',    color: 'var(--amber)', bg: 'var(--amber-bg)' },
  PAUSED:   { label: 'Đang tạm dừng', color: 'var(--fg-d97706)',      bg: 'var(--bg-fef3c7)' },
  FINISHED: { label: 'Đã kết thúc',  color: 'var(--green)', bg: 'var(--green-bg)' },
}

// 2026-09-01: mỗi nút đều hỏi lại xác nhận trước khi gọi API (window.confirm - cùng idiom đã dùng
// ở MfgWarehousesPage/LenhMuaNCCPage) - bấm nhầm "Kết thúc"/"Tạm dừng" ngay trên bảng danh sách
// (không có undo) ảnh hưởng luôn tới gate assertPiHasActiveFloor() phía dưới (chặn cả PI, không
// riêng SKU này) nên cần chắn thêm 1 bước trước khi gọi.
type FloorAction = 'start' | 'resume' | 'pause' | 'finish'
const FLOOR_ACTION_CONFIRM: Record<FloorAction, { title: string; message: string; confirmLabel: string; danger: boolean; error: string }> = {
  start: {
    title: 'Bắt đầu sản xuất?', confirmLabel: 'Bắt đầu', danger: false, error: 'Lỗi bắt đầu lệnh',
    message: 'Tổ Phôi/Hàn/Sơn sẽ thấy lệnh này và báo sản lượng được.',
  },
  resume: {
    title: 'Tiếp tục sản xuất?', confirmLabel: 'Tiếp tục', danger: false, error: 'Lỗi tiếp tục lệnh',
    message: 'Xưởng được báo sản lượng / xuất vật tư cho lệnh này trở lại.',
  },
  pause: {
    title: 'Tạm dừng lệnh?', confirmLabel: 'Tạm dừng', danger: true, error: 'Lỗi tạm dừng lệnh',
    message: [
      '• Xưởng không báo sản lượng, xuất vật tư, xuất đan, chuyền kiểm, đóng gói cho SKU này tới khi bấm "Tiếp tục".',
      '• KCS vẫn chấm phần đã báo.',
      '• Các SKU khác của lệnh vẫn làm bình thường.',
      '• Nếu đây là SKU cuối cùng đang chạy thì cả lệnh dừng.',
    ].join('\n'),
  },
  finish: {
    title: 'Kết thúc lệnh?', confirmLabel: 'Kết thúc lệnh', danger: true, error: 'Lỗi kết thúc lệnh',
    message: 'KHÔNG hoàn tác được. Xưởng không báo thêm được cho lệnh này nữa. Chỉ bấm khi SKU đã làm xong.',
  },
}

// 2026-10-20 (changelog BE 10-08 mục 50/51): nút thao tác phải KHÁC hẳn nhãn trạng thái bên cạnh (nhãn: viên tròn
// nền nhạt; nút: chữ nhật có viền + biểu tượng). "Bắt đầu/Tiếp tục" là nút chính (nền xanh); "Tạm dừng" viền cam;
// "Kết thúc" (không hoàn tác) viền đỏ, không tô nền để không nổi bật hơn việc chính.
const floorActionBtn = (kind: 'primary' | 'warn' | 'danger' | 'neutral', disabled: boolean): React.CSSProperties => {
  const c = { primary: 'var(--fg-1d4ed8)', warn: 'var(--fg-d97706)', danger: 'var(--fg-dc2626)', neutral: 'var(--fg-7c3aed)' }[kind]
  return {
    display: 'inline-flex', alignItems: 'center', gap: 4, minHeight: 30, padding: '0 10px', fontSize: 12, fontWeight: 600,
    borderRadius: 6, whiteSpace: 'nowrap', cursor: disabled ? 'default' : 'pointer', opacity: disabled ? 0.55 : 1,
    border: `1px solid ${c}`, background: kind === 'primary' ? c : 'var(--surface)', color: kind === 'primary' ? '#fff' : c,
  }
}

// Chỉ QLSX (canManage=true) mới thấy nút - Boss/KHSX chỉ xem badge. orderId null nghĩa là item đã
// duyệt nhưng ProductionOrder chưa tạo được (kẹt, race hiếm) - không có gì để Bắt đầu/Kết thúc.
// PENDING: chỉ "Bắt đầu". ACTIVE: "Tạm dừng" + "Kết thúc". PAUSED: "Tiếp tục" (dùng lại route
// floor-start, xem handleFloorAction) + "Kết thúc" (không bắt buộc tiếp tục trước khi kết thúc).
function FloorStageCell({
  orderId, floorStage, bomOutOfDate, canManage, pending, onStart, onResume, onPause, onFinish, onResync,
}: {
  orderId: string | null
  floorStage: FloorStage | null
  bomOutOfDate: boolean | null
  canManage: boolean
  pending: boolean
  onStart: () => void
  onResume: () => void
  onPause: () => void
  onFinish: () => void
  onResync: () => void
}) {
  if (!orderId || !floorStage) {
    return <span style={{ fontSize: 12, color: 'var(--text3)' }}>—</span>
  }
  const meta = FLOOR_STAGE_META[floorStage]
  // "Nạp lại định mức" chỉ hiện khi floorStage=PENDING - khớp đúng điều kiện BE chặn (xưởng đã
  // bấm Bắt đầu thì API 409, xem ProductionOrdersService.resyncBom()) - không hiện nút sẽ chắc
  // chắn thất bại. bomOutOfDate=null (chưa có ProductionOrder) đã bị chặn ở nhánh orderId phía trên.
  const canResync = canManage && floorStage === 'PENDING' && bomOutOfDate === true
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 6 }}>
      <span title="Trạng thái xưởng" style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '3px 10px', borderRadius: 20, fontSize: 11, fontWeight: 700, background: meta.bg, color: meta.color, whiteSpace: 'nowrap' }}>
        <span aria-hidden style={{ width: 6, height: 6, borderRadius: 3, background: meta.color }} />
        {meta.label}
      </span>
      {canManage && floorStage !== 'FINISHED' && (
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }} onClick={e => e.stopPropagation()}>
          {floorStage === 'PENDING' && (
            <button type="button" disabled={pending} onClick={onStart} style={floorActionBtn('primary', pending)}><Play size={12} /> Bắt đầu</button>
          )}
          {floorStage === 'ACTIVE' && (
            <button type="button" disabled={pending} onClick={onPause} style={floorActionBtn('warn', pending)}><Pause size={12} /> Tạm dừng</button>
          )}
          {floorStage === 'PAUSED' && (
            <button type="button" disabled={pending} onClick={onResume} style={floorActionBtn('primary', pending)}><Play size={12} /> Tiếp tục</button>
          )}
          <button type="button" disabled={pending} onClick={onFinish} style={floorActionBtn('danger', pending)} title="Kết thúc lệnh - không hoàn tác được">
            <Square size={11} /> Kết thúc
          </button>
          {canResync && (
            <button type="button" disabled={pending} onClick={onResync} style={floorActionBtn('neutral', pending)} title="Định mức sản phẩm đã đổi sau khi lệnh này được duyệt - nạp lại bản mới nhất">
              Nạp lại định mức
            </button>
          )}
        </div>
      )}
    </div>
  )
}

// Đơn lệnh quá hạn - dùng chung cho bảng danh sách + trang chi tiết để tránh 2 cài đặt độc lập của cùng 1 quy tắc lệch nhau.
// 02/12/2026: so theo NGÀY giờ VN (đúng ngày hạn chưa quá) và coi "đã giao" = Hoàn thành HOẶC đóng gói đủ, khớp Bảng mốc
// (xem orderDeadline.ts). Trước đó so cả giờ theo giờ máy, và SKU đóng đủ mà QLSX chưa bấm Kết thúc vẫn đỏ.
function isDelivered(o: Pick<MfgOrder, 'status' | 'packedFull'>): boolean {
  return o.status === 'DONE' || o.packedFull
}
function isOrderOverdue(o: Pick<MfgOrder, 'deadline' | 'status' | 'packedFull'>): boolean {
  return isDeliveryOverdue(o.deadline, isDelivered(o))
}

const th: React.CSSProperties = { padding: '10px 14px', fontSize: 12, fontWeight: 600, color: 'var(--text2)', background: 'var(--surface2)', textAlign: 'left', whiteSpace: 'nowrap' }
const td: React.CSSProperties = { padding: '11px 14px', fontSize: 13, borderTop: '1px solid var(--border)', verticalAlign: 'middle' }
const cellPi: React.CSSProperties = { ...td, padding: '8px 14px' }

const PAGE_SIZE = 20

// ─── Stage detail sub-components ──────────────────────────────────────────────

// Bố cục cột giống trang "Theo dõi mua hàng" (account mua hàng) — xem TheoDoiMuaHangPage.tsx.
// Hạn giao lấy chung từ deadline của lệnh SX (sync từ KHSX), không lưu riêng theo từng vật tư.
function PurchasingContent({ materials, deadline }: { materials: MaterialItem[]; deadline?: string }) {
  const thS: React.CSSProperties = { padding: '6px 10px', fontSize: 12, fontWeight: 600, color: 'var(--text2)', borderBottom: '1px solid var(--border)', textAlign: 'left', whiteSpace: 'nowrap' }
  const tdS: React.CSSProperties = { padding: '7px 10px', fontSize: 12, borderBottom: '1px solid var(--border)' }
  if (materials.length === 0) {
    return <div style={{ padding: '10px 4px', fontSize: 12, color: 'var(--text3)' }}>Chưa có đề xuất mua vật tư nào cho lệnh này</div>
  }
  return (
    <div>
    {deadline && (
      <div style={{ fontSize: 12, color: 'var(--text3)', marginBottom: 8 }}>
        {/* Đây là hạn GIAO HÀNG của lệnh, không phải hạn vật tư về (test thật 32.27) - hạn vật tư từng dòng xem ở Bảng mốc. */}
        Hạn giao hàng: <span style={{ fontWeight: 600, color: 'var(--text2)' }}>{format(new Date(deadline), 'dd/MM/yyyy')}</span>
      </div>
    )}
    <div style={{ overflowX: 'auto' }}>
    <table style={{ width: '100%', borderCollapse: 'collapse' }}>
      <thead>
        <tr>
          <th style={thS}>Tên vật tư</th>
          <th style={{ ...thS, textAlign: 'right' }}>Tổng SL</th>
          <th style={thS}>ĐVT</th>
          <th style={{ ...thS, textAlign: 'right' }}>Đã mua</th>
          <th style={{ ...thS, textAlign: 'right' }}>Còn lại</th>
        </tr>
      </thead>
      <tbody>
        {materials.map((m, i) => {
          const remaining = Math.max(0, m.qty - m.boughtQty)
          return (
            <tr key={i}>
              <td style={{ ...tdS, fontWeight: 600 }}>{m.name}{m.sharedPi && <span style={{ marginLeft: 6, fontSize: 10, fontWeight: 600, color: 'var(--text3)' }}>(mua chung)</span>}</td>
              <td style={{ ...tdS, textAlign: 'right' }}>{m.qty.toLocaleString('vi-VN')}</td>
              <td style={{ ...tdS, color: 'var(--text3)' }}>{m.unit}</td>
              <td style={{ ...tdS, textAlign: 'right', fontWeight: 700, color: m.boughtQty > 0 ? 'var(--fg-16a34a)' : 'var(--text3)' }}>{m.boughtQty.toLocaleString('vi-VN')}</td>
              <td style={{ ...tdS, textAlign: 'right', fontWeight: 700, color: remaining > 0 ? 'var(--fg-d97706)' : 'var(--fg-16a34a)' }}>{remaining.toLocaleString('vi-VN')}</td>
            </tr>
          )
        })}
      </tbody>
    </table>
    </div>
    {materials.some(m => m.sharedPi) && (
      <div style={{ marginTop: 8, fontSize: 12, color: 'var(--text3)' }}>
        <b>Mua chung:</b> các vật tư ghi “(mua chung)” được mua gộp cho cả lệnh - số lượng là tổng của tất cả SKU trong lệnh, không phải riêng SKU này. Chỉ dây và nệm được tách riêng theo từng SKU.
      </div>
    )}
    </div>
  )
}

// Bảng mảnh chờ kiểm/đã kiểm — cùng cột với trang Chuyền kiểm thật của thủ kho thành phẩm
// (khotp@demo.com), chỉ xem (không có nút "Kiểm").
function ChuyenKiemContent({ chuyenKiem }: { chuyenKiem: StageDetails['chuyenKiem'] }) {
  const thS: React.CSSProperties = { padding: '6px 10px', fontSize: 12, fontWeight: 600, color: 'var(--text2)', borderBottom: '1px solid var(--border)', textAlign: 'left', whiteSpace: 'nowrap' }
  const tdS: React.CSSProperties = { padding: '7px 10px', fontSize: 12, borderBottom: '1px solid var(--border)' }
  if (chuyenKiem.pieces.length === 0) {
    return <div style={{ padding: '10px 4px', fontSize: 12, color: 'var(--text3)' }}>Chưa tới lượt kiểm — đợi công đoạn Đan hoàn tất</div>
  }
  return (
    <div style={{ overflowX: 'auto' }}>
    <table style={{ width: '100%', borderCollapse: 'collapse' }}>
      <thead>
        <tr>
          <th style={thS}>Mảnh</th>
          <th style={{ ...thS, textAlign: 'right' }}>Chờ thực thi</th>
          <th style={{ ...thS, textAlign: 'right' }}>Đã kiểm</th>
          <th style={{ ...thS, textAlign: 'right' }}>Còn lại</th>
        </tr>
      </thead>
      <tbody>
        {chuyenKiem.pieces.map(p => {
          const remaining = Math.max(0, p.totalQty - p.choThucThi - p.daKiemQty)
          return (
            <tr key={p.id}>
              <td style={{ ...tdS, fontWeight: 600 }}>{p.name}</td>
              <td style={{ ...tdS, textAlign: 'right', color: 'var(--text3)' }}>{p.choThucThi.toLocaleString('vi-VN')}</td>
              <td style={{ ...tdS, textAlign: 'right', fontWeight: 700, color: p.daKiemQty > 0 ? 'var(--fg-16a34a)' : 'var(--text3)' }}>{p.daKiemQty.toLocaleString('vi-VN')}</td>
              <td style={{ ...tdS, textAlign: 'right', fontWeight: 700, color: remaining > 0 ? 'var(--fg-d97706)' : 'var(--fg-16a34a)' }}>{remaining.toLocaleString('vi-VN')}</td>
            </tr>
          )
        })}
      </tbody>
    </table>
    </div>
  )
}

// 3 số tổng thùng — cùng số liệu với trang Đóng gói thật của thủ kho thành phẩm, chỉ xem.
function PackagingContent({ packaging }: { packaging: StageDetails['packaging'] }) {
  if (packaging.totalBoxes === 0) {
    return <div style={{ padding: '10px 4px', fontSize: 12, color: 'var(--text3)' }}>Chưa tới lượt đóng gói — đợi công đoạn Chuyền kiểm hoàn tất</div>
  }
  const remaining = Math.max(0, packaging.totalBoxes - packaging.daDongQty)
  const stats: { label: string; value: number; color: string }[] = [
    { label: 'Tổng thùng',   value: packaging.totalBoxes, color: 'var(--text)' },
    { label: 'Đã đóng gói',  value: packaging.daDongQty,  color: packaging.daDongQty > 0 ? 'var(--fg-16a34a)' : 'var(--text3)' },
    { label: 'Còn lại',      value: remaining,             color: remaining > 0 ? 'var(--fg-d97706)' : 'var(--fg-16a34a)' },
  ]
  return (
    <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
      {stats.map(s => (
        <div key={s.label} style={{ flex: '1 1 140px', minWidth: 140, border: '1px solid var(--border)', borderRadius: 10, padding: '10px 14px', textAlign: 'center' }}>
          <div style={{ fontSize: 12, color: 'var(--text2)', fontWeight: 600, marginBottom: 6 }}>{s.label}</div>
          <div style={{ fontSize: 22, fontWeight: 800, color: s.color }}>{s.value.toLocaleString('vi-VN')}</div>
        </div>
      ))}
    </div>
  )
}

// ─── Khung cơ khí: 3 tab con Phôi/Hàn/Sơn ─────────────────────────────────────
// Nhúng lại đúng bảng chi tiết (VatTuDetailBoard) dùng ở màn Lệnh sản xuất của phoi@/han@/son@demo.com,
// ở chế độ chỉ xem (không có cột nhập/xác nhận) — để KHSX xem được thông tin chi tiết như 3 account đó.

type FrameSubTab = 'PHOI' | 'HAN' | 'SON'

// Thời điểm nhập gần nhất trong 1 tập dòng vật tư — dùng để KHSX biết dữ liệu còn "nóng" hay không.
function latestInputAt(lines: ProcLine[]): string | null {
  return lines.reduce<string | null>((latest, l) => (l.lastInputAt && (!latest || l.lastInputAt > latest)) ? l.lastInputAt : latest, null)
}

interface StageLineStats { need: number; done: number; pct: number; lech: boolean; lastInputAt: string | null }

function aggLineStats(lines: ProcLine[]): StageLineStats {
  const { need, done } = lineTotals(lines)
  return { need, done, pct: pctOf(need, done), lech: lechOf(lines), lastInputAt: latestInputAt(lines) }
}

// Phôi: % = (đoạn đã cắt đạt + vật tư thành phẩm đã báo) / (định mức đoạn + vật tư thành phẩm cần), mỗi cỡ
// đoạn chặn trần theo định mức của chính nó (xem mapPhoiProgress). Không có khái niệm "lệch" ở Phôi.
function phoiStageStats(frame: StageDetails['frame']): StageLineStats {
  const vt = lineTotals(frame.phoiVtTpLines)
  const need = frame.phoiMaterials.reduce((s, m) => s + m.need, 0) + vt.need
  const done = frame.phoiMaterials.reduce((s, m) => s + m.done, 0) + Math.min(vt.done, vt.need)
  return { need, done, pct: pctOf(need, done), lech: false, lastInputAt: null }
}

/** Chú thích cho "% Khung cơ khí" (2026-10-20, mục 53): % này là trung bình 3 tổ - nói rõ từng tổ để khỏi hỏi "7% là gì". */
function frameStatsTitle(frame: StageDetails['frame']): string {
  const han = aggLineStats(frame.hanLines)
  const son = aggLineStats(frame.sonLines)
  const parts = [`Phôi ${phoiStageStats(frame).pct}%`, `Hàn ${han.pct}%${han.lech ? ' (lệch bộ)' : ''}`, `Sơn ${son.pct}%${son.lech ? ' (lệch bộ)' : ''}`]
  return `Trung bình 3 tổ: ${parts.join(' · ')}. Lệch bộ = số mảnh đã báo không đều giữa các mảnh của 1 bộ.`
}

const VARIANCE_TITLE = 'Hàn/Sơn lệch bộ: số mảnh đã báo không đều giữa các mảnh của 1 bộ - mở tab Hàn/Sơn để xem mảnh nào thiếu'

// ─── Tab chuyển Phôi/Hàn/Sơn ──────────────────────────────────────────────────
// Trước đây là 3 card to (viền + progress bar + mô tả riêng từng thẻ) — trùng lặp với thanh tiến độ
// tổng ở trên. Giờ chỉ còn 1 hàng tab gọn (icon + nhãn + % + cờ lệch định mức nếu có), giống hệt
// pattern tab công đoạn chính (tabBtn) để nhất quán trong toàn trang.
function FrameStageTab({ cfg, stats, active, onClick }: {
  cfg: StageCfg; stats: StageLineStats; active: boolean; onClick: () => void
}) {
  const Icon = cfg.Icon
  const accent = stats.lech ? 'var(--red)' : stats.pct >= 100 ? 'var(--green)' : stats.pct > 0 ? 'var(--amber)' : 'var(--text3)'
  return (
    <button
      onClick={onClick}
      title={stats.lech ? `${cfg.label}: vật tư chưa cân đối — bấm để xem chi tiết` : `Xem chi tiết công đoạn ${cfg.label}`}
      style={tabBtn(active, accent)}
    >
      <Icon size={14} /> {cfg.label}
      {stats.lech && <AlertTriangle size={12} />}
      <span>{stats.pct}%</span>
    </button>
  )
}

// Phôi: bảng theo LOẠI SẮT (mỗi loại 1 dòng, gộp mọi đợt kho xuất), bấm mở ra từng cỡ đoạn - cùng số liệu
// "Cần / Đã cắt / Lỗi / Còn lại" (đơn vị ĐOẠN) với màn Lệnh sản xuất Phôi thật. Không có cờ "lệch": các loại
// sắt khác nhau không so sánh chéo được, mỗi loại tự có định mức riêng.
// Vật tư thành phẩm KHÔNG gắn mảnh (vd chân nhôm): đơn vị là cái, không có công đoạn/bộ như mảnh.
function MaterialYieldTable({ rows }: { rows: MaterialYieldRow[] }) {
  const cols: BoardColumn<MaterialYieldRow>[] = [
    { key: 'mat', header: 'Vật tư', cell: r => (
      <div>
        <div style={{ fontWeight: 700 }}>{r.name}</div>
        <div style={{ fontSize: 11, color: 'var(--text3)' }}>{r.code}</div>
      </div>
    ) },
    { key: 'need', header: 'Cần (cái)', align: 'right', width: 120, cell: r => r.need.toLocaleString('vi-VN') },
    { key: 'done', header: 'Đã báo (cái)', align: 'right', width: 150, cell: r => (
      <>
        <span style={{ fontWeight: 700 }}>{r.done.toLocaleString('vi-VN')}</span>
        {r.awaiting > 0 && <span style={{ display: 'block', fontSize: 11, color: 'var(--amber)' }}>chờ KCS {r.awaiting.toLocaleString('vi-VN')}</span>}
      </>
    ) },
    { key: 'remain', header: 'Còn lại', align: 'right', width: 110, cell: r => {
      const left = Math.max(0, r.need - r.done)
      return <span style={{ color: left > 0 ? 'var(--amber)' : 'var(--green)', fontWeight: 600 }}>{left.toLocaleString('vi-VN')}</span>
    } },
    { key: 'at', header: 'Cập nhật lúc', align: 'right', width: 170, cell: r => (
      <span style={{ fontSize: 12, color: 'var(--text3)' }}>
        {r.lastUpdatedAt ? new Date(r.lastUpdatedAt).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' }) : '— chưa có —'}
      </span>
    ) },
  ]
  return (
    <LenhSanXuatBoard
      title="Vật tư thành phẩm không gắn mảnh"
      subtitle="Phôi sản xuất theo recipe (vd chân nhôm) — đạt KCS công đoạn cuối thì cộng vào kho Phôi. Chỉ xem."
      columns={cols} rows={rows} rowKey={r => r.code} fixedLayout fullHeight
    />
  )
}

function FrameSubStages({ frame }: { frame: StageDetails['frame'] }) {
  const [tab, setTab] = useState<FrameSubTab>('PHOI')

  const tabs: { key: FrameSubTab; cfg: StageCfg; stats: StageLineStats }[] = [
    { key: 'PHOI', cfg: PHOI_CFG, stats: phoiStageStats(frame) },
    { key: 'HAN',  cfg: HAN_CFG,  stats: aggLineStats(frame.hanLines) },
    { key: 'SON',  cfg: SON_CFG,  stats: aggLineStats(frame.sonLines) },
  ]
  const activeTab = tabs.find(t => t.key === tab)!

  return (
    <div>
      <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', borderBottom: '1px solid var(--border)', marginBottom: 14 }}>
        {tabs.map(t => (
          <FrameStageTab key={t.key} cfg={t.cfg} stats={t.stats} active={tab === t.key} onClick={() => setTab(t.key)} />
        ))}
      </div>

      {activeTab.stats.lech && (
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12, fontWeight: 600, color: 'var(--red)', marginBottom: 12 }}>
          <AlertTriangle size={13} /> {activeTab.cfg.label}: vật tư chưa cân đối, cần kiểm tra
        </div>
      )}

      {tab === 'PHOI' && (
        <>
          {frame.phoiUnassignedDone > 0 && (
            <div style={{ fontSize: 12, color: 'var(--text3)', marginBottom: 10 }}>
              Lệnh này còn {frame.phoiUnassignedDone.toLocaleString('vi-VN')} đoạn đã làm từ trước khi Phôi ghi theo SKU — không thuộc SKU nào, chỉ tính ở mức lệnh.
            </div>
          )}
          {(() => {
            const pieceLines = frame.phoiVtTpLines.filter(l => l.id > 0)
            const hasAny = frame.phoiMaterials.length > 0 || pieceLines.length > 0 || frame.phoiMaterialYieldRows.length > 0
            return (
              <>
                {!hasAny && (
                  <div style={{ padding: '10px 4px', fontSize: 12, color: 'var(--text3)' }}>Lệnh này chưa có định mức cắt sắt / vật tư thành phẩm nào</div>
                )}
                {frame.phoiMaterials.length > 0 && <PhoiMaterialBoard materials={frame.phoiMaterials} />}
                {pieceLines.length > 0 && (
                  <div style={{ marginTop: frame.phoiMaterials.length > 0 ? 18 : 0 }}>
                    <VatTuDetailBoard
                      lines={pieceLines} cfg={VAT_TU_TP_CFG} readOnly showThucCo={false} showSpec={false} aligned fullHeight
                      title="Mảnh cắt theo tỷ lệ cố định" subtitle="Phôi tự báo theo mảnh — chỉ xem"
                      bannerLabel="Đồng bộ"
                    />
                  </div>
                )}
                {frame.phoiMaterialYieldRows.length > 0 && (
                  <div style={{ marginTop: frame.phoiMaterials.length > 0 || pieceLines.length > 0 ? 18 : 0 }}>
                    <MaterialYieldTable rows={frame.phoiMaterialYieldRows} />
                  </div>
                )}
              </>
            )
          })()}
        </>
      )}
      {tab === 'HAN' && (
        <VatTuDetailBoard
          lines={frame.hanLines} cfg={HAN_CFG} readOnly fullHeight
          title="Chi tiết hàn khung" subtitle="Tiến độ hàn ráp theo từng mảnh — chỉ xem"
          bannerLabel="Đồng bộ"
        />
      )}
      {tab === 'SON' && (
        <VatTuDetailBoard
          lines={frame.sonLines} cfg={SON_CFG} readOnly fullHeight
          title="Chi tiết sơn phủ" subtitle="Tiến độ sơn theo loại sơn — chỉ xem"
          bannerLabel="Đồng bộ"
        />
      )}
    </div>
  )
}

// ─── Đan: chỉ hiện "Nhập đan" ──────────────────────────────────────────────────
// Dùng lại đúng component ManhSkuDetail (chế độ 'view') như "Theo dõi xuất đan"/"Theo dõi nhập đan"
// bên kho — đã lược bỏ 2 cấp PO/SKU vì đã ở đúng 1 lệnh. Không hiện "Xuất đan" riêng — chỉ "Nhập
// đan" là đủ để KHSX theo dõi công đoạn Đan.
function WeavingSubStages({ weaving, pointLabel }: { weaving: StageDetails['weaving']; pointLabel: (id: number) => string }) {
  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
        <span style={{ fontSize: 12, fontWeight: 600 }}>Thống kê đan</span>
      </div>
      <ManhSkuDetail lines={weaving.lines} skuQty={weaving.skuQty} pointLabel={pointLabel} variant="view" />
    </div>
  )
}

// ─── Parallel stage helpers ───────────────────────────────────────────────────

const PARALLEL_STAGE_KEYS = new Set<MfgStage>(['FRAME', 'WEAVING', 'CHUYEN_KIEM', 'PACKAGING'])
// Công đoạn hiển thị kèm % (Mua hàng giờ cũng có % thật - audit N1).
const PERCENT_STAGE_KEYS = new Set<MfgStage>(['PURCHASING', 'FRAME', 'WEAVING', 'CHUYEN_KIEM', 'PACKAGING'])

// Các bước con của 1 công đoạn (dùng chung cho % / "không áp dụng" / "xong").
function subStatusesOf(key: MfgStage, details: StageDetails): SubStatus[] {
  if (key === 'FRAME')       return [details.frame.phoi, details.frame.han, details.frame.son]
  if (key === 'WEAVING')     return [details.weaving.xuatDan, details.weaving.nhapDan]
  if (key === 'CHUYEN_KIEM') return [details.chuyenKiem.daKiem]
  if (key === 'PACKAGING')   return [details.packaging.dongGoi]
  return []
}

// Công đoạn mà MỌI bước con đều "không áp dụng" cho lệnh này (vd không có mảnh đan).
function isStageNA(key: MfgStage, details: StageDetails): boolean {
  const subs = subStatusesOf(key, details)
  return subs.length > 0 && subs.every(s => s === 'na')
}

function getStagePercent(key: MfgStage, details: StageDetails): number {
  if (key === 'PURCHASING') return getPurchasingPercent(details.purchasing.materials)
  // % theo SỐ LƯỢNG THẬT (audit T1), cùng hàm với các tab con bên dưới nên hai nơi luôn khớp nhau. Công
  // đoạn có nhiều bước con (Khung cơ khí, Đan) = trung bình cộng % các bước còn áp dụng; bước 'na' bỏ qua,
  // cả công đoạn không áp dụng -> 100 (không kéo lệnh xuống).
  const subs = subStatusesOf(key, details)
  const pcts: number[] = []
  const add = (status: SubStatus, pct: number) => { if (status !== 'na') pcts.push(pct) }
  if (key === 'FRAME') {
    add(subs[0], phoiStageStats(details.frame).pct)
    add(subs[1], aggLineStats(details.frame.hanLines).pct)
    add(subs[2], aggLineStats(details.frame.sonLines).pct)
  } else if (key === 'WEAVING') {
    const t = weavingTotals(details.weaving.lines)
    add(subs[0], pctOf(t.need, t.issued))
    add(subs[1], pctOf(t.need, t.received))
  } else if (key === 'CHUYEN_KIEM') {
    const t = chuyenKiemTotals(details.chuyenKiem.pieces)
    add(subs[0], pctOf(t.need, t.done))
  } else if (key === 'PACKAGING') {
    add(subs[0], pctOf(details.packaging.totalBoxes, details.packaging.daDongQty))
  }
  if (pcts.length === 0) return 100
  const sum = pcts.reduce((a, b) => a + b, 0)
  return Math.max(sum > 0 ? 1 : 0, Math.floor(sum / pcts.length))
}

function isAllDone(details: StageDetails): boolean {
  const ok = (s: SubStatus) => s === 'done' || s === 'na'
  return (
    getPurchasingPercent(details.purchasing.materials) >= 100 &&
    (['FRAME', 'WEAVING', 'CHUYEN_KIEM', 'PACKAGING'] as MfgStage[]).every(k => subStatusesOf(k, details).every(ok))
  )
}

// Dùng cho cột "Công đoạn hiện tại" ở bảng danh sách — 1 nhãn + % duy nhất thay vì 2 cột
// Trạng thái/Tiến độ tách rời như trước.
// Luật (2026-11-09): công đoạn XA NHẤT đã bắt đầu làm; Đóng gói đủ số mà chưa Kết thúc -> "Đóng gói xong · chờ Kết
// thúc" (xem currentStagePick.ts). Thanh tiến độ và % từng công đoạn không đổi.
function currentStageLabel(order: Pick<MfgOrder, 'status' | 'mfgStage'>, details: StageDetails): { label: string; icon: React.ReactNode; pct: number } {
  const pick = pickCurrentStage({
    status: order.status,
    mfgStage: order.mfgStage,
    purchasingPct: getPurchasingPercent(details.purchasing.materials),
    parallel: MFG_STAGES.filter(s => PARALLEL_STAGE_KEYS.has(s.key)).map(s => ({
      key: s.key as ParallelStageInput['key'],
      pct: getStagePercent(s.key, details),
      na: isStageNA(s.key, details),
    })),
  })
  if (pick.kind === 'DONE') return { label: 'Hoàn thành', icon: <CheckCircle2 size={14} />, pct: 100 }
  if (pick.kind === 'PACKED_WAIT_END') {
    const stage = MFG_STAGES.find(s => s.key === 'PACKAGING')!
    return { label: 'Đóng gói xong · chờ Kết thúc', icon: stage.icon, pct: 100 }
  }
  const stage = MFG_STAGES.find(s => s.key === pick.stage)!
  return { label: stage.label, icon: stage.icon, pct: pick.pct }
}

// SKU "Đóng gói xong · chờ Kết thúc" mà QLSX cần bấm Kết thúc (cùng luật với nhãn ở trên; xem isAwaitingFinish).
function isOrderAwaitingFinish(order: Pick<MfgOrder, 'status' | 'mfgStage' | 'floorStage'>, details: StageDetails): boolean {
  return isAwaitingFinish(order.floorStage, pickCurrentStage({
    status: order.status,
    mfgStage: order.mfgStage,
    purchasingPct: getPurchasingPercent(details.purchasing.materials),
    parallel: MFG_STAGES.filter(s => PARALLEL_STAGE_KEYS.has(s.key)).map(s => ({
      key: s.key as ParallelStageInput['key'],
      pct: getStagePercent(s.key, details),
      na: isStageNA(s.key, details),
    })),
  }))
}

// ─── Stage detail card ────────────────────────────────────────────────────────

function StageDetailCard({
  stage,
  isActive,
  details,
  orderDeadline,
  pointLabel,
}: {
  stage: typeof MFG_STAGES[number]
  isActive: boolean
  details: StageDetails
  orderDeadline?: string
  pointLabel: (id: number) => string
}) {
  const statusColor = isActive ? 'var(--amber)' : 'var(--green)'

  return (
    <div style={{ border: '1px solid var(--border)', borderRadius: 10, overflow: 'hidden' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '9px 16px', borderBottom: '1px solid var(--border)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 7, color: 'var(--text2)' }}>
          {stage.icon}
          <span style={{ fontSize: 13, fontWeight: 700 }}>{stage.label}</span>
        </div>
        <span style={{ fontSize: 11, fontWeight: 700, color: statusColor, cursor: stage.key === 'FRAME' ? 'help' : undefined }}
          title={stage.key === 'FRAME' ? frameStatsTitle(details.frame) : undefined}>
          {isActive
            ? PERCENT_STAGE_KEYS.has(stage.key) ? `${getStagePercent(stage.key, details)}%` : 'Đang thực hiện'
            : 'Hoàn thành'}
          {stage.key === 'FRAME' && isActive && <span style={{ fontWeight: 400, color: 'var(--text3)' }}> · trung bình 3 tổ</span>}
        </span>
      </div>

      <div style={{ padding: '12px 16px', background: 'var(--surface)' }}>
        {isStageNA(stage.key, details) && (
          <div style={{ padding: '10px 4px', fontSize: 12, color: 'var(--text3)' }}>Công đoạn này không áp dụng cho lệnh này (sản phẩm không có việc ở bước này)</div>
        )}
        {!isStageNA(stage.key, details) && stage.key === 'PURCHASING' && (
          <PurchasingContent materials={details.purchasing.materials} deadline={orderDeadline} />
        )}
        {!isStageNA(stage.key, details) && stage.key === 'FRAME' && (
          <FrameSubStages frame={details.frame} />
        )}
        {!isStageNA(stage.key, details) && stage.key === 'WEAVING' && (
          <WeavingSubStages weaving={details.weaving} pointLabel={pointLabel} />
        )}
        {!isStageNA(stage.key, details) && stage.key === 'CHUYEN_KIEM' && (
          <ChuyenKiemContent chuyenKiem={details.chuyenKiem} />
        )}
        {!isStageNA(stage.key, details) && stage.key === 'PACKAGING' && (
          <PackagingContent packaging={details.packaging} />
        )}
      </div>
    </div>
  )
}

// ─── Progress tracker ─────────────────────────────────────────────────────────

// Tracker vừa hiển thị tiến độ vừa đóng vai trò "filter" chọn công đoạn xem chi tiết (thay cho
// dãy tab riêng "Chi tiết từng công đoạn" trước đây) — bấm vào 1 công đoạn đã tới (có trong
// reachedStages) để chuyển selectedStage. Công đoạn đang chọn không dùng thêm màu nào (tránh
// đụng ngữ nghĩa xanh lá/cam/xám của trạng thái) — chỉ to hơn + đổ bóng nhẹ để nổi lên.
function MfgStageTracker({
  currentStage,
  allDone = false,
  stagePercents,
  reachedStages,
  selectedStage,
  onSelectStage,
}: {
  currentStage?: MfgStage
  allDone?: boolean
  stagePercents?: Partial<Record<MfgStage, number>>
  reachedStages?: Set<MfgStage>
  selectedStage?: MfgStage | null
  onSelectStage?: (stage: MfgStage) => void
}) {
  const isMobile = useIsMobile()
  const currentIdx = allDone
    ? MFG_STAGES.length
    : currentStage
      ? MFG_STAGES.findIndex(s => s.key === currentStage)
      : -1

  // Điện thoại: 5 bước xếp DỌC (mỗi bước 1 dòng) để thấy đủ cả 5 - trước đây thanh ngang bị cắt, không thấy Đóng gói (B-10).
  if (isMobile) {
    return (
      <div role="list" style={{ display: 'flex', flexDirection: 'column', paddingTop: 4 }}>
        {MFG_STAGES.map(stage => {
          const idx         = MFG_STAGES.findIndex(s => s.key === stage.key)
          const pct         = stagePercents?.[stage.key]
          const done        = allDone || (pct !== undefined ? pct >= 100 : idx < currentIdx)
          const active      = !done && (pct !== undefined ? pct > 0 : idx === currentIdx)
          const clickable   = !!onSelectStage && !!reachedStages?.has(stage.key)
          const isSelected  = selectedStage === stage.key
          const color       = done ? 'var(--green)' : active ? 'var(--amber)' : 'var(--border)'
          const Icon        = STAGE_TRACKER_ICONS[stage.key]
          const showPct     = pct !== undefined && PERCENT_STAGE_KEYS.has(stage.key) && (active || done)
          return (
            <div
              key={stage.key}
              role="listitem"
              onClick={clickable ? () => onSelectStage!(stage.key) : undefined}
              style={{
                display: 'flex', alignItems: 'center', gap: 10, minHeight: 40, padding: '6px 8px', borderRadius: 8,
                cursor: clickable ? 'pointer' : 'default',
                background: isSelected ? 'var(--surface2)' : 'transparent',
                borderBottom: '1px solid var(--border)',
              }}
            >
              <div style={{ width: 22, height: 22, borderRadius: '50%', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: color, color: done || active ? '#fff' : 'var(--text3)' }}>
                {done ? <CheckCircle2 size={13} /> : <Icon size={13} />}
              </div>
              <div style={{ flex: 1, minWidth: 0, fontSize: 13, fontWeight: active || isSelected ? 700 : 600, color: active ? 'var(--amber)' : done ? 'var(--text2)' : 'var(--text3)' }}>
                {stage.label}
              </div>
              {showPct && <div style={{ fontSize: 13, fontWeight: 600, fontVariantNumeric: 'tabular-nums', color: active ? 'var(--amber)' : 'var(--text2)' }}>{pct}%</div>}
            </div>
          )
        })}
      </div>
    )
  }

  // 5 bước × minWidth 64 không vừa điện thoại dọc - cho cuộn ngang thay vì ép chữ đè lên nhau.
  return (
    <div style={{ overflowX: 'auto', paddingTop: 4 }}>
    <div style={{ display: 'flex', alignItems: 'center', minWidth: 440 }}>
      {MFG_STAGES.map((stage, idx) => {
        const pct        = stagePercents?.[stage.key]
        const done        = allDone || (pct !== undefined ? pct >= 100 : idx < currentIdx)
        const active      = !done && (pct !== undefined ? pct > 0 : idx === currentIdx)
        const clickable   = !!onSelectStage && !!reachedStages?.has(stage.key)
        const isSelected  = selectedStage === stage.key
        // Không dùng thêm màu nào — vòng tròn giữ nguyên màu trạng thái (xanh lá/cam/xám).
        // Bước đang chọn "nổi" lên bằng transform: scale + đổ bóng, KHÔNG đổi width/height thật
        // (transform không chiếm thêm chỗ trong layout) — tránh làm dịch layout các bước còn lại
        // khi alignItems:'center' của hàng cha canh lại theo chiều cao (từng bị lỗi khi đổi
        // width/height trực tiếp).
        const color       = done ? 'var(--green)' : active ? 'var(--amber)' : 'var(--border)'
        const Icon        = STAGE_TRACKER_ICONS[stage.key]

        return (
          <div key={stage.key} style={{ display: 'flex', alignItems: 'center', flex: idx < MFG_STAGES.length - 1 ? '1 1 0' : undefined }}>
            <div
              onClick={clickable ? () => onSelectStage!(stage.key) : undefined}
              style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, minWidth: 64, cursor: clickable ? 'pointer' : 'default' }}
            >
              <div style={{
                width: 22, height: 22, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center',
                background: color, color: done || active ? '#fff' : 'var(--text3)',
                transform: isSelected ? 'scale(1.3)' : 'scale(1)',
                boxShadow: isSelected ? '0 3px 8px rgba(0,0,0,0.28)' : undefined,
                transition: 'transform 0.15s, box-shadow 0.15s',
              }}>
                {done ? <CheckCircle2 size={13} /> : <Icon size={13} />}
              </div>
              <div style={{ fontSize: 11, fontWeight: active || isSelected ? 700 : 600, color: active ? 'var(--amber)' : done ? 'var(--text2)' : 'var(--text3)', whiteSpace: 'nowrap' }}>
                {stage.label}{active && pct !== undefined && PERCENT_STAGE_KEYS.has(stage.key) ? ` · ${pct}%` : ''}
              </div>
            </div>
            {idx < MFG_STAGES.length - 1 && (
              <div style={{ flex: 1, height: 2, marginBottom: 18, background: done ? 'var(--green)' : 'var(--border)' }} />
            )}
          </div>
        )
      })}
    </div>
    </div>
  )
}

// ─── Detail page ──────────────────────────────────────────────────────────────

function ThongKeDetailPage({ order, details, onBack, pointLabel }: { order: MfgOrder; details: StageDetails; onBack: () => void; pointLabel: (id: number) => string }) {
  const isMobile  = useIsMobile()
  // order.status đã gộp sẵn quy tắc hoàn thành (xem buildOrderAndDetails: có trạng thái xưởng thì phải
  // Kết thúc) - không tự suy lại từ isAllDone() ở đây, nếu không chi tiết PI sẽ hiện "Hoàn thành" ngay
  // khi đóng gói đủ dù lệnh chưa Kết thúc.
  const isDone    = order.status === 'DONE'
  const isOverdue = isOrderOverdue(order)
  const meta      = STATUS_META[isDone ? 'DONE' : 'PRODUCING']

  // Stage cards to show
  const reachedCards: { stage: typeof MFG_STAGES[number]; isActive: boolean }[] = []

  if (isDone) {
    MFG_STAGES.forEach(stage => reachedCards.push({ stage, isActive: false }))
  } else if (order.status === 'PRODUCING' && order.mfgStage) {
    if (PARALLEL_STAGE_KEYS.has(order.mfgStage)) {
      reachedCards.push({ stage: MFG_STAGES.find(s => s.key === 'PURCHASING')!, isActive: getStagePercent('PURCHASING', details) < 100 })
      for (const stage of MFG_STAGES) {
        if (!PARALLEL_STAGE_KEYS.has(stage.key)) continue
        const pct = getStagePercent(stage.key, details)
        if (pct > 0) reachedCards.push({ stage, isActive: pct < 100 })
      }
    } else {
      const currentIdx = MFG_STAGES.findIndex(s => s.key === order.mfgStage)
      MFG_STAGES.forEach((stage, idx) => {
        if (idx <= currentIdx) reachedCards.push({ stage, isActive: idx === currentIdx })
      })
    }
  }

  // Luôn đúng 1 công đoạn được xem chi tiết tại một thời điểm (thay vì xếp chồng mọi card công đoạn
  // đã tới, có thể rất dài khi PO đã Hoàn thành) — chọn bằng cách bấm thẳng vào công đoạn đã tới trên
  // thanh "Trạng thái sản xuất" (MfgStageTracker), không còn dãy tab riêng bên dưới. Mặc định chọn
  // công đoạn đang thực hiện; nếu đã xong hết thì mặc định chọn công đoạn cuối cùng.
  const [selectedStage, setSelectedStage] = useState<MfgStage | null>(
    // Công đoạn "không áp dụng" không bao giờ là thẻ mặc định (chỉ có dòng "không áp dụng" để xem).
    reachedCards.find(c => c.isActive)?.stage.key
      ?? [...reachedCards].reverse().find(c => !isStageNA(c.stage.key, details))?.stage.key
      ?? reachedCards[reachedCards.length - 1]?.stage.key ?? null,
  )
  const selectedCard = reachedCards.find(c => c.stage.key === selectedStage) ?? null
  const reachedStages = new Set(reachedCards.map(c => c.stage.key))

  const stagePercents: Partial<Record<MfgStage, number>> | undefined =
    order.mfgStage && PARALLEL_STAGE_KEYS.has(order.mfgStage)
      ? {
          PURCHASING:  getStagePercent('PURCHASING',  details),
          FRAME:       getStagePercent('FRAME',       details),
          WEAVING:     getStagePercent('WEAVING',     details),
          CHUYEN_KIEM: getStagePercent('CHUYEN_KIEM', details),
          PACKAGING:   getStagePercent('PACKAGING',   details),
        }
      : undefined

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: isMobile ? 14 : 20, flexWrap: 'wrap' }}>
        <button
          onClick={onBack}
          style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '6px 12px', border: '1px solid var(--border)', borderRadius: 8, background: 'var(--surface)', cursor: 'pointer', fontSize: 13, fontWeight: 600, color: 'var(--text2)' }}
        >
          <ArrowLeft size={15} />
          Quay lại danh sách
        </button>
        <span style={{ color: 'var(--text3)', fontSize: 13 }}>/</span>
        <span style={{ fontSize: 13, color: 'var(--text3)' }}>Chi tiết lệnh</span>
      </div>

      {/* Header card */}
      <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, padding: isMobile ? 14 : '16px 24px', marginBottom: 16 }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
          <div style={{ minWidth: 0 }}>
            {/* 2026-10-20 (mục 53): QLSX tìm theo PI/SKU nên tên SKU + mã xưởng là tiêu đề chính; PI/PO là dòng phụ (trước đây mã PO to nhất). */}
            <div style={{ fontSize: isMobile ? 17 : 20, fontWeight: 800, wordBreak: 'break-word' }}>{order.productName}</div>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap', marginTop: 4 }}>
              <span style={{ fontWeight: 600, fontSize: 14, color: 'var(--text)', whiteSpace: 'nowrap' }}>{order.sku}</span>
              <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text2)', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>{lineCode(order, order.piCode)}</span>
              <MaterialChoiceTags wire={order.wireMaterial} cushion={order.cushionMaterial} />
            </div>
            <div style={{ fontSize: 13, color: 'var(--text3)', marginTop: 4 }}>PO: <span style={{ fontWeight: 600, color: 'var(--text2)', whiteSpace: 'nowrap' }}>{order.code}</span></div>
          </div>
          <span style={{ display: 'inline-block', padding: '5px 16px', borderRadius: 20, fontSize: 13, fontWeight: 700, background: meta.bg, color: meta.color, border: `1px solid ${meta.border}`, whiteSpace: 'nowrap' }}>
            {meta.label}
          </span>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 28px', marginTop: 14, paddingTop: 14, borderTop: '1px solid var(--border)', fontSize: 13, color: 'var(--text3)' }}>
          <span>Khách hàng: <span style={{ fontWeight: 600, color: 'var(--text)' }}>{order.customer}</span></span>
          <span>Số lượng: <span style={{ fontWeight: 600, color: 'var(--text)' }}>{order.quantity.toLocaleString('vi-VN')}</span></span>
          <span>Ngày tạo: <span style={{ fontWeight: 600, color: 'var(--text)' }}>{format(new Date(order.approvedAt), 'dd/MM/yyyy')}</span></span>
          <span>
            Hạn giao: <span style={{ fontWeight: 600, color: isOverdue ? 'var(--fg-dc2626)' : 'var(--text)' }}>
              {order.deadline ? format(new Date(order.deadline), 'dd/MM/yyyy') : '—'}{isOverdue ? ' · Quá hạn' : ''}
            </span>
          </span>
        </div>
      </div>

      {/* Production status */}
      <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, padding: isMobile ? 14 : '16px 24px', marginBottom: 20 }}>
        <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 14 }}>Trạng thái sản xuất</div>

        {isDone
          ? <MfgStageTracker allDone reachedStages={reachedStages} selectedStage={selectedStage} onSelectStage={setSelectedStage} />
          : <MfgStageTracker currentStage={order.mfgStage} stagePercents={stagePercents} reachedStages={reachedStages} selectedStage={selectedStage} onSelectStage={setSelectedStage} />}

        {selectedCard && (
          <div style={{ marginTop: 20 }}>
            <StageDetailCard stage={selectedCard.stage} isActive={selectedCard.isActive} details={details} orderDeadline={order.deadline} pointLabel={pointLabel} />
          </div>
        )}
      </div>
    </div>
  )
}

// ─── List page ────────────────────────────────────────────────────────────────

// Trạng thái lệnh sản xuất (PI) tối thiểu cần để quyết định 1 SKU đã "vào sản xuất" hay còn "lên kế
// hoạch". productionOrderId đã có sẵn thẳng trên item (BE ghi lúc duyệt, xem
// production-invoices.service.ts createFromApproval) - dùng trực tiếp để tra tiến độ Hàn/Sơn/Đan
// theo batch, KHÔNG cần dò lại qua resolveProductionOrderId()/poInfoMap như trước (đã bỏ, xem
// buildBatchProgressData). Các field mfgProductId/productVariant/salesOrder*/deliveryDeadline/
// decidedAt/requestedAt chỉ dùng khi item được duyệt mà KHÔNG có Sku (PlanForm) tương ứng — xem
// buildSyntheticSku().
type FloorStage = 'PENDING' | 'ACTIVE' | 'PAUSED' | 'FINISHED'
interface PIApprovalItem {
  id: string
  mfgProductId: string
  productionOrderId?: string | null
  /** QLSX kiểm soát qua nút Bắt đầu/Kết thúc (2026-08-31) - null khi chưa có ProductionOrder. */
  floorStage?: FloorStage | null
  /** true = định mức đã ghim cho SKU này KHÁC bản ACTIVE hiện tại - hiện nút "Nạp lại định mức"
   *  (2026-09-21, Việc 3b). Cùng idiom floorStage - null khi chưa có ProductionOrder. */
  bomOutOfDate?: boolean | null
  wireMaterial?: MaterialChoice | null
  cushionMaterial?: MaterialChoice | null
  prodApproval?: { status?: string }
  quantity?: number
  /** Phần A – Đợt 2 */
  lsxCode?: string | null
  workshop?: WorkshopRef | null
  salesOrderId?: string
  salesOrderCode?: string
  productVariant?: { mfgProduct?: { name?: string; factoryCode?: string } }
  deliveryDeadline?: string
  decidedAt?: string
  requestedAt?: string
  /** Huỷ lệnh theo SKU (23/11): thời điểm Sếp duyệt huỷ dòng này, null = đang chạy (getProductionInvoices đã trả). */
  cancelledAt?: string | null
}
interface PIStatusRow { id: string; code: string; status: string; items?: PIApprovalItem[]; displayCode?: string; lsxCodes?: string[]; hasMaterialIssue?: boolean; canManage?: boolean }

// 1 dòng đã duyệt trong "Bảng thống kê" - định danh CHUẨN (piId/itemId/orderId/poCode/piCode/
// deliveryDeadline) lấy THẲNG từ chính ProductionInvoiceItem đang duyệt, không suy ngược qua Sku
// nữa (Sku chỉ còn dùng để lấy định mức/vật tư hiển thị, xem buildOrderRow). Chính xác hơn cách
// cũ (poInfoMap dò theo mfgProductId, "lấy ProductionOrder đầu tiên tìm thấy" - có thể sai nếu 1
// sản phẩm có nhiều lệnh) vì ở đây picked đúng 1-1 theo chính item đang xét.
interface ApprovedRow {
  pf: Sku
  skuQty: number
  piId: string
  itemId: string
  orderId: string | null
  poCode: string | null
  piCode: string
  /** Phần A – Đợt 2: mã hiển thị của cả lệnh (LSX các dòng nối " + ", chưa có thì mã PI), LSX của dòng, xưởng, đã xuất sắt chưa. */
  piDisplayCode: string
  lsxCode: string | null
  workshop: WorkshopRef | null
  /** false = lệnh chỉ XEM (BE trả canManage theo phạm vi xưởng của QLSX); BE cũ thiếu -> true. */
  canManage: boolean
  hasMaterialIssue: boolean
  deliveryDeadline?: string
  floorStage: FloorStage | null
  bomOutOfDate: boolean | null
  wireMaterial: MaterialChoice | null
  cushionMaterial: MaterialChoice | null
  /** Huỷ theo SKU (23/11): thời điểm Sếp duyệt huỷ, null = đang chạy. 03/12 (nghiệp vụ 1b): dòng huỷ vẫn hiện, xám "Đã huỷ". */
  cancelledAt: string | null
}

// SKU nào cũng được duyệt qua đúng 1 ProductionInvoiceItem, nhưng không phải SKU nào cũng có bản
// ghi Sku (PlanForm) đi kèm — Sku chỉ tồn tại khi KHSX tự tay tạo qua "Lệnh sản xuất mới" (POST
// /skus). Nếu PI/Item được tạo/duyệt qua đường khác (vd Admin), ProductionOrder vẫn được BE tự
// sinh thật khi Sếp duyệt, nhưng KHÔNG có Sku nào khớp — trước đây "Bảng thống kê" chỉ đọc từ
// skusData nên các lệnh này biến mất hoàn toàn dù đã duyệt xong. Dựng 1 Sku "giả" tối thiểu từ
// chính PI + Item đã duyệt để lệnh vẫn lên danh sách (thiếu mỗi phần định mức/vật tư do KHSX nhập
// tay - các fetch* bên trên đã tự trả rỗng khi không có gì, không crash).
function buildSyntheticSku(pi: PIStatusRow, item: PIApprovalItem, customerName: string | undefined): Sku {
  return {
    id: `pi-item:${pi.id}:${item.id}`,
    exportOrderId: item.salesOrderId ?? null,
    mfgProductId: item.mfgProductId,
    status: 'APPROVED',
    piCode: pi.code,
    productionInvoiceId: pi.id,
    customerName: customerName ?? null,
    createdAt: item.decidedAt ?? item.requestedAt ?? new Date().toISOString(),
    exportOrder: item.salesOrderCode
      ? { id: item.salesOrderId ?? '', poNumber: item.salesOrderCode, deliveryDate: item.deliveryDeadline }
      : undefined,
    mfgProduct: {
      id: item.mfgProductId,
      factoryCode: item.productVariant?.mfgProduct?.factoryCode ?? '—',
      name: item.productVariant?.mfgProduct?.name ?? '',
    },
  }
}

// ─── Lớp 1: tiến độ theo PI (gộp các SKU) ────────────────────────────────────────────────────────
// "Tổng hợp lệnh SX" thống kê 2 lớp (2026-09-21): lớp 1 = PI (lệnh sản xuất), lớp 2 = từng SKU trong PI. Số của
// PI = cộng dồn số lượng THẬT của các SKU (không lấy trung bình phần trăm), riêng Phôi dùng số cả PI (gồm cả
// phần đợt cắt cũ chưa gắn SKU). Dựng StageDetails gộp rồi dùng lại đúng các hàm % / "không áp dụng" / "xong"
// của lớp SKU để 2 lớp luôn cùng một cách tính.

interface PiRow {
  piId: string
  piCode: string
  /** Phần A – Đợt 2 */
  displayCode: string
  lsxCodes: string[]
  hasMaterialIssue: boolean
  workshop: WorkshopRef | null
  canManage: boolean
  /** SKU còn chạy - mọi số của lệnh (tiến độ, số SKU, hạn, trạng thái xưởng) chỉ tính từ đây. */
  rows: { order: MfgOrder; details: StageDetails }[]
  /** SKU đã huỷ (03/12, nghiệp vụ 1b): chỉ để hiện xám "Đã huỷ" ở chi tiết lệnh, không cộng vào lệnh. */
  cancelledRows: { order: MfgOrder; details: StageDetails }[]
  order: { status: OrderStatus; mfgStage?: MfgStage }
  details: StageDetails
  deadline?: string        // sớm nhất trong các SKU
  overdue: boolean         // có ít nhất 1 SKU quá hạn
  customers: string
  poCodes: string
  floorCounts: Record<FloorStage, number>
}

function combineSubStatus(list: SubStatus[]): SubStatus {
  const a = list.filter(s => s !== 'na')
  if (a.length === 0) return 'na'
  if (a.every(s => s === 'done')) return 'done'
  return a.some(s => s !== 'pending') ? 'in-progress' : 'pending'
}

function aggregateDetails(items: StageDetails[], phoiProgress: BePhoiProgressItem[] | null, phoiVtTpKnown: boolean): StageDetails {
  const phoiMaterials = mapPhoiProgress(phoiProgress ?? [], null)
  const phoiVtTpLines = items.flatMap(d => d.frame.phoiVtTpLines)
  const vt = lineTotals(phoiVtTpLines)
  const phoiNeed = phoiMaterials.reduce((a, m) => a + m.need, 0) + vt.need
  const phoiDone = phoiMaterials.reduce((a, m) => a + m.done, 0) + vt.done
  return {
    purchasing: { materials: items[0].purchasing.piMaterials, piMaterials: items[0].purchasing.piMaterials }, // cả PI = toàn bộ đề xuất mua gộp theo PI
    frame: {
      phoi: subStatusOf(phoiNeed, phoiDone, phoiProgress !== null && phoiVtTpKnown),
      han: combineSubStatus(items.map(d => d.frame.han)),
      son: combineSubStatus(items.map(d => d.frame.son)),
      phoiMaterials, phoiVtTpLines,
      phoiMaterialYieldRows: items.flatMap(d => d.frame.phoiMaterialYieldRows),
      phoiUnassignedDone: unassignedCutOf(phoiProgress ?? []),
      hanLines: items.flatMap(d => d.frame.hanLines),
      sonLines: items.flatMap(d => d.frame.sonLines),
    },
    weaving: {
      xuatDan: combineSubStatus(items.map(d => d.weaving.xuatDan)),
      nhapDan: combineSubStatus(items.map(d => d.weaving.nhapDan)),
      lines: items.flatMap(d => d.weaving.lines),
      skuQty: items.reduce((a, d) => a + d.weaving.skuQty, 0),
    },
    chuyenKiem: {
      daKiem: combineSubStatus(items.map(d => d.chuyenKiem.daKiem)),
      pieces: items.flatMap(d => d.chuyenKiem.pieces),
    },
    packaging: {
      dongGoi: combineSubStatus(items.map(d => d.packaging.dongGoi)),
      totalBoxes: items.reduce((a, d) => a + d.packaging.totalBoxes, 0),
      daDongQty: items.reduce((a, d) => a + d.packaging.daDongQty, 0),
    },
  }
}

function buildPiRows(approvedRows: ApprovedRow[], orderRows: { order: MfgOrder; details: StageDetails }[], batch: BatchProgressData | null): PiRow[] {
  const byPi = new Map<string, { row: ApprovedRow; item: { order: MfgOrder; details: StageDetails } }[]>()
  approvedRows.forEach((row, i) => {
    const arr = byPi.get(row.piId) ?? []
    arr.push({ row, item: orderRows[i] })
    byPi.set(row.piId, arr)
  })
  return Array.from(byPi.entries()).flatMap(([piId, list]): PiRow[] => {
    // 03/12 (nghiệp vụ 1b): SKU đã huỷ tách riêng - hiện xám ở chi tiết lệnh, không cộng vào bất kỳ số nào của lệnh.
    const rows = list.filter(l => !l.row.cancelledAt).map(l => l.item)
    const cancelledRows = list.filter(l => l.row.cancelledAt).map(l => l.item)
    // Lệnh chỉ còn SKU đã huỷ: BE đã chuyển PI sang CANCELLED (đã bỏ ở approvedRows) - phòng dữ liệu lệch thì cũng bỏ.
    if (rows.length === 0) return []
    const details = aggregateDetails(
      rows.map(r => r.details),
      batch?.phoiProgressByPi[piId] ?? null,
      !!batch && !batch.failed.includes('production-batch-plan(PHOI)'),
    )
    const done = rows.every(r => r.order.status === 'DONE')
    const purchPct = getPurchasingPercent(details.purchasing.materials)
    const anyExecProgress = Array.from(PARALLEL_STAGE_KEYS).some(k => !isStageNA(k, details) && getStagePercent(k, details) > 0)
    const floorCounts: Record<FloorStage, number> = { PENDING: 0, ACTIVE: 0, PAUSED: 0, FINISHED: 0 }
    for (const r of rows) if (r.order.floorStage) floorCounts[r.order.floorStage]++
    const uniq = (vals: string[]) => Array.from(new Set(vals.filter(v => v && v !== '—')))
    return [{
      piId,
      piCode: list[0].row.piCode,
      displayCode: list[0].row.piDisplayCode,
      lsxCodes: Array.from(new Set(rows.flatMap(r => (r.order.lsxCode ? [r.order.lsxCode] : [])))),
      hasMaterialIssue: list[0].row.hasMaterialIssue,
      workshop: rows.find(r => r.order.workshop)?.order.workshop ?? null,
      canManage: list[0].row.canManage,
      rows,
      cancelledRows,
      order: { status: done ? 'DONE' : 'PRODUCING', mfgStage: done ? undefined : (purchPct < 100 && !anyExecProgress ? 'PURCHASING' : 'FRAME') },
      details,
      // 02/12: hạn sớm nhất chỉ xét SKU còn phải giao (trước lấy cả SKU đã xong -> ô hiện ngày cũ mà tô đỏ vì SKU khác).
      deadline: earliestOpenDeadline(rows.map(r => ({ deadline: r.order.deadline, delivered: isDelivered(r.order) }))),
      overdue: rows.some(r => isOrderOverdue(r.order)),
      customers: uniq(rows.map(r => r.order.customer)).join(', ') || '—',
      poCodes: uniq(rows.map(r => r.order.code)).join(', ') || '—',
      floorCounts,
    }]
  })
}

/** "2 SKU" hoặc "2 SKU · 1 đã huỷ" (03/12, nghiệp vụ 1b) - số SKU của lệnh chỉ đếm SKU còn chạy. */
function skuCountText(p: Pick<PiRow, 'rows' | 'cancelledRows'>): string {
  return `${p.rows.length} SKU${p.cancelledRows.length > 0 ? ` · ${p.cancelledRows.length} đã huỷ` : ''}`
}

// Tóm tắt trạng thái xưởng của cả PI (đếm số SKU theo từng trạng thái).
function PiFloorSummary({ counts }: { counts: Record<FloorStage, number> }) {
  const order: FloorStage[] = ['ACTIVE', 'PAUSED', 'PENDING', 'FINISHED']
  const parts = order.filter(k => counts[k] > 0)
  if (parts.length === 0) return <span style={{ fontSize: 12, color: 'var(--text3)' }}>—</span>
  return (
    <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
      {parts.map(k => (
        <span key={k} style={{ display: 'inline-block', padding: '2px 8px', borderRadius: 20, fontSize: 11, fontWeight: 700, background: FLOOR_STAGE_META[k].bg, color: FLOOR_STAGE_META[k].color, whiteSpace: 'nowrap' }}>
          {counts[k]} {FLOOR_STAGE_META[k].label.toLowerCase()}
        </span>
      ))}
    </div>
  )
}

// Thẻ 1 dòng (PI hoặc SKU) thay cho dòng bảng trên điện thoại: tiêu đề + công đoạn hiện tại + lưới số liệu + chân thẻ.
function MobileRowCard({ onClick, title, aside, subtitle, stage, variance, meta, metaInline, footer, focusKeys }: {
  onClick: () => void
  focusKeys?: ReadonlyArray<string | null | undefined>
  title: React.ReactNode
  aside?: React.ReactNode
  subtitle?: React.ReactNode
  stage: { label: string; icon: React.ReactNode; pct: number }
  variance?: boolean
  meta: { label: string; value: React.ReactNode }[]
  metaInline?: boolean
  footer?: React.ReactNode
}) {
  return (
    <div className="card" {...focusAttrAny(focusKeys ?? [])} role="button" tabIndex={0} onClick={onClick}
      onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick() } }}
      style={{ padding: '12px 14px', cursor: 'pointer' }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
        <div style={{ fontWeight: 700, fontSize: 14, wordBreak: 'break-word', minWidth: 0 }}>{title}</div>
        {aside && <div style={{ marginLeft: 'auto' }}>{aside}</div>}
      </div>
      {subtitle && <div style={{ fontSize: 12, color: 'var(--text2)', marginTop: 2, wordBreak: 'break-word' }}>{subtitle}</div>}
      <div style={{ marginTop: 6 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 12, fontWeight: 600, color: 'var(--text2)', marginBottom: 4 }}>
          {stage.icon} {stage.label}
          {variance && <><AlertTriangle size={12} color="var(--red)" /><span style={{ fontSize: 11, color: 'var(--red)' }}>lệch bộ</span></>}
        </div>
        <ProgressBar value={stage.pct} max={100} />
      </div>
      {metaInline ? (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '2px 14px', marginTop: 8, fontSize: 12, color: 'var(--text2)' }}>
          {meta.map((m) => (
            <span key={m.label} style={{ minWidth: 0, wordBreak: 'break-word' }}>
              {m.label} <span style={{ color: 'var(--text)', fontWeight: 500 }}>{m.value}</span>
            </span>
          ))}
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8, marginTop: 10, fontSize: 13 }}>
          {meta.map(m => (
            <div key={m.label} style={{ minWidth: 0 }}>
              <div style={{ color: 'var(--text2)', fontSize: 12 }}>{m.label}</div>
              <div style={{ wordBreak: 'break-word' }}>{m.value}</div>
            </div>
          ))}
        </div>
      )}
      {footer && <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid var(--border)' }}>{footer}</div>}
    </div>
  )
}

// SKU đã huỷ (03/12, nghiệp vụ 1b): nhãn xám "Đã huỷ dd/MM/yyyy" ở chi tiết lệnh.
function CancelledBadge({ at }: { at: string | null }) {
  return (
    <span style={{ display: 'inline-block', padding: '2px 8px', borderRadius: 20, fontSize: 11, fontWeight: 700, background: 'var(--border)', color: 'var(--text2)', whiteSpace: 'nowrap' }}>
      Đã huỷ{at ? ` ${format(new Date(at), 'dd/MM/yyyy')}` : ''}
    </span>
  )
}
const CANCELLED_TITLE = 'SKU đã huỷ - không còn làm, không cộng vào tiến độ của lệnh'

function DeadlineText({ deadline, overdue, overdueLabel }: { deadline?: string; overdue: boolean; overdueLabel: string }) {
  return (
    <span style={{ color: overdue ? 'var(--fg-dc2626)' : undefined, fontWeight: overdue ? 700 : undefined }}>
      {deadline ? format(new Date(deadline), 'dd/MM/yyyy') : '—'}
      {overdue && <span style={{ display: 'block', fontSize: 11 }}>{overdueLabel}</span>}
    </span>
  )
}

// Trang "Tổng hợp lệnh SX" có 2 chế độ xem (2026-10-29, changelog BE 2026-09-25 mục 32.24): "Theo lệnh" (danh sách PI cũ) và
// "Bảng mốc" (mỗi SKU × 9 mốc tô màu trễ/sắp tới hạn). Chọn qua ?view=moc để link tin sáng/cảnh báo hạn giao mở thẳng Bảng mốc.
export default function ThongKePagePlan() {
  const [view, setView] = useUrlState('view')
  const isBoard = view === 'moc'
  const isCapacity = view === 'nang-luc' // Phần A – Đợt 3 (YC10): năng lực 1,3 cont/ngày
  const isSync = view === 'dong-bo'
  const viewSwitch = (
    // Thanh tab cấp 1 dùng chung (không bẻ dòng, cuộn ngang được). Nằm hàng riêng NGAY DƯỚI BossPageHeader ở cả 4 tab.
    <div style={{ minWidth: 0, maxWidth: '100%' }}>
      <UnderlineTabs
        ariaLabel="Chế độ xem Tổng hợp lệnh SX"
        value={isBoard ? 'moc' : isCapacity ? 'nang-luc' : isSync ? 'dong-bo' : 'lenh'}
        onChange={k => setView(k === 'lenh' ? null : k)}
        items={[
          { key: 'lenh', label: 'Theo lệnh' },
          { key: 'moc', label: 'Bảng mốc' },
          { key: 'nang-luc', label: 'Năng lực' },
          { key: 'dong-bo', label: 'Đồng bộ Phôi – Hàn', shortLabel: 'Đồng bộ' },
        ]}
      />
    </div>
  )
  if (isCapacity) return <CapacityView viewSwitch={viewSwitch} />
  if (isSync) return <PieceSyncView viewSwitch={viewSwitch} />
  return isBoard ? <MilestoneBoardView viewSwitch={viewSwitch} /> : <OrderSummaryView viewSwitch={viewSwitch} />
}

const WORKSHOP_FILTER_KEY = 'tong-hop-lenh-sx:workshop'

function OrderSummaryView({ viewSwitch }: { viewSwitch: React.ReactNode }) {

  const { data: skusData, isLoading, error: skusError, refetch: refetchSkus } = useFetch<Sku[]>(() => api.getSkus(), [])
  const { data: pisData, error: pisError, refetch: refetchPis } = useFetch<PIStatusRow[]>(() => api.getProductionInvoices(), [])
  // SKU mới/đổi từ phòng khác: tự tải lại NGẦM (2026-10-17) - trang bảng thống kê/nút bấm
  // (Bắt đầu/Tạm dừng/Kết thúc), không có form nhập văn bản nào bị đè khi tải lại.
  // 'production-orders': nút "Bắt đầu"/"Tạm dừng"/"Kết thúc" (floor-gate) cũng đổi dữ liệu ở đúng
  // bảng này - nhiều vai (QLSX/Hàn/Sơn/Phôi) có thể cùng xem trang này.
  useRealtimeRefetch(['skus', 'production-orders'], () => { void refetchSkus(); void refetchPis() })
  const { data: weavingPointsData } = useFetch<WeavingPointLite[]>(() => (api as any).getWeavingPoints(), [])
  const { proposals, proposalsReady, proposalsError, reloadProposals } = useInspection()
  // Mã khách hàng cho các lệnh KHÔNG có Sku (PlanForm) đi kèm — xem buildSyntheticSku(). Sku thật
  // đã tự có customerName do KHSX nhập tay lúc tạo, không cần map này.
  const { data: salesOrdersData } = useFetch<{ id: string; customerName: string }[]>(() => api.getSalesOrders(), [])
  const customerByOrderId = useMemo(() => new Map((salesOrdersData ?? []).map(o => [o.id, o.customerName])), [salesOrdersData])

  // Nguồn "sự thật" của 1 dòng lệnh là ProductionInvoiceItem đã được SẾP DUYỆT (tự động sinh
  // ProductionOrder ngay lúc duyệt, xem comment buildSyntheticSku) — KHÔNG phải Sku (PlanForm):
  // Sku chỉ tồn tại khi KHSX tự tay tạo qua "Lệnh sản xuất mới" (POST /skus), nên trước đây lọc
  // thẳng theo skusData khiến lệnh nào duyệt qua đường khác (vd Admin) biến mất khỏi bảng dù
  // ProductionOrder đã có thật. Match từng item đã duyệt với đúng Sku của nó (nếu có) theo cặp
  // PI+mfgProduct để giữ nguyên định mức/vật tư KHSX đã nhập; item không có Sku khớp vẫn phải lên
  // danh sách (dựng Sku giả) — mỗi item đã duyệt = đúng 1 dòng, không gộp theo PI dù nhiều SKU của
  // cùng 1 PI (gộp) đều xuất hiện tách riêng.
  const skuByPiAndProduct = useMemo(() => {
    const m = new Map<string, Sku>()
    for (const pf of skusData ?? []) {
      if (pf.status === 'DRAFT' || !pf.productionInvoiceId) continue
      m.set(`${pf.productionInvoiceId}:${pf.mfgProductId}`, pf)
    }
    return m
  }, [skusData])
  const skuByProduct = useMemo(() => {
    const m = new Map<string, Sku>()
    for (const pf of skusData ?? []) {
      if (pf.status === 'DRAFT') continue
      if (!m.has(pf.mfgProductId)) m.set(pf.mfgProductId, pf)
    }
    return m
  }, [skusData])
  const approvedRows = useMemo(() => {
    const rows: ApprovedRow[] = []
    for (const pi of pisData ?? []) {
      // PI đã huỷ không còn là việc phải làm - Bảng mốc cũng bỏ (BE milestone-board, test thật 32.27).
      if (pi.status === 'CANCELLED') continue
      for (const item of pi.items ?? []) {
        if (item.prodApproval?.status !== 'APPROVED') continue
        // SKU huỷ theo SKU (23/11): BE để duyệt APPROVED + floorStage FINISHED nên trước 02/12 hiện "Hoàn thành 100%".
        // 03/12 (nghiệp vụ 1b): vẫn giữ dòng (cancelledAt) để chi tiết lệnh hiện xám "Đã huỷ"; buildPiRows tách ra, KHÔNG cộng vào
        // tiến độ / số SKU / hạn / trạng thái của lệnh (Bảng mốc, Năng lực vẫn bỏ hẳn ở BE).
        const pf = skuByPiAndProduct.get(`${pi.id}:${item.mfgProductId}`)
          ?? skuByProduct.get(item.mfgProductId)
          ?? buildSyntheticSku(pi, item, item.salesOrderId ? customerByOrderId.get(item.salesOrderId) : undefined)
        rows.push({
          pf,
          skuQty: item.quantity ?? 0,
          piId: pi.id,
          itemId: item.id,
          orderId: item.productionOrderId ?? null,
          poCode: item.salesOrderCode ?? null,
          piCode: pi.code,
          piDisplayCode: pi.displayCode || pi.code,
          lsxCode: item.lsxCode ?? null,
          workshop: item.workshop ?? null,
          canManage: pi.canManage ?? true,
          hasMaterialIssue: !!pi.hasMaterialIssue,
          deliveryDeadline: item.deliveryDeadline,
          floorStage: item.floorStage ?? null,
          bomOutOfDate: item.bomOutOfDate ?? null,
          wireMaterial: item.wireMaterial ?? null,
          cushionMaterial: item.cushionMaterial ?? null,
          cancelledAt: item.cancelledAt ?? null,
        })
      }
    }
    return rows
  }, [pisData, skuByPiAndProduct, skuByProduct, customerByOrderId])
  const weavingPoints = useMemo(() => weavingPointsData ?? [], [weavingPointsData])
  const pointLabel = (id: number) => {
    const p = weavingPoints.find(w => w.id === id)
    return p?.fullName ? `${p.code} (${p.fullName})` : (p?.code ?? `#${id}`)
  }

  // 6 request CỐ ĐỊNH cho cả trang (xem buildBatchProgressData) thay vì tới 6×N như trước - đây là
  // async call DUY NHẤT còn lại của toàn màn, buildOrderRow() giờ hoàn toàn đồng bộ.
  // Tải lại CHỈ khi danh sách dòng thật sự đổi (batchKey), không phải mỗi lần approvedRows đổi tham chiếu (các
  // nguồn skus/PI/đơn hàng về lệch nhau làm approvedRows dựng lại nhiều lần -> tải trùng 3 vòng). Trong lúc
  // dữ liệu chưa khớp danh sách hiện tại (vd lần tải đầu chạy khi danh sách còn rỗng), coi là ĐANG TẢI - trước
  // đây dùng nhầm dữ liệu rỗng đó cho các lệnh thật nên có lúc Chuyền kiểm bị tính "không áp dụng" và trang
  // chi tiết chọn sai công đoạn (tái hiện được ~1/5 lần mở).
  const batchKey = useMemo(() => batchKeyOf(approvedRows), [approvedRows])
  const { data: batchDataRaw, isLoading: batchLoading, error: batchError, refetch: refetchBatch } = useFetch(
    () => buildBatchProgressData(approvedRows),
    [batchKey],
  )
  // Tiến độ xưởng / KCS / kho đan đổi -> tải lại NGẦM phần tiến độ (6 request batch), gom 5 giây như Bảng mốc. Test thật
  // 32.27: trước đây màn này chỉ nghe 'skus' / 'production-orders' nên số Hàn/Sơn/KCS đứng yên tới khi tải lại trang.
  useRealtimeRefetch(
    ['production-batches', 'qc-reviews', 'floor', 'steel-issues', 'weaving-issues', 'material-yield-issues'],
    () => { void refetchBatch() },
    { debounceMs: 5000 },
  )
  const batchFresh = !!batchDataRaw && batchDataRaw.key === batchKey
  const batchData = batchFresh ? batchDataRaw : null
  // batchError khiến batchFresh mãi false (batchDataRaw không đổi) - phải tách khỏi rowsLoading,
  // nếu không bảng kẹt "Đang tải..." vĩnh viễn thay vì báo lỗi + cho Thử lại.
  // Chờ cả đề xuất mua (giờ chỉ tải khi có màn cần, xem InspectionContext): chưa tải xong mà dựng bảng thì bước "Mua hàng"
  // hiện "xong" sai trong lúc chờ.
  // 26/12/2026: danh sách lệnh / đề xuất mua chưa về hoặc lỗi thì bảng KHÔNG BIẾT - không được ghi "Không có lệnh nào" hay số 0.
  const listError = (pisData ? null : pisError) ?? (proposals.length === 0 ? proposalsError : null)
  const rowsError = skusError ?? batchError ?? listError
  const rowsLoading = !rowsError && (batchLoading || !batchFresh || !proposalsReady || !pisData)
  const retryRows = () => { void refetchSkus(); void refetchPis(); void refetchBatch(); if (proposalsError) reloadProposals() }
  // Các dòng cùng PI - để mỗi dòng biết dây/nệm của dòng khác mà ẩn khỏi bảng Mua hàng (xem buildOrderRow).
  const rowsByPi = useMemo(() => {
    const m = new Map<string, ApprovedRow[]>()
    // Giữ cả SKU đã huỷ (QA 03/12): dòng mua dây/nệm riêng của SKU huỷ có thể còn (đã ký NCC, BE chỉ hạ số) - phải biết nó là
    // của SKU khác để KHÔNG hiện nhầm vào bảng Mua hàng của SKU còn chạy.
    for (const r of approvedRows) m.set(r.piCode, [...(m.get(r.piCode) ?? []), r])
    return m
  }, [approvedRows])
  const orderRows = useMemo(
    () => approvedRows.map(row => buildOrderRow(row, proposals, batchData ?? EMPTY_BATCH_DATA, rowsByPi.get(row.piCode))),
    [approvedRows, proposals, batchData, rowsByPi],
  )

  const [filter, setFilter]         = useState<PlanListFilter>('all')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [selectedPiId, setSelectedPiId] = useState<string | null>(null)
  // Tin "đã đóng gói đủ - bấm Kết thúc" trỏ ?pi=<id lệnh>&focus=PRODUCTION_INVOICE_ITEM:<id SKU>: mở thẳng bảng SKU của lệnh.
  const [piParam, setPiParam] = useUrlState('pi')
  const [search, setSearch]         = useState('')
  const [page, setPage]             = useState(1)

  // Chỉ QLSX (mfgRole=PRODUCTION_MANAGER) mới thấy nút Bắt đầu/Kết thúc - Boss/KHSX dùng chung
  // component này nhưng chỉ xem badge trạng thái xưởng, không có quyền thao tác (khớp
  // @RequireRole(BUSINESS_ROLES.PRODUCTION_MANAGER) ở BE production-orders.controller.ts).
  const { user } = useAuth()
  const canManageFloor = user?.mfgRole === 'PRODUCTION_MANAGER'
  // QLSX theo xưởng (2026-11-12): có phạm vi thì chỉ hiện nhãn xưởng; KHÔNG giới hạn thì có ô lọc Xưởng.
  const { scopedWorkshopId, scopedWorkshopName } = useScopedWorkshop()
  const { data: workshopsData } = useFetch<Workshop[]>(() => (scopedWorkshopId ? Promise.resolve([] as Workshop[]) : getWorkshops().catch(() => [] as Workshop[])), [scopedWorkshopId])
  const workshopList = Array.isArray(workshopsData) ? workshopsData : []
  // Ô lọc xưởng nhớ trong localStorage; '' = tất cả xưởng. Danh sách xưởng tải sau nên ô lọc chưa hiện ở lần render
  // đầu (SSR) - đọc storage ngay lúc khởi tạo không gây lệch hydrate.
  const [workshopFilter, setWorkshopFilterState] = useState(() => {
    try { return typeof window === 'undefined' ? '' : (window.localStorage.getItem(WORKSHOP_FILTER_KEY) ?? '') } catch { return '' }
  })
  const setWorkshopFilter = (v: string) => {
    setWorkshopFilterState(v)
    setPage(1)
    try { window.localStorage.setItem(WORKSHOP_FILTER_KEY, v) } catch { /* không lưu được thì thôi */ }
  }
  // Phần A – Đợt 2: KHSX điền số LSX cho dòng đã duyệt còn trống ('fill'); Admin sửa tự do ('edit'); vai khác chỉ xem.
  const lsxMode: 'edit' | 'fill' | null = user?.role === 'ADMIN' ? 'edit' : user?.isProductPlanner ? 'fill' : null
  const lsxPrefixes = useLsxPrefixes()
  const [changeWorkshopPi, setChangeWorkshopPi] = useState<string | null>(null)
  const reloadPis = () => { void refetchPis() }
  // Điện thoại (< 640px): thẻ thay bảng ở cả 2 lớp danh sách PI/SKU - cùng idiom Sales/Mua hàng.
  const isMobile = useIsMobile()
  const [floorPending, setFloorPending] = useState<Set<string>>(new Set())

  // 4 hành động đều hỏi lại xác nhận trước khi gọi API (FLOOR_ACTION_CONFIRM, 2026-09-01). 2026-10-20 (changelog BE
  // 10-08 mục 51): đổi window.confirm/alert sang hộp xác nhận chung của app (useConfirm) - lỗi BE hiện ngay trong hộp,
  // hộp không đóng. 'start'/'resume' cùng gọi 1 route floor-start (BE coi 2 việc là một, xem
  // ProductionOrdersService.startFloor) - tách 2 action riêng ở FE chỉ để hiện đúng nội dung xác nhận.
  const { ask, confirmModal } = useConfirm()
  const { refresh: refreshWorkQueue } = useWorkQueue()
  const handleFloorAction = async (orderId: string, label: string, action: FloorAction, skuCode?: string) => {
    const c = { ...FLOOR_ACTION_CONFIRM[action] }
    if (action === 'pause' && skuCode) c.title = `Tạm dừng SKU ${skuCode}?`
    // Lỗi C (07/12/2026): "Bắt đầu" (không phải "Tiếp tục") hỏi BE trước - bắt đầu sớm >= 4 ngày so với kế hoạch Phôi thì hiện hộp
    // nhắc "Vẫn bắt đầu" / "Huỷ". Gọi kiểm tra lỗi (mạng...) hoặc không cảnh báo -> hộp xác nhận cũ, KHÔNG chặn bắt đầu.
    let prompt: StartPrompt | null = null
    if (shouldCheckBeforeStart(action)) {
      const check = await api.getProductionOrderFloorStartCheck(orderId).catch(() => null)
      prompt = buildStartPrompt(check, label)
    }
    ask(
      prompt ?? { title: c.title, message: `${label}

${c.message}`, confirmLabel: c.confirmLabel, cancelLabel: 'Không', danger: c.danger },
      async () => {
        setFloorPending(s => new Set(s).add(orderId))
        try {
          if (action === 'start' || action === 'resume') await api.startProductionOrderFloor(orderId)
          else if (action === 'pause') await api.pauseProductionOrderFloor(orderId)
          else await api.finishProductionOrderFloor(orderId)
          refetchPis()
          // Số đỏ "Tổng hợp lệnh SX" trên menu giảm ngay, không chờ realtime / lượt poll.
          void refreshWorkQueue()
        } catch (err) {
          throw new Error(errMsg(err, c.error))
        } finally {
          setFloorPending(s => { const next = new Set(s); next.delete(orderId); return next })
        }
      },
    )
  }

  // Việc 3b (2026-09-21, changelog-2026-09-11-bom-revision-ghim-cu-canh-bao.md mục 8) - "Nạp lại
  // định mức" chỉ hiện khi FloorStageCell đã tự lọc bomOutOfDate=true + floorStage=PENDING, nhưng
  // BE vẫn tự kiểm lại toàn bộ 4 điều kiện (đơn gọi trực tiếp API/đổi trạng thái ngay lúc click) -
  // nút này không phải nguồn xác thực, chỉ tránh bấm vào chỗ chắc chắn thất bại. `reason` bắt
  // buộc (BE 400 nếu rỗng). 2026-10-20 (mục 51): hỏi lý do bằng ReasonModal thay cho window.prompt/alert.
  const [resyncTarget, setResyncTarget] = useState<{ orderId: string; label: string } | null>(null)
  const [resyncReason, setResyncReason] = useState('')
  const [resyncError, setResyncError] = useState<string | null>(null)
  const handleResyncBom = async () => {
    if (!resyncTarget || !resyncReason.trim()) return
    const { orderId } = resyncTarget
    setFloorPending(s => new Set(s).add(orderId))
    setResyncError(null)
    try {
      await api.resyncProductionOrderBom(orderId, resyncReason.trim())
      setResyncTarget(null)
      refetchPis()
    } catch (err) {
      setResyncError(errMsg(err, 'Lỗi nạp lại định mức'))
    } finally {
      setFloorPending(s => { const next = new Set(s); next.delete(orderId); return next })
    }
  }

  // Bảng SKU (lớp 2) - giữ nguyên các cột cũ của bảng thống kê theo SKU, nút Bắt đầu/Kết thúc (QLSX) nằm ở đây.
  const renderFloorCell = (o: MfgOrder) => {
    const skuName = distinctSkuName(o.sku, o.productName)
    const label = `${skuName ? `${skuName} (${o.sku})` : o.sku} · PO ${o.code}`
    return (
      <>
      {canManageFloor && !o.canManage && (
        <div style={{ fontSize: 11, color: 'var(--text3)', marginBottom: 4 }}>Sơn tại xưởng bạn · chỉ xem</div>
      )}
      <FloorStageCell
        orderId={o.orderId}
        floorStage={o.floorStage}
        bomOutOfDate={o.bomOutOfDate}
        canManage={canManageFloor && o.canManage}
        pending={!!o.orderId && floorPending.has(o.orderId)}
        onStart={() => o.orderId && handleFloorAction(o.orderId, label, 'start')}
        onResume={() => o.orderId && handleFloorAction(o.orderId, label, 'resume')}
        onPause={() => o.orderId && handleFloorAction(o.orderId, label, 'pause', o.sku)}
        onFinish={() => o.orderId && handleFloorAction(o.orderId, label, 'finish')}
        onResync={() => { if (o.orderId) { setResyncTarget({ orderId: o.orderId, label }); setResyncReason(''); setResyncError(null) } }}
      />
      </>
    )
  }

  // Phần A – Đợt 2: số LSX của dòng SKU (+ ô nhập cho KHSX/Admin) và chip xưởng. Nằm trong dòng bấm được -> chặn nổi bọt.
  const renderLsxCell = (o: MfgOrder, piId: string | undefined) => (
    <div onClick={e => e.stopPropagation()} onKeyDown={e => e.stopPropagation()} style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 4, minWidth: 0 }}>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
        {o.lsxCode && lsxMode === null && <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text2)', whiteSpace: 'nowrap' }}>LSX {o.lsxCode}</span>}
        {o.workshop && o.workshop.name !== selectedPi?.workshop?.name && <span style={{ fontSize: 12, color: 'var(--text2)', background: 'var(--surface2)', padding: '1px 8px', borderRadius: 10 }}>{o.workshop.name}</span>}
      </div>
      {lsxMode && piId && (
        <LsxCodeInput piId={piId} itemId={o.id} value={o.lsxCode} mode={lsxMode} prefixes={lsxPrefixes} onSaved={reloadPis} />
      )}
    </div>
  )

  // cancelled (03/12, nghiệp vụ 1b): SKU đã huỷ của lệnh - hiện sau các SKU còn chạy, xám, không bấm vào được.
  const renderSkuTable = (rows: { order: MfgOrder; details: StageDetails }[], piId?: string, cancelled: { order: MfgOrder }[] = []) => isMobile ? (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {rows.map(({ order: o, details }) => (
        <MobileRowCard
          key={o.id}
          focusKeys={[focusKey('PRODUCTION_INVOICE_ITEM', o.id)]}
          onClick={() => setSelectedId(o.id)}
          title={o.productName || o.sku}
          subtitle={(o.productName || '').startsWith(o.sku) ? undefined : o.sku}
          stage={currentStageLabel(o, details)}
          variance={o.hasVariance}
          meta={[
            ...(piId ? [{ label: 'Số LSX / xưởng', value: renderLsxCell(o, piId) }] : []),
            ...(selectedPi && selectedPi.poCodes === o.code ? [] : [{ label: 'Mã PO', value: <span style={{ fontWeight: 600 }}>{o.code}</span> }]),
            ...(o.wireMaterial || o.cushionMaterial
              ? [{ label: 'Dây / Vải nệm', value: <span style={{ display: 'inline-flex', gap: 6, flexWrap: 'wrap' }}><MaterialChoiceTags wire={o.wireMaterial} cushion={o.cushionMaterial} /></span> }]
              : []),
            ...(selectedPi && selectedPi.customers === o.customer ? [] : [{ label: 'Khách hàng', value: o.customer }]),
            { label: 'Hạn giao', value: <DeadlineText deadline={o.deadline} overdue={isOrderOverdue(o)} overdueLabel="Quá hạn" /> },
          ]}
          footer={renderFloorCell(o)}
        />
      ))}
      {cancelled.map(({ order: o }) => (
        <div key={o.id} {...focusAttr('PRODUCTION_INVOICE_ITEM', o.id)} title={CANCELLED_TITLE} style={{ border: '1px solid var(--border)', borderRadius: 12, padding: 12, background: 'var(--surface2)', opacity: 0.7 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
            <div style={{ fontWeight: 600, minWidth: 0, wordBreak: 'break-word' }}>{o.productName || o.sku}</div>
            <CancelledBadge at={o.cancelledAt} />
          </div>
          <div style={{ fontSize: 12, color: 'var(--text3)', marginTop: 4, wordBreak: 'break-word' }}>
            {[o.sku, o.lsxCode ? `LSX ${o.lsxCode}` : null, `PO ${o.code}`].filter(Boolean).join(' · ')}
          </div>
        </div>
      ))}
    </div>
  ) : (
    <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, overflowX: 'auto' }}>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
        <thead>
          {/* 2026-10-20 (mục 51): gộp "Mã PO" + "Khách hàng" vào dưới tên SKU - ở ~1024px mã PO từng bẻ thành 3 dòng
              và ô "Xưởng" (trạng thái + nút Tạm dừng/Kết thúc) bị chật. */}
          <tr>
            <th style={th}>SKU / Sản phẩm · PO</th>
            <th style={{ ...th, width: 190 }}>Công đoạn hiện tại</th>
            <th style={{ ...th, width: 110 }}>Hạn giao</th>
            <th style={{ ...th, width: 214 }}>Xưởng</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ order: o, details }) => {
            const isOverdue = isOrderOverdue(o)
            const stageInfo = currentStageLabel(o, details)
            return (
              <tr
                key={o.id}
                {...focusAttr('PRODUCTION_INVOICE_ITEM', o.id)}
                onClick={() => setSelectedId(o.id)}
                role="button"
                tabIndex={0}
                onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSelectedId(o.id) } }}
                style={{ cursor: 'pointer' }}
                onMouseEnter={e => { e.currentTarget.style.background = 'var(--surface2)' }}
                onMouseLeave={e => { e.currentTarget.style.background = '' }}
              >
                <td style={{ ...td, maxWidth: 0 }}>
                  <div style={{ fontWeight: 600 }}>{o.productName}</div>
                  {!(o.productName || '').startsWith(o.sku) && <div style={{ fontSize: 12, color: 'var(--text2)', marginTop: 2 }}>{o.sku}</div>}
                  {piId && renderLsxCell(o, piId)}
                  {(o.wireMaterial || o.cushionMaterial) && (
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 3 }}>
                      <MaterialChoiceTags wire={o.wireMaterial} cushion={o.cushionMaterial} />
                    </div>
                  )}
                  {!(selectedPi && selectedPi.poCodes === o.code && selectedPi.customers === o.customer) && (
                    <div title={`PO ${o.code} · ${o.customer}`} style={{ fontSize: 12, color: 'var(--text2)', marginTop: 2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      <span style={{ fontWeight: 600 }}>{o.code}</span> · {o.customer}
                    </div>
                  )}
                </td>
                <td style={td}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 12, fontWeight: 600, color: 'var(--text2)', marginBottom: 4 }}>
                    {stageInfo.icon} {stageInfo.label}
                    {/* Chữ "lệch bộ" thấy ngay, không chỉ rê chuột (test tay 09/11 điểm 34c) */}
                    {o.hasVariance && <span title={VARIANCE_TITLE} style={{ display: 'inline-flex', alignItems: 'center', gap: 3, cursor: 'help', fontSize: 11, color: 'var(--red)' }}><AlertTriangle size={12} color="var(--red)" aria-label="Lệch bộ" />lệch bộ</span>}
                  </div>
                  <ProgressBar value={stageInfo.pct} max={100} />
                </td>
                <td style={{ ...td, whiteSpace: 'nowrap', color: isOverdue ? 'var(--fg-dc2626)' : undefined, fontWeight: isOverdue ? 700 : undefined }}>
                  {o.deadline ? format(new Date(o.deadline), 'dd/MM/yyyy') : '—'}
                  {isOverdue && <div style={{ fontSize: 11, color: 'var(--fg-dc2626)' }}>Quá hạn</div>}
                </td>
                <td style={td}>{renderFloorCell(o)}</td>
              </tr>
            )
          })}
          {cancelled.map(({ order: o }) => (
            <tr key={o.id} {...focusAttr('PRODUCTION_INVOICE_ITEM', o.id)} title={CANCELLED_TITLE} style={{ background: 'var(--surface2)', color: 'var(--text3)' }}>
              <td style={{ ...td, maxWidth: 0, opacity: 0.75 }}>
                <div style={{ fontWeight: 600 }}>{o.productName}</div>
                <div style={{ fontSize: 11, marginTop: 2 }}>{o.sku}</div>
                {o.lsxCode && <div style={{ fontSize: 12, fontWeight: 600, whiteSpace: 'nowrap', marginTop: 2 }}>LSX {o.lsxCode}</div>}
                <div title={`PO ${o.code} · ${o.customer}`} style={{ fontSize: 12, marginTop: 2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  <span style={{ fontWeight: 600 }}>{o.code}</span> · {o.customer}
                </div>
              </td>
              <td style={td}><CancelledBadge at={o.cancelledAt} /></td>
              <td style={{ ...td, whiteSpace: 'nowrap', opacity: 0.75 }}>{o.deadline ? format(new Date(o.deadline), 'dd/MM/yyyy') : '—'}</td>
              <td style={{ ...td, fontSize: 12, opacity: 0.75 }}>Không tính vào tiến độ lệnh</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )


  const allPiRows = useMemo(() => buildPiRows(approvedRows, orderRows, batchData), [approvedRows, orderRows, batchData])
  // Ô lọc Xưởng chỉ có ở user không giới hạn; user có phạm vi đã được BE lọc sẵn. Xưởng đã lưu mà không còn trong danh sách thì bỏ qua.
  const activeWorkshopFilter = !scopedWorkshopId && workshopList.some(w => w.id === workshopFilter) ? workshopFilter : ''
  const piRows = useMemo(
    () => (activeWorkshopFilter ? allPiRows.filter(p => p.workshop?.id === activeWorkshopFilter) : allPiRows),
    [allPiRows, activeWorkshopFilter],
  )
  // Mở lệnh theo ?pi= tìm trong TẤT CẢ lệnh (allPiRows), không theo ô lọc xưởng: QLSX chung đang lọc xưởng khác
  // vẫn mở được lệnh từ tin. Lệnh chưa có trong danh sách (đang tải) thì chờ lần sau; xong thì bỏ tham số pi.
  useEffect(() => {
    if (!piParam) return
    if (allPiRows.some(p => p.piId === piParam)) {
      setSelectedId(null)
      setSelectedPiId(piParam)
      setPiParam(null)
    }
  }, [piParam, allPiRows, setPiParam])
  const rowAwaitingFinish = (r: { order: MfgOrder; details: StageDetails }) =>
    isOrderAwaitingFinish(r.order, r.details) && (!canManageFloor || r.order.canManage)

  const q = search.trim().toLowerCase()
  const filtered = sortForPlanFilter(
    piRows
      .filter(p => matchesPlanFilter(p, filter, p.rows.some(rowAwaitingFinish)))
      .filter(p => !q || matchesLenhSearch({ code: p.piCode, displayCode: p.displayCode, items: p.rows.map(r => ({ lsxCode: r.order.lsxCode })) }, q) || [...p.rows.flatMap(({ order }) => [order.code, order.sku, order.productName, order.customer])].some(v => v.toLowerCase().includes(q))),
    filter,
  )

  const counts = countPlanFilters(piRows, p => p.rows.some(rowAwaitingFinish))
  const countsUnknown = !!rowsError || isLoading || rowsLoading

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const pageSafe  = Math.min(page, pageCount)
  const pageItems = filtered.slice((pageSafe - 1) * PAGE_SIZE, pageSafe * PAGE_SIZE)

  // Nguồn tải lỗi -> báo rõ, vì phần đó đang hiện "chưa bắt đầu" do KHÔNG BIẾT chứ không phải do chưa làm.
  const failedBanner = batchData && batchData.failed.length > 0 ? (
    <div role="alert" style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 14px', marginBottom: 14, borderRadius: 8, background: 'var(--red-bg)', color: 'var(--red)', fontSize: 13, fontWeight: 600 }}>
      <AlertTriangle size={15} /> Không tải được một phần số liệu tiến độ ({batchData.failed.join(', ')}) — các công đoạn liên quan đang hiện tạm là “chưa bắt đầu”, không phải số thật. Hãy tải lại trang.
    </div>
  ) : null

  // Lớp 3 (chi tiết 1 SKU) -> quay về lớp 2 (danh sách SKU của PI đang xem), không văng ra tận lớp 1.
  const selectedRow = selectedId != null ? orderRows.find(({ order }) => order.id === selectedId) ?? null : null
  if (selectedRow) {
    return <>{failedBanner}<ThongKeDetailPage order={selectedRow.order} details={selectedRow.details} onBack={() => setSelectedId(null)} pointLabel={pointLabel} /></>
  }

  // Lớp 2: các SKU của 1 PI - mỗi dòng có tiến độ + nút Bắt đầu/Kết thúc (QLSX) riêng của SKU.
  const selectedPi = selectedPiId != null ? allPiRows.find(p => p.piId === selectedPiId) ?? null : null
  if (selectedPi) {
    const piDone = selectedPi.order.status === 'DONE'
    const piMeta = STATUS_META[selectedPi.order.status]
    const parallel = !!selectedPi.order.mfgStage && PARALLEL_STAGE_KEYS.has(selectedPi.order.mfgStage)
    const piStagePercents: Partial<Record<MfgStage, number>> | undefined = parallel
      ? {
          PURCHASING:  getStagePercent('PURCHASING',  selectedPi.details),
          FRAME:       getStagePercent('FRAME',       selectedPi.details),
          WEAVING:     getStagePercent('WEAVING',     selectedPi.details),
          CHUYEN_KIEM: getStagePercent('CHUYEN_KIEM', selectedPi.details),
          PACKAGING:   getStagePercent('PACKAGING',   selectedPi.details),
        }
      : undefined
    return (
      <div>
        {failedBanner}
        {confirmModal}
        <ReasonModal
          open={!!resyncTarget} title="Nạp lại định mức?" busy={!!resyncTarget && floorPending.has(resyncTarget.orderId)} error={resyncError}
          description={resyncTarget ? `Lệnh ${resyncTarget.label} sẽ dùng bản định mức mới nhất. Ghi lý do để Sếp/QLSX đọc lại sau này.` : undefined}
          reason={resyncReason} onReasonChange={setResyncReason} placeholder="Lý do nạp lại định mức"
          confirmLabel="Nạp lại định mức" cancelLabel="Đóng" confirmColor="var(--fg-7c3aed)" confirmDisabled={!resyncReason.trim()}
          onCancel={() => { setResyncTarget(null); setResyncError(null) }} onConfirm={() => void handleResyncBom()}
        />
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: isMobile ? 14 : 20, flexWrap: 'wrap' }}>
          <button
            onClick={() => setSelectedPiId(null)}
            style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '6px 12px', border: '1px solid var(--border)', borderRadius: 8, background: 'var(--surface)', cursor: 'pointer', fontSize: 13, fontWeight: 600, color: 'var(--text2)' }}
          >
            <ArrowLeft size={15} />
            Quay lại danh sách lệnh
          </button>
          <span style={{ color: 'var(--text3)', fontSize: 13 }}>/</span>
          <span style={{ fontSize: 13, color: 'var(--text3)' }}>Chi tiết lệnh</span>
        </div>

        <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, padding: isMobile ? 14 : '16px 24px', marginBottom: 16 }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <div style={{ fontWeight: 700, fontSize: isMobile ? 17 : 20, wordBreak: 'break-word', color: 'var(--text)' }}><LenhCodeText code={selectedPi.displayCode} /></div>
                <span style={{ display: 'inline-block', padding: '2px 10px', borderRadius: 20, fontSize: 12, fontWeight: 700, background: piMeta.bg, color: piMeta.color, whiteSpace: 'nowrap' }}>
                  {piMeta.label}
                </span>
              </div>
              <div style={{ fontSize: 13, color: 'var(--text3)', marginTop: 4, wordBreak: 'break-word' }}>{skuCountText(selectedPi)} · PO: {selectedPi.poCodes}</div>
              {/* Phần A – Đợt 2: xưởng cơ khí của cả lệnh + nút Đổi xưởng (KHSX / Admin từ 16/11/2026, chỉ khi chưa xuất sắt; QLSX không đổi) */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginTop: 6, fontSize: 13, color: 'var(--text3)' }}>
                <span>Xưởng: <span style={{ fontWeight: 600, color: 'var(--text)' }}>{selectedPi.workshop?.name ?? 'Chưa chọn'}</span></span>
                {canManageFloor && !selectedPi.canManage && <span style={{ fontSize: 12, color: 'var(--text3)' }}>Sơn tại xưởng bạn · chỉ xem</span>}
                {canChangeWorkshop(user) && selectedPi.canManage !== false && (selectedPi.hasMaterialIssue
                  ? <span style={{ fontSize: 12, color: 'var(--text3)' }}>{WORKSHOP_LOCKED_TEXT}</span>
                  : <button type="button" onClick={() => setChangeWorkshopPi(selectedPi.piId)} style={{ ...buttonStyle('secondary', 'sm') }}>Đổi xưởng</button>)}
              </div>
            </div>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 28px', marginTop: 14, paddingTop: 14, borderTop: '1px solid var(--border)', fontSize: 13, color: 'var(--text3)' }}>
            <span>Khách hàng: <span style={{ fontWeight: 600, color: 'var(--text)' }}>{selectedPi.customers}</span></span>
            <span>
              Hạn giao sớm nhất: <span style={{ fontWeight: 600, color: selectedPi.overdue ? 'var(--fg-dc2626)' : 'var(--text)' }}>
                {selectedPi.deadline ? format(new Date(selectedPi.deadline), 'dd/MM/yyyy') : '—'}{selectedPi.overdue ? ' · Có SKU quá hạn' : ''}
              </span>
            </span>
          </div>
        </div>

        <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, padding: isMobile ? 14 : '16px 24px', marginBottom: 20 }}>
          <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 4 }}>Tiến độ cả lệnh</div>
          <div style={{ fontSize: 12, color: 'var(--text3)', marginBottom: selectedPi.details.frame.phoiUnassignedDone > 0 ? 6 : 10 }}>Cộng dồn số lượng thật của {selectedPi.rows.length} SKU{selectedPi.cancelledRows.length > 0 ? ' còn chạy (không tính SKU đã huỷ)' : ''} — bấm 1 SKU bên dưới để xem tiến độ riêng từng SKU.</div>
          {selectedPi.details.frame.phoiUnassignedDone > 0 && (
            <div style={{ fontSize: 12, color: 'var(--amber)', marginBottom: 14 }}>
              Lưu ý: có {selectedPi.details.frame.phoiUnassignedDone.toLocaleString('vi-VN')} đoạn Phôi đã làm từ trước khi ghi theo SKU (chưa gán SKU). Số Phôi của cả lệnh có tính các đoạn này, còn từng SKU thì không — nên tổng các SKU có thể thấp hơn số cả lệnh cho tới khi Phôi gán SKU cho các đợt cũ.
            </div>
          )}
          {piDone
            ? <MfgStageTracker allDone />
            : <MfgStageTracker currentStage={selectedPi.order.mfgStage} stagePercents={piStagePercents} />}
        </div>

        <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 10 }}>Tiến độ từng SKU ({skuCountText(selectedPi)})</div>
        {renderSkuTable(selectedPi.rows, selectedPi.piId, selectedPi.cancelledRows)}
        {changeWorkshopPi === selectedPi.piId && (
          <ChangeWorkshopDialog
            pi={{ id: selectedPi.piId, code: selectedPi.piCode, displayCode: selectedPi.displayCode, items: selectedPi.rows.map(r => ({ workshop: r.order.workshop })) }}
            onClose={() => setChangeWorkshopPi(null)}
            onDone={() => { setChangeWorkshopPi(null); reloadPis() }}
          />
        )}
      </div>
    )
  }

  // Lớp 1: danh sách PI.
  return (
    <div>
      {failedBanner}
      <BossPageHeader
        title="Tổng hợp lệnh SX"
        subtitle={!countsUnknown && counts.OVERDUE > 0 ? (
          <button type="button" aria-label={`Lọc ${counts.OVERDUE} lệnh quá hạn`} onClick={() => { setFilter('OVERDUE'); setPage(1) }}
            style={{ color: 'var(--fg-dc2626)', fontWeight: 700, fontSize: 'inherit', fontFamily: 'inherit', padding: 0, border: 'none', background: 'none', cursor: 'pointer' }}>
            ⚠ Quá hạn {counts.OVERDUE}
          </button>
        ) : undefined}
        actions={<>
          {scopedWorkshopName && <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text2)', background: 'var(--surface2)', padding: '2px 10px', borderRadius: 10 }}>{scopedWorkshopName}</span>}
        </>}
      />
      {viewSwitch}

      {/* Filter + Search */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 14, flexWrap: 'wrap' }}>
        <div style={{ minWidth: 0, flex: isMobile ? '1 1 100%' : undefined }}>
          <FilterPills<PlanListFilter>
            options={planFilterOptions(counts, filter)}
            active={filter}
            onChange={key => { setFilter(key); setPage(1) }}
            countFor={countsUnknown ? undefined : key => counts[key]}
          />
        </div>
        {!scopedWorkshopId && workshopList.length > 0 && (
          <select aria-label="Lọc theo xưởng" value={activeWorkshopFilter} onChange={e => setWorkshopFilter(e.target.value)}
            style={{ minHeight: 36, padding: '0 10px', fontSize: 13, width: isMobile ? 120 : 200, flexShrink: 0, border: '1px solid var(--border)', borderRadius: 8, background: 'var(--surface)', color: 'var(--text)' }}>
            <option value="">Tất cả xưởng</option>
            {workshopList.map(w => <option key={w.id} value={w.id}>{w.name}</option>)}
          </select>
        )}
        <div style={{ position: 'relative', flex: isMobile ? '1 1 0' : '1 1 280px', minWidth: 0, maxWidth: isMobile ? undefined : 420 }}>
          <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text3)', pointerEvents: 'none' }} />
          <input
            type="text"
            value={search}
            onChange={e => { setSearch(e.target.value); setPage(1) }}
            placeholder="Tìm mã lệnh, LSX, mã PO, SKU, sản phẩm, khách hàng..."
            style={{ width: '100%', minHeight: 36, paddingLeft: 32, paddingRight: 10, paddingTop: 6, paddingBottom: 6, fontSize: 13, border: '1px solid var(--border)', borderRadius: 8, background: 'var(--surface)', color: 'var(--text)', boxSizing: 'border-box', outline: 'none' }}
          />
        </div>
      </div>

      {/* Table (thẻ trên điện thoại) */}
      {isMobile ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {rowsError ? (
            <LoadErrorState error={rowsError} onRetry={retryRows} />
          ) : (isLoading || rowsLoading) ? (
            <div className="card" style={{ padding: 30, textAlign: 'center', color: 'var(--text3)' }}>Đang tải...</div>
          ) : filtered.length === 0 ? (
            <div className="card" style={{ padding: 30, textAlign: 'center', color: 'var(--text3)' }}>Không có lệnh nào</div>
          ) : pageItems.map(p => (
            <MobileRowCard
              key={p.piId}
              focusKeys={[focusKey('PRODUCTION_INVOICE', p.piId), focusKey('PI_CODE', p.piCode)]}
              onClick={() => setSelectedPiId(p.piId)}
              title={<span style={{ fontWeight: 600 }}><LenhCodeText code={p.displayCode} /></span>}
              aside={<PiFloorSummary counts={p.floorCounts} />}
              subtitle={skuCountText(p) + ' · ' + p.customers}
              stage={currentStageLabel(p.order, p.details)}
              variance={p.rows.some(r => r.order.hasVariance)}
              metaInline
              meta={[
                { label: 'Mã PO', value: <span style={{ fontWeight: 600 }}>{p.poCodes}</span> },
                { label: 'Hạn giao sớm nhất', value: <DeadlineText deadline={p.deadline} overdue={p.overdue && p.order.status !== 'DONE'} overdueLabel="Có SKU quá hạn" /> },
              ]}
            />
          ))}
        </div>
      ) : (
      <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
          <thead>
            {/* 2026-10-20 (changelog BE 10-08 mục 51): ở màn ~1024px bảng 7 cột tràn (cột "Xưởng" bị cắt, mã PI xuống 3
                dòng) → gộp "Số SKU" vào ô Mã PI và "Mã PO" vào ô Khách hàng; mã không bẻ dòng giữa chừng. */}
            <tr>
              <th style={{ ...th, minWidth: 150 }}>Mã lệnh</th>
              <th style={th}>Khách hàng · Mã PO</th>
              <th style={{ ...th, minWidth: 200 }}>Công đoạn hiện tại</th>
              <th style={{ ...th, minWidth: 110 }} title="Hạn giao sớm nhất trong các SKU của lệnh">Hạn giao</th>
              <th style={{ ...th, minWidth: 150 }}>Xưởng</th>
            </tr>
          </thead>
          <tbody>
            {rowsError ? (
              <tr><td colSpan={5} style={{ padding: 24 }}><LoadErrorState error={rowsError} onRetry={retryRows} /></td></tr>
            ) : (isLoading || rowsLoading) ? (
              <tr><td colSpan={5} style={{ padding: 40, textAlign: 'center', color: 'var(--text3)' }}>Đang tải...</td></tr>
            ) : pageItems.map(p => {
              const isDone    = p.order.status === 'DONE'
              const stageInfo = currentStageLabel(p.order, p.details)
              return (
                <tr
                  key={p.piId}
                  {...focusAttrAny([focusKey('PRODUCTION_INVOICE', p.piId), focusKey('PI_CODE', p.piCode)])}
                  onClick={() => setSelectedPiId(p.piId)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSelectedPiId(p.piId) } }}
                  style={{ cursor: 'pointer' }}
                  onMouseEnter={e => { e.currentTarget.style.background = 'var(--surface2)' }}
                  onMouseLeave={e => { e.currentTarget.style.background = '' }}
                >
                  <td style={cellPi}>
                    <div style={{ fontWeight: 600, whiteSpace: 'nowrap' }} title={p.displayCode}><LenhCodeText code={p.displayCode} /></div>
                    <div style={{ fontSize: 12, color: 'var(--text2)' }}>{skuCountText(p)}</div>
                  </td>
                  <td style={cellPi}>
                    <div style={{ color: 'var(--text)', fontWeight: 600 }}>{p.customers}</div>
                    <div title={p.poCodes.split(', ').filter(Boolean).join(', ')}
                      style={{ fontWeight: 600, fontSize: 12, color: 'var(--text2)', wordBreak: 'break-word' }}>
                      {p.poCodes.split(', ').filter(Boolean).join(', ')}
                    </div>
                  </td>
                  <td style={cellPi}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 12, fontWeight: 600, color: 'var(--text2)', marginBottom: 4 }}>
                      {stageInfo.icon} {stageInfo.label}
                      {p.rows.some(r => r.order.hasVariance) && <span title={VARIANCE_TITLE} style={{ display: 'inline-flex', alignItems: 'center', gap: 3, cursor: 'help', fontSize: 11, color: 'var(--red)' }}><AlertTriangle size={12} color="var(--red)" aria-label="Lệch bộ" />lệch bộ</span>}
                    </div>
                    <ProgressBar value={stageInfo.pct} max={100} />
                  </td>
                  <td style={{ ...cellPi, whiteSpace: 'nowrap', color: p.overdue ? 'var(--fg-dc2626)' : undefined, fontWeight: p.overdue ? 700 : undefined }}>
                    {p.deadline ? format(new Date(p.deadline), 'dd/MM/yyyy') : '—'}
                    {p.overdue && !isDone && <div style={{ fontSize: 11, color: 'var(--fg-dc2626)' }}>Có SKU quá hạn</div>}
                  </td>
                  <td style={cellPi}>
                    {!scopedWorkshopId && <div style={{ fontSize: 11, color: 'var(--text3)', marginBottom: 2 }}>{p.workshop?.name ?? 'Chưa chọn xưởng'}</div>}
                    <PiFloorSummary counts={p.floorCounts} />
                  </td>
                </tr>
              )
            })}
            {!rowsError && !isLoading && !rowsLoading && filtered.length === 0 && (
              <tr>
                <td colSpan={5} style={{ padding: 40, textAlign: 'center', color: 'var(--text3)' }}>
                  Không có lệnh nào
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      )}

      {!countsUnknown && filtered.length > 0 && (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 12, fontSize: 12, color: 'var(--text3)' }}>
          <span>Hiển thị {pageItems.length}/{filtered.length} lệnh</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <button
              onClick={() => setPage(p => Math.max(1, p - 1))}
              disabled={pageSafe <= 1}
              style={{ ...btnSecondary, width: 36, height: 36, padding: 0, alignItems: 'center', justifyContent: 'center', display: 'flex', opacity: pageSafe <= 1 ? 0.5 : 1, cursor: pageSafe <= 1 ? 'default' : 'pointer' }}
            >
              <ChevronLeft size={14} />
            </button>
            <span>Trang {pageSafe}/{pageCount}</span>
            <button
              onClick={() => setPage(p => Math.min(pageCount, p + 1))}
              disabled={pageSafe >= pageCount}
              style={{ ...btnSecondary, width: 36, height: 36, padding: 0, alignItems: 'center', justifyContent: 'center', display: 'flex', opacity: pageSafe >= pageCount ? 0.5 : 1, cursor: pageSafe >= pageCount ? 'default' : 'pointer' }}
            >
              <ChevronRight size={14} />
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
