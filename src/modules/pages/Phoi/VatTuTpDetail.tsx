'use client'

/**
 * Chi tiết 1 mảnh Vật tư thành phẩm (PieceMaterialYield, vd Pat/chân nhôm) trong 1 lệnh sản xuất -
 * gộp vào màn "Lệnh sản xuất — Công đoạn Phôi" (2026-09-04), trước đây là tab sidebar riêng
 * "Vật tư thành phẩm" (LenhSanXuatVatTuThanhPham.tsx, đã xoá - dùng TwoTierScreen/ProductionBatch,
 * không phân biệt công đoạn, tách biệt hoàn toàn khỏi tab Sắt).
 *
 * 2 chế độ tuỳ `item.processSteps` (PieceMaterialYield.processSteps, thêm 2026-09-04):
 * - RỖNG (mảnh chưa khai công đoạn phôi, đa số hiện nay): giữ NGUYÊN luồng cũ - chỉ 1 ô nhập số
 *   mảnh + nút "Ghi nhận" gọi thẳng reportProductionBatch() (tương thích ngược tuyệt đối, y hệt
 *   trải nghiệm cũ ở TwoTierScreen/VatTuDetailBoard).
 * - CÓ khai: dải tab theo từng bước (Cắt/Uốn/...) + panel "Cần/Đã.../Còn lại" (mirror
 *   StepBatchPanel bên Sắt ở LenhSanXuatPhoi.tsx, nhưng 1 dòng vì không có "cỡ đoạn" để bóc -
 *   PieceMaterialYield chỉ ứng đúng 1 material/piece). 2026-09-08: BỎ HẲN tab "Chốt & gửi KCS"
 *   (ProductionBatch) riêng cho nhóm này - công đoạn CUỐI xong + KCS duyệt là tự tính xong luôn
 *   (ProductionBatchesService.autoFinalizePieceOutputIfLastStepComplete() ở BE, trong CÙNG
 *   transaction duyệt bước cuối) - không còn re-nhập số lần 2 hay duyệt KCS lần 2 nữa. `passedQty`/
 *   `awaitingQcQty` của item vẫn đọc đúng từ ProductionBatch như trước, chỉ khác là BE tự sinh thay
 *   vì người dùng bấm "Chốt".
 *
 * Số trên màn (16/11/2026, sửa lỗi "hiện số chậm một nhịp sau Lưu đợt"): màn tự tải số của ĐÚNG lệnh
 * đang mở (`reloadNumbers`), đè lên số màn cha truyền xuống - xem chú thích trong VatTuTpDetail.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, Check, Clock, Plus, Send } from 'lucide-react'
import * as api from '../../../services/api'
import { useAuth } from '../../../context/AuthContext'
import { listEntryWorkerChoices } from '../../../services/floor-api'
import { getWorkshopIdOfOrder, getWorkshopIdOfPi, getWorkshops, type WorkshopWithStats } from '../../../services/workshops-api'
import { useFetch } from '../../../hooks/useFetch'
import { useRetrySafeKey } from '../../../hooks/useRetrySafeKey'
import type { ProcessStep } from '../../../types/sku'
import type {
  BePieceStepProgress, BePieceStepBundle, BePieceStepBundleQcReview,
  BeProductionBatch, BeProductionBatchQcReview, BeProductionBatchPlan,
} from '../../../services/production-batches-api'
import { PROCESS_STEP_LABELS } from '../../../constants/processSteps'
import LenhCode from '../../../components/LenhCode'
import { errMsg } from '../../../utils/errors'
import {
  ACCENT, GREEN, RED, AMBER, th, thR, td, tdR, card, smallBtn, inp, subFilterBtn,
} from './phoiStyles'
import { useIsMobile } from '../../../hooks/useMediaQuery'
import { useRealtimeRefetch } from '../../../realtime/hooks'
import {
  NO_WORKER_TEXT, filterWorkers, isWorkerRequiredError, resolveWorkshopId, workerIdToSend, workerLabel, workerPickError, workerPickMode,
  type PickWorker, type WorkerPickMode,
} from './workerPickModel'

// ── Ô "Công nhân đã làm" (Gói 2, 08/12/2026) - dùng chung 3 màn nhập tay Phôi (VatTuTpDetail, ChanNhomDetail, TonChungBlock) ──
// Xưởng bật "thống kê nhập thay" thì người nhập phải chọn công nhân đã làm (gửi `workerId`); xưởng tắt thì không hiện gì.

export interface WorkerPick {
  mode: WorkerPickMode
  workerId: string
  setWorkerId: (id: string) => void
  workers: PickWorker[] | null
  loadError: string | null
  /** Câu chặn trước khi gửi (null = gửi được). */
  check: () => string | null
  /** Mã công nhân đưa vào body (undefined khi xưởng tắt). */
  sendId: () => string | undefined
  /** Gọi khi BE trả lỗi: câu "Chọn công nhân đã làm" thì mở ô chọn (màn chưa biết xưởng bật). */
  onApiError: (e: unknown) => void
}

/**
 * `workshopId`: xưởng Phôi đã biết (tồn chung: xưởng đang chọn; màn "Nhập sản lượng": xưởng đã chọn). Không truyền thì tự tìm
 * theo `orderId` (lệnh SKU) hoặc `piId` (lệnh); PI chưa có xưởng = xưởng mặc định.
 */
export function useWorkerPick(p: { workshopId?: string | null; orderId?: string; piId?: string; disabled?: boolean }): WorkerPick {
  const { user } = useAuth()
  const { data: workshops } = useFetch<WorkshopWithStats[]>(() => getWorkshops().catch(() => [] as WorkshopWithStats[]), [])
  const [looked, setLooked] = useState<string | null>(null)
  const [workerId, setWorkerId] = useState('')
  const [forced, setForced] = useState(false)
  const [workers, setWorkers] = useState<PickWorker[] | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const { workshopId: given, orderId, piId, disabled } = p

  useEffect(() => {
    if (given !== undefined || disabled || (!orderId && !piId)) return
    let alive = true
    const job = orderId ? getWorkshopIdOfOrder(orderId) : getWorkshopIdOfPi(piId ?? '')
    void job.then(id => { if (alive) setLooked(id) })
    return () => { alive = false }
  }, [given, orderId, piId, disabled])

  const workshopId = resolveWorkshopId(given === undefined ? looked : given, workshops)
  const mode: WorkerPickMode = disabled ? 'off' : workerPickMode({ workshops, workshopId, user, stage: 'PHOI', forced })

  useEffect(() => {
    if (mode !== 'pick' || !workshopId) return
    let alive = true
    listEntryWorkerChoices(workshopId, 'PHOI')
      .then(list => { if (alive) { setWorkers(list); setLoadError(null) } })
      .catch(e => { if (alive) setLoadError(errMsg(e, 'Không tải được danh sách công nhân')) })
    return () => { alive = false }
  }, [mode, workshopId])

  return {
    mode, workerId, setWorkerId, workers, loadError,
    check: () => workerPickError(mode, workerId),
    sendId: () => workerIdToSend(mode, workerId),
    onApiError: (e: unknown) => { if (isWorkerRequiredError(errMsg(e, ''))) setForced(true) },
  }
}

export function WorkerPicker({ pick }: { pick: WorkerPick }) {
  const [query, setQuery] = useState('')
  const shown = useMemo(() => filterWorkers(pick.workers ?? [], query, pick.workerId), [pick.workers, query, pick.workerId])
  if (pick.mode === 'off') return null
  if (pick.mode === 'blocked') {
    return <div role="alert" style={{ marginBottom: 10, fontSize: 13, color: RED, fontWeight: 600 }}>{workerPickError('blocked', '')}</div>
  }
  const empty = pick.workers !== null && pick.workers.length === 0
  return (
    <div style={{ ...card, padding: '10px 12px', marginBottom: 12, overflowX: 'visible' }}>
      <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text3)', marginBottom: 6 }}>Công nhân đã làm (bắt buộc)</div>
      {pick.loadError && <div role="alert" style={{ fontSize: 12, color: RED }}>{pick.loadError}</div>}
      {empty && <div style={{ fontSize: 12, color: AMBER }}>{NO_WORKER_TEXT}</div>}
      {!pick.loadError && !empty && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          <input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Tìm tên công nhân…" aria-label="Tìm công nhân"
            style={{ ...inp, width: 'auto', flex: '1 1 140px', minWidth: 0, textAlign: 'left' }} />
          <select value={pick.workerId} onChange={e => pick.setWorkerId(e.target.value)} aria-label="Chọn công nhân đã làm"
            style={{ ...inp, width: 'auto', flex: '2 1 180px', minWidth: 0, textAlign: 'left' }}>
            <option value="">{pick.workers === null ? 'Đang tải…' : 'Chọn công nhân…'}</option>
            {shown.map(w => <option key={w.id} value={w.id}>{workerLabel(w)}</option>)}
          </select>
        </div>
      )}
    </div>
  )
}

export interface VatTuTpItem {
  orderId: string
  /** salesOrderCode (hiển thị) - cần để phân biệt khi 2 SKU khác nhau trong cùng PI dùng chung 1
   *  tên mảnh (vd cùng "Pat"), vì vật tư thành phẩm gắn theo TỪNG SKU, khác Sắt gộp cả PI. */
  /** Mã PI (khoá nội bộ) - hiện ra bằng <LenhCode> để thành mã lệnh. */
  poNumber: string
  productName: string
  pieceId: string
  pieceCode: string
  pieceName: string
  plannedQty: number
  awaitingQcQty: number
  passedQty: number
  rawMaterialOnHand: number | null
  /** Đã chuẩn hoá thứ tự nghiệp vụ ở BE - rỗng = mảnh chưa khai công đoạn, giữ nguyên luồng cũ. */
  processSteps: ProcessStep[]
  stepProgress: BePieceStepProgress[]
  qtyPerPiece: number | null
  /** Đã "Lưu đợt" nhưng chưa gửi KCS (lô OPEN, mảnh không khai công đoạn). Chỉ có khi màn này tự tải số
   *  (pickPieceNumbers) - màn cha không truyền, khi đó ChotPanel đọc từ danh sách lô. */
  openQty?: number
}

/** Số của 1 mảnh mà màn này tự tải cho riêng lệnh đang mở - đè lên số màn cha truyền xuống. */
export type PieceNumbers = Pick<VatTuTpItem, 'plannedQty' | 'awaitingQcQty' | 'passedQty' | 'openQty' | 'rawMaterialOnHand' | 'stepProgress'>

/** Số của đúng mảnh `pieceId` trong kết quả production-batch-plan của 1 lệnh. null = lệnh / mảnh không còn
 *  trong kế hoạch: màn dùng lại số màn cha. */
export function pickPieceNumbers(plan: BeProductionBatchPlan | undefined, pieceId: string): PieceNumbers | null {
  const p = plan?.items.find(i => i.pieceId === pieceId)
  if (!p) return null
  return {
    plannedQty: p.plannedQty, awaitingQcQty: p.awaitingQcQty, passedQty: p.passedQty, openQty: p.openQty,
    rawMaterialOnHand: p.rawMaterialOnHand, stepProgress: p.stepProgress,
  }
}

/** Chỉ nhận kết quả của lượt tải bắt đầu sau cùng: lượt bắt đầu trước (vd trước khi "Lưu đợt" xong) mà về
 *  muộn thì bỏ, không đè số mới hơn. */
export function createLatestGate() {
  let started = 0
  let accepted = 0
  return {
    /** Gọi lúc bắt đầu tải, trả số thứ tự của lượt. */
    begin: () => ++started,
    /** Gọi khi lượt `ticket` tải xong: true = được ghi số; false = lượt bắt đầu sau đã ghi rồi. */
    accept: (ticket: number) => {
      if (ticket < accepted) return false
      accepted = ticket
      return true
    },
  }
}

/** Số ở bảng + dòng tóm tắt của 1 công đoạn (StepPanel). */
export function stepNumbers(progress: BePieceStepProgress | null, plannedQty: number) {
  const required = progress?.requiredQty ?? plannedQty
  const done = progress?.doneQty ?? 0
  const submitted = progress?.submittedQty ?? 0
  const passed = progress?.passedQty ?? 0
  const failed = progress?.failedQty ?? 0
  return {
    required, done, passed, failed,
    remaining: Math.max(required - done + failed, 0),
    // Chưa gửi KCS = đã báo (doneQty) nhưng chưa gom vào bundle nào (submittedQty).
    readyToSend: Math.max(done - submitted, 0),
    awaitingQc: Math.max(submitted - passed, 0),
  }
}

/** Số của mảnh không khai công đoạn (ChotPanel). Có `item.openQty` (màn đã tự tải) thì mọi số lấy từ CÙNG 1
 *  lần tải; `batchOpenQty` (lô OPEN trong danh sách lô) chỉ dùng khi chưa có. Trước đây trộn 2 nguồn về lệch
 *  nhau: Gửi KCS xong, danh sách lô về trước thì "Đã báo" tụt rồi mới tăng lại. */
export function chotNumbers(
  item: Pick<VatTuTpItem, 'plannedQty' | 'openQty' | 'awaitingQcQty' | 'passedQty'>,
  batchOpenQty: number, failed: number,
) {
  const openQty = item.openQty ?? batchOpenQty
  const required = item.plannedQty
  const done = openQty + item.awaitingQcQty + item.passedQty
  return { required, openQty, done, remaining: Math.max(required - done + failed, 0) }
}

const SAVED_NOT_RELOADED = 'Đã lưu. Chưa tải được số mới - đừng lưu lại, quay ra rồi mở lại mảnh này để xem.'
const SENT_NOT_RELOADED = 'Đã gửi KCS. Chưa tải được số mới - quay ra rồi mở lại mảnh này để xem.'

export default function VatTuTpDetail({ item: parentItem, readOnly, onBack, onRefetch, entryMode = false, workshopId }: {
  item: VatTuTpItem; readOnly: boolean; onBack: () => void; onRefetch: () => void
  /** Màn "Nhập sản lượng" (thống kê / Admin nhập thay): gọi họ /floor/entry/manual/* thay route cũ. */
  entryMode?: boolean
  /** Xưởng Phôi của lệnh nếu màn cha đã biết; không truyền thì tự tìm theo lệnh. */
  workshopId?: string | null
}) {
  const [subFilter, setSubFilter] = useState<string>(parentItem.processSteps.length > 0 ? parentItem.processSteps[0] : 'chot')
  const pick = useWorkerPick({ workshopId, orderId: parentItem.orderId, disabled: readOnly })
  const opts = useMemo(() => ({ entry: entryMode }), [entryMode])

  // Màn tự tải số của đúng lệnh này (16/11/2026). Trước đây số chỉ đến từ màn cha, mà màn cha tải lại CẢ danh
  // sách (kế hoạch mọi lệnh đang chạy + nhu cầu chân nhôm từng PI, hơn chục lượt gọi API cùng lúc) và không ai
  // chờ: sau "Lưu đợt" ô nhập đã xoá, nút đã mở lại nhưng số còn cũ tới khi lượt tải đó về → trông như chưa
  // lưu; bấm lại trong lúc đó thì số của lần trước mới hiện (lệch 1 nhịp) và thành báo trùng. Giờ tải lúc mở
  // màn, sau mỗi Lưu đợt / Gửi KCS (nút chờ tới khi số mới về) và khi có realtime của lệnh này. Màn cha vẫn
  // tải lại sau, cho danh sách bên ngoài.
  const { orderId, pieceId } = parentItem
  const [fresh, setFresh] = useState<PieceNumbers | null>(null)
  const [gate] = useState(createLatestGate)
  /** true = đã có số mới (kể cả khi lượt khác mới hơn ghi trước); false = tải lỗi, số đang hiện có thể cũ.
   *  Không bao giờ ném lỗi - nơi gọi sau "Lưu đợt" không được báo nhầm "Không lưu được" khi đã lưu. */
  const reloadNumbers = useCallback((): Promise<boolean> => {
    const ticket = gate.begin()
    return api.getProductionBatchPlanBatch([orderId], 'PHOI')
      .then(plans => {
        if (gate.accept(ticket)) setFresh(pickPieceNumbers(plans?.[orderId], pieceId))
        return true
      })
      .catch(e => {
        console.error('Không tải lại được số Vật tư TP:', e)
        return false
      })
  }, [gate, orderId, pieceId])
  useEffect(() => { void reloadNumbers() }, [reloadNumbers])
  // KCS chấm / lô của lệnh này đổi ở nơi khác (BE gắn parentId = productionOrderId). Ghi đợt công đoạn không
  // phát realtime - màn tự tải sau khi ghi.
  useRealtimeRefetch(['production-batches', 'qc-reviews'], () => { void reloadNumbers() }, {
    filter: payload => payload.parentId === orderId,
  })
  const item: VatTuTpItem = fresh ? { ...parentItem, ...fresh } : parentItem

  const miengSuffix = item.qtyPerPiece != null && item.qtyPerPiece > 1 ? ` (= ${item.plannedQty * item.qtyPerPiece} miếng)` : ''

  const stepItems = item.processSteps.map(step => {
    const p = item.stepProgress.find(sp => sp.step === step)
      ?? { step, requiredQty: item.plannedQty, doneQty: 0, submittedQty: 0, passedQty: 0, failedQty: 0 }
    return { key: step as string, label: PROCESS_STEP_LABELS[step], done: p.doneQty >= p.requiredQty, progress: p }
  })
  const tabItems = stepItems

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16, flexWrap: 'wrap' }}>
        <button onClick={onBack} style={{ flexShrink: 0, whiteSpace: 'nowrap', display: 'inline-flex', alignItems: 'center', gap: 5, padding: '6px 12px', fontSize: 13, border: '1px solid var(--border)', borderRadius: 8, background: 'var(--surface2)', color: 'var(--text)', cursor: 'pointer' }}>
          <ChevronLeft size={15} /> Quay lại
        </button>
        <div>
          <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>{item.pieceName}</h2>
          <div style={{ fontSize: 12, color: 'var(--text3)' }}>
            <LenhCode piCode={item.poNumber} /> · Cần {item.plannedQty} mảnh{miengSuffix}
            {item.rawMaterialOnHand != null && (
              <span style={{ marginLeft: 8 }} title="Số nguyên liệu thô còn nằm trong kho, chưa xuất cho xưởng. Xuất rồi thì số này giảm, không phải hàng thiếu.">
                · nguyên liệu thô còn trong kho (chưa xuất): {item.rawMaterialOnHand.toLocaleString('vi-VN')}
              </span>
            )}
          </div>
        </div>
      </div>

      {item.processSteps.length > 0 && (
        <>
          {item.passedQty >= item.plannedQty && (
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 13, fontWeight: 700, color: GREEN, marginBottom: 10 }}>
              <Check size={14} /> Đã hoàn thành {item.passedQty}/{item.plannedQty} mảnh (công đoạn cuối đã qua KCS)
            </div>
          )}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 14 }}>
            {tabItems.map(it => (
              <button key={it.key} onClick={() => setSubFilter(it.key)} style={subFilterBtn(subFilter === it.key)}>
                {it.done && <Check size={12} style={{ marginRight: 4, verticalAlign: -1 }} />}
                {it.label}
              </button>
            ))}
          </div>
        </>
      )}

      {item.processSteps.length === 0 ? (
        <ChotPanel item={item} readOnly={readOnly} reloadNumbers={reloadNumbers} onRefetch={onRefetch} pick={pick} opts={opts} />
      ) : (
        // key theo công đoạn: không có key thì React dùng lại 1 StepPanel cho mọi công đoạn -> số đang
        // gõ ở ô "Nhập đợt này" (vd Dập) còn nguyên khi chuyển sang công đoạn khác (Đục lỗ) và có thể
        // bị Lưu đợt nhầm công đoạn.
        <StepPanel
          key={subFilter}
          item={item} step={subFilter as ProcessStep}
          progress={stepItems.find(s => s.key === subFilter)?.progress ?? null}
          readOnly={readOnly} reloadNumbers={reloadNumbers} onRefetch={onRefetch} pick={pick} opts={opts}
        />
      )}
    </div>
  )
}

// Điện thoại: 1 hàng gọn thay bảng 1 dòng 6 cột (tên mảnh đã là tiêu đề trang; bảng đẩy ô nhập ra ngoài
// mép phải) - cùng kiểu ProgressBuDuTable ở LenhSanXuatPhoi.tsx. Nút "Bù đủ" chỉ điền sẵn số, không gọi API.
function MobileQtyRow({ doneLabel, required, done, failed, remaining, readOnly, qty, setQty }: {
  doneLabel: string; required: number; done: number; failed: number; remaining: number
  readOnly: boolean; qty: string; setQty: (v: string) => void
}) {
  return (
    <div style={{ ...card, marginBottom: 12, display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px' }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 14 }}>
          Còn lại <b style={{ color: remaining > 0 ? ACCENT : GREEN }}>{remaining}</b>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '2px 10px', marginTop: 3, fontSize: 12, color: 'var(--text3)' }}>
          <span>Cần <b style={{ color: 'var(--text2)' }}>{required}</b></span>
          <span>{doneLabel} <b style={{ color: 'var(--text2)' }}>{done}</b></span>
          <span>Lỗi <b style={{ color: failed > 0 ? RED : 'var(--text3)' }}>{failed > 0 ? failed : '—'}</b></span>
          {!readOnly && failed > 0 && remaining > 0 && (
            <button onClick={() => setQty(String(Math.min(failed, remaining)))}
              style={{ ...smallBtn, padding: '2px 8px', fontSize: 11, background: ACCENT, cursor: 'pointer', whiteSpace: 'nowrap' }}>
              Bù đủ
            </button>
          )}
        </div>
      </div>
      {!readOnly && (
        <input type="number" min={0} placeholder="Nhập" aria-label="Nhập đợt này" value={qty} onChange={e => setQty(e.target.value)}
          style={{ ...inp, width: 84, flexShrink: 0 }} />
      )}
    </div>
  )
}

// ── Panel 1 bước (Cắt/Uốn/...) - mirror StepBatchPanel bên Sắt (LenhSanXuatPhoi.tsx) nhưng 1 dòng
// thay vì bảng theo cỡ đoạn (PieceMaterialYield không có SegmentSpec để bóc theo cỡ). Mỗi công
// đoạn tự gửi KCS riêng (nút "Gửi KCS", KHÔNG chờ công đoạn khác) - xem PieceStepBundle doc
// comment BE. "Bù đủ" (2026-09-07 lần 2, xem changelog "Bù đủ dồn về bảng tổng") KHÔNG còn là cơ
// chế report-done/recheck riêng (StepBuDuPanel cũ đã xoá) - "Lỗi" (failedQty) giờ CỘNG DỒN LỊCH SỬ,
// nút "Bù đủ" chỉ pre-fill ô "Nhập đợt này" (client-side, không gọi API) - Phôi làm thêm rồi Lưu
// đợt/Gửi KCS như bình thường. ──────────────────────────────────────────────────────────────────
function StepPanel({ item, step, progress, readOnly, reloadNumbers, onRefetch, pick, opts }: {
  item: VatTuTpItem; step: ProcessStep; progress: BePieceStepProgress | null
  readOnly: boolean; reloadNumbers: () => Promise<boolean>; onRefetch: () => void
  pick: WorkerPick; opts: { entry: boolean }
}) {
  const isMobile = useIsMobile()
  const { data: bundles, refetch: refetchBundles } = useFetch(
    () => api.getPieceStepBundlesForOrder(item.orderId), [item.orderId],
  )
  const { data: bundleReviews, refetch: refetchBundleReviews } = useFetch(() => api.getQcReviewsForPieceStepBundles(), [])
  // Tự tải lại NGẦM (2026-10-17, đổi từ banner thủ công) - `qty` đang gõ tách biệt khỏi
  // `bundles`/`bundleReviews`, nút "Lưu đợt" không bị ẩn/khoá do dữ liệu tải về. Lọc đúng order
  // đang xem - BE gắn kèm `parentId`=productionOrderId cho QC_REVIEW nhánh reviewPieceStep
  // (QcReviewsService), không tách được tới từng mảnh (BE chỉ có productionOrderId ở tầng này) nên
  // lọc rộng hơn 1 chút: mảnh KHÁC trong CÙNG order cũng tải lại - vô hại vì chỉ đọc lại dữ liệu.
  useRealtimeRefetch(['qc-reviews'], () => { void refetchBundles(); void refetchBundleReviews() }, {
    filter: payload => payload.parentId === item.orderId,
  })
  const [qty, setQty] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [sendBusy, setSendBusy] = useState(false)
  const [sendErr, setSendErr] = useState('')
  const [note, setNote] = useState('')
  // Khoá ngay lúc bấm (ref, không chờ vẽ lại): đang Lưu đợt / Gửi KCS thì lần bấm sau bỏ qua.
  const running = useRef(false)
  const locked = busy || sendBusy
  const stepLabel = PROCESS_STEP_LABELS[step]
  const { required, done, passed, failed, remaining, readyToSend, awaitingQc } = stepNumbers(progress, item.plannedQty)

  // Ghi xong thì CHỜ số mới của mảnh về rồi mới xoá ô nhập / mở lại nút (xem VatTuTpDetail). Lịch sử đợt
  // và màn cha tải lại sau, không giữ nút. Không ném lỗi.
  const afterWrite = async () => {
    const reloaded = await reloadNumbers()
    refetchBundles(); onRefetch()
    return reloaded
  }

  const submit = async () => {
    if (running.current) return
    const q = Math.floor(Number(qty) || 0)
    if (q <= 0) { setErr(`Nhập số mảnh đã ${stepLabel.toLowerCase()}`); return }
    const pickErr = pick.check()
    if (pickErr) { setErr(pickErr); return }
    running.current = true
    setBusy(true); setErr(''); setNote('')
    try {
      await api.recordPieceStepBatch(item.orderId, { stage: 'PHOI', pieceId: item.pieceId, step, qty: q }, { ...opts, workerId: pick.sendId() })
      const reloaded = await afterWrite()
      setQty('')
      if (!reloaded) setNote(SAVED_NOT_RELOADED)
    } catch (e) { pick.onApiError(e); setErr(errMsg(e, 'Không lưu được đợt - kiểm lại số liệu')) }
    finally { running.current = false; setBusy(false) }
  }

  const sendToKcs = async () => {
    if (running.current) return
    running.current = true
    setSendBusy(true); setSendErr(''); setNote('')
    try {
      await api.submitPieceStep(item.orderId, { pieceId: item.pieceId, step }, opts)
      if (!(await afterWrite())) setNote(SENT_NOT_RELOADED)
    } catch (e) { setSendErr(errMsg(e, 'Không gửi được')) }
    finally { running.current = false; setSendBusy(false) }
  }

  const pieceBundles = (bundles ?? []).filter(b => b.pieceId === item.pieceId && b.step === step)
  const bundlesSorted = [...pieceBundles].sort((a, b) => b.submittedAt.localeCompare(a.submittedAt))
  const orderIndexByBundleId = new Map(
    [...pieceBundles].sort((a, b) => a.submittedAt.localeCompare(b.submittedAt)).map((b, i) => [b.id, i + 1]),
  )
  const reviewByBundleId = new Map((bundleReviews ?? []).map(r => [r.pieceStepBundleId, r]))

  return (
    <div>
      {!readOnly && <WorkerPicker pick={pick} />}
      {isMobile ? (
        <MobileQtyRow doneLabel={'Đã ' + stepLabel.toLowerCase()} required={required} done={done} failed={failed} remaining={remaining} readOnly={readOnly} qty={qty} setQty={setQty} />
      ) : (
      <div style={{ ...card, marginBottom: 12 }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ background: 'var(--surface)' }}>
              <th style={th}>Mảnh</th>
              <th style={thR}>Cần</th>
              <th style={thR}>Đã {stepLabel.toLowerCase()}</th>
              <th style={thR}>Lỗi</th>
              <th style={thR}>Còn lại</th>
              {!readOnly && <th style={{ ...thR, width: 140 }}>Nhập đợt này</th>}
            </tr>
          </thead>
          <tbody>
            <tr style={{ borderTop: '1px solid var(--border)' }}>
              <td style={td}>{item.pieceName}</td>
              <td style={tdR}>{required}</td>
              <td style={tdR}>{done}</td>
              <td style={{ ...tdR, color: failed > 0 ? RED : 'var(--text3)' }}>{failed > 0 ? failed : '—'}</td>
              <td style={{ ...tdR, color: remaining > 0 ? ACCENT : GREEN, fontWeight: 700 }}>{remaining}</td>
              {!readOnly && (
                <td style={{ ...td, textAlign: 'right' }}>
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <input type="number" min={0} placeholder="0" value={qty} onChange={e => setQty(e.target.value)} style={inp} />
                    {failed > 0 && remaining > 0 && (
                      <button
                        onClick={() => setQty(String(Math.min(failed, remaining)))}
                        style={{ ...smallBtn, padding: '4px 8px', fontSize: 11, background: ACCENT, cursor: 'pointer' }}>
                        Bù đủ
                      </button>
                    )}
                  </div>
                </td>
              )}
            </tr>
          </tbody>
        </table>
      </div>
      )}
      {!readOnly && (
        <div style={{ display: 'flex', gap: 8, marginBottom: 4 }}>
          <button onClick={submit} disabled={locked || !!pick.check()}
            style={{ ...smallBtn, background: ACCENT, display: 'inline-flex', alignItems: 'center', gap: 5, cursor: locked || pick.check() ? 'not-allowed' : 'pointer', opacity: locked || pick.check() ? 0.6 : 1 }}>
            <Plus size={13} /> {busy ? '...' : 'Lưu đợt'}
          </button>
          {readyToSend > 0 && (
            <button onClick={sendToKcs} disabled={locked}
              style={{ ...smallBtn, background: GREEN, display: 'inline-flex', alignItems: 'center', gap: 5, cursor: locked ? 'not-allowed' : 'pointer', opacity: locked ? 0.7 : 1 }}>
              <Send size={13} /> {sendBusy ? '...' : 'Gửi KCS'}
            </button>
          )}
        </div>
      )}
      {!readOnly && pick.check() && <div role="status" style={{ marginTop: 8, fontSize: 12, color: AMBER, fontWeight: 600 }}>{pick.check()}</div>}
      {err && <div style={{ marginTop: 8, fontSize: 12, color: RED }}>{err}</div>}
      {sendErr && <div style={{ marginTop: 8, fontSize: 12, color: RED }}>{sendErr}</div>}
      {note && <div style={{ marginTop: 8, fontSize: 12, color: AMBER }}>{note}</div>}

      <div style={{ marginTop: 16, paddingTop: 14, borderTop: '1px dashed var(--border)' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, fontSize: 13 }}>
          <div><span style={{ color: 'var(--text3)' }}>Chưa gửi KCS</span> <b style={{ color: readyToSend > 0 ? ACCENT : 'var(--text3)' }}>{readyToSend}</b></div>
          <div><span style={{ color: 'var(--text3)' }}>Chờ KCS duyệt</span> <b style={{ color: AMBER }}>{awaitingQc}</b></div>
          <div><span style={{ color: 'var(--text3)' }}>Đã duyệt</span> <b style={{ color: GREEN }}>{passed}</b></div>
        </div>
      </div>

      <div style={{ marginTop: 14 }}>
        <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text3)', marginBottom: 8 }}>Các đợt đã gửi ({bundlesSorted.length})</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {bundlesSorted.map(b => (
            <PieceStepBundleHistoryCard
              key={b.id} bundle={b} orderIndex={orderIndexByBundleId.get(b.id) ?? 0}
              review={reviewByBundleId.get(b.id)}
            />
          ))}
          {bundlesSorted.length === 0 && (
            <div style={{ ...card, padding: 16, textAlign: 'center', color: 'var(--text3)', fontSize: 12 }}>Chưa gửi KCS đợt nào</div>
          )}
        </div>
      </div>
    </div>
  )
}

// ── 1 "đợt gửi KCS" theo công đoạn (PieceStepBundle) - THUẦN XEM, không có nút nào. Mirror
// StepBundleHistoryCard bên Sắt (LenhSanXuatPhoi.tsx) nhưng KHÔNG có bảng chi tiết cỡ đoạn để
// bung/thu gọn (PieceMaterialYield chỉ 1 số phẳng, không có cỡ đoạn để bóc) - hiện thẳng qty +
// trạng thái + Lỗi (nếu có) trên 1 dòng.
function PieceStepBundleHistoryCard({ bundle, orderIndex, review }: {
  bundle: BePieceStepBundle; orderIndex: number; review?: BePieceStepBundleQcReview
}) {
  const failed = review?.failedQty ?? 0
  return (
    <div style={{ ...card, borderColor: failed > 0 ? RED : undefined, padding: '10px 14px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 13, fontWeight: 700 }}>Đợt {orderIndex}</div>
          <div style={{ fontSize: 11, color: 'var(--text3)' }}>
            {bundle.qty} mảnh · {new Date(bundle.submittedAt).toLocaleString('vi-VN')}
          </div>
        </div>
        {bundle.status === 'AWAITING_QC' && (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12, fontWeight: 700, color: AMBER }}><Clock size={12} /> chờ KCS</span>
        )}
        {failed > 0 && (
          <span style={{ fontSize: 12, fontWeight: 700, color: RED }}>Lỗi {failed}</span>
        )}
      </div>
    </div>
  )
}

// ── Panel "Chốt & gửi KCS" - CHỈ còn dùng cho mảnh KHÔNG khai processSteps (rỗng) - mảnh CÓ khai
// đã bỏ hẳn panel này 2026-09-08 (tự chốt khi công đoạn cuối qua KCS, xem
// ProductionBatchesService.autoFinalizePieceOutputIfLastStepComplete()) nên item.processSteps ở
// đây LUÔN rỗng, không còn cảnh báo "chưa báo đủ công đoạn" nữa.
//
// 2026-09-08 (theo yêu cầu người dùng "giống Phôi luôn"): đổi từ 1 nút "Ghi nhận" (lưu + gửi KCS
// cùng lúc) sang 2 bước tách biệt như NewCutBundleForm/StepPanel bên Sắt - "Lưu đợt" tích luỹ vào 1
// ProductionBatch đang OPEN (recordProductionBatch(), CHƯA gửi KCS), "Gửi KCS" mới đóng batch
// (finishProductionBatch()). Bảng cũng đổi sang layout cột giống hệt StepPanel cho dễ nhìn/nhất
// quán UI (yêu cầu người dùng, có ảnh chụp màn StepPanel làm mẫu).
//
// "Bù đủ" (2026-09-08 lần 2, xem changelog "Bù đủ dồn về bảng tổng") - đồng bộ với mọi nơi khác:
// KHÔNG còn cơ chế report-done/recheck riêng (BuDuPanel cũ đã xoá) - "Lỗi" (Σ QcReview.failedQty
// của mọi ProductionBatch thuộc đúng mảnh này) giờ CỘNG DỒN LỊCH SỬ, nút "Bù đủ" chỉ pre-fill ô
// nhập số lượng (client-side, không gọi API) - Phôi làm thêm rồi "Lưu đợt"/"Gửi KCS" bình thường.
function ChotPanel({ item, readOnly, reloadNumbers, onRefetch, pick, opts }: {
  item: VatTuTpItem; readOnly: boolean; reloadNumbers: () => Promise<boolean>; onRefetch: () => void
  pick: WorkerPick; opts: { entry: boolean }
}) {
  const isMobile = useIsMobile()
  const { data: batches, refetch: refetchBatches } = useFetch(
    () => api.getProductionBatchesForOrder(item.orderId, 'PHOI'), [item.orderId],
  )
  const { data: reviews, refetch: refetchReviews } = useFetch(() => api.getQcReviewsForProductionBatches(), [])
  // Tự tải lại NGẦM (2026-10-17, đổi từ banner thủ công) - `qty` đang gõ tách biệt khỏi
  // `batches`/`reviews`, nút "Lưu đợt" không bị ẩn/khoá do dữ liệu tải về. Lọc đúng order đang xem -
  // BE gắn kèm `parentId`=productionOrderId cho cả PRODUCTION_BATCH (ProductionBatchesService) và
  // QC_REVIEW nhánh reviewProductionBatch (QcReviewsService), không tách được tới từng mảnh (BE chỉ
  // có productionOrderId ở tầng này) nên lọc rộng hơn 1 chút - vô hại vì chỉ đọc lại dữ liệu.
  useRealtimeRefetch(['production-batches', 'qc-reviews'], () => { void refetchBatches(); void refetchReviews() }, {
    filter: payload => payload.parentId === item.orderId,
  })
  const [qty, setQty] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [sendBusy, setSendBusy] = useState(false)
  const [sendErr, setSendErr] = useState('')
  const [note, setNote] = useState('')
  // Khoá ngay lúc bấm (ref, không chờ vẽ lại): đang Lưu đợt / Gửi KCS thì lần bấm sau bỏ qua.
  const running = useRef(false)
  const locked = busy || sendBusy

  const pieceBatches = (batches ?? []).filter(b => b.pieceId === item.pieceId)
  const openBatch = pieceBatches.find(b => b.status === 'OPEN')
  const pieceBatchIds = new Set(pieceBatches.map(b => b.id))
  const failed = (reviews ?? [])
    .filter(r => r.productionBatchId && pieceBatchIds.has(r.productionBatchId))
    .reduce((s, r) => s + r.failedQty, 0)

  const batchesSorted = [...pieceBatches].sort((a, b) => b.reportedAt.localeCompare(a.reportedAt))
  const orderIndexByBatchId = new Map(
    [...pieceBatches].sort((a, b) => a.reportedAt.localeCompare(b.reportedAt)).map((b, i) => [b.id, i + 1]),
  )
  const reviewByBatchId = new Map((reviews ?? []).map(r => [r.productionBatchId, r]))

  const { required, openQty, done, remaining } = chotNumbers(item, openBatch?.reportedQty ?? 0, failed)

  // Ghi xong thì CHỜ số mới của mảnh về rồi mới xoá ô nhập / mở lại nút (xem VatTuTpDetail). Danh sách lô
  // và màn cha tải lại sau, không giữ nút. Không ném lỗi.
  const afterWrite = async () => {
    const reloaded = await reloadNumbers()
    refetchBatches(); onRefetch()
    return reloaded
  }

  const retryKey = useRetrySafeKey()
  const submit = async () => {
    if (running.current) return
    const q = Math.floor(Number(qty) || 0)
    if (q <= 0) { setErr('Nhập số mảnh đã hoàn thiện'); return }
    const pickErr = pick.check()
    if (pickErr) { setErr(pickErr); return }
    running.current = true
    setBusy(true); setErr(''); setNote('')
    const payload = { stage: 'PHOI' as const, pieceId: item.pieceId, qty: q }
    const workerId = pick.sendId()
    try {
      // Mã gửi lại gắn cả công nhân: đổi người thì là lần nhập khác (BE trả 422 nếu cùng mã mà khác người).
      const res = await api.recordProductionBatch(item.orderId, payload, retryKey.take([item.orderId, payload, workerId ?? '']), { ...opts, workerId })
      retryKey.settle()
      const reloaded = await afterWrite()
      setQty('')
      if (!reloaded) setNote(SAVED_NOT_RELOADED)
      if (res?.overPlanWarning) alert(res.overPlanWarning)
    } catch (e) { retryKey.settle(e); pick.onApiError(e); setErr(errMsg(e, 'Không lưu được đợt - kiểm lại số liệu')) }
    finally { running.current = false; setBusy(false) }
  }

  const sendToKcs = async () => {
    if (!openBatch || running.current) return
    running.current = true
    setSendBusy(true); setSendErr(''); setNote('')
    try {
      await api.finishProductionBatch(openBatch.id, opts)
      if (!(await afterWrite())) setNote(SENT_NOT_RELOADED)
    } catch (e) { setSendErr(errMsg(e, 'Không gửi được')) }
    finally { running.current = false; setSendBusy(false) }
  }

  return (
    <div>
      {!readOnly && <WorkerPicker pick={pick} />}
      {isMobile ? (
        <MobileQtyRow doneLabel="Đã báo" required={required} done={done} failed={failed} remaining={remaining} readOnly={readOnly} qty={qty} setQty={setQty} />
      ) : (
      <div style={{ ...card, marginBottom: 12 }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ background: 'var(--surface)' }}>
              <th style={th}>Mảnh</th>
              <th style={thR}>Cần</th>
              <th style={thR}>Đã báo</th>
              <th style={thR}>Lỗi</th>
              <th style={thR}>Còn lại</th>
              {!readOnly && <th style={{ ...thR, width: 140 }}>Nhập đợt này</th>}
            </tr>
          </thead>
          <tbody>
            <tr style={{ borderTop: '1px solid var(--border)' }}>
              <td style={td}>{item.pieceName}</td>
              <td style={tdR}>{required}</td>
              <td style={tdR}>{done}</td>
              <td style={{ ...tdR, color: failed > 0 ? RED : 'var(--text3)' }}>{failed > 0 ? failed : '—'}</td>
              <td style={{ ...tdR, color: remaining > 0 ? ACCENT : GREEN, fontWeight: 700 }}>{remaining}</td>
              {!readOnly && (
                <td style={{ ...td, textAlign: 'right' }}>
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <input type="number" min={0} placeholder="0" value={qty} onChange={e => setQty(e.target.value)} style={inp} />
                    {failed > 0 && remaining > 0 && (
                      <button
                        onClick={() => setQty(String(Math.min(failed, remaining)))}
                        style={{ ...smallBtn, padding: '4px 8px', fontSize: 11, background: ACCENT, cursor: 'pointer' }}>
                        Bù đủ
                      </button>
                    )}
                  </div>
                </td>
              )}
            </tr>
          </tbody>
        </table>
      </div>
      )}
      {!readOnly && (
        <div style={{ display: 'flex', gap: 8, marginBottom: 4 }}>
          <button onClick={submit} disabled={locked || !!pick.check()}
            style={{ ...smallBtn, background: ACCENT, display: 'inline-flex', alignItems: 'center', gap: 5, cursor: locked || pick.check() ? 'not-allowed' : 'pointer', opacity: locked || pick.check() ? 0.6 : 1 }}>
            <Plus size={13} /> {busy ? '...' : 'Lưu đợt'}
          </button>
          {/* Cần cả lô OPEN trong danh sách lô (id để gửi) - số đã về trước thì nút hiện khi danh sách về. */}
          {openQty > 0 && !!openBatch && (
            <button onClick={sendToKcs} disabled={locked}
              style={{ ...smallBtn, background: GREEN, display: 'inline-flex', alignItems: 'center', gap: 5, cursor: locked ? 'not-allowed' : 'pointer', opacity: locked ? 0.7 : 1 }}>
              <Send size={13} /> {sendBusy ? '...' : 'Gửi KCS'}
            </button>
          )}
        </div>
      )}
      {!readOnly && pick.check() && <div role="status" style={{ marginTop: 8, fontSize: 12, color: AMBER, fontWeight: 600 }}>{pick.check()}</div>}
      {err && <div style={{ marginTop: 8, fontSize: 12, color: RED }}>{err}</div>}
      {sendErr && <div style={{ marginTop: 8, fontSize: 12, color: RED }}>{sendErr}</div>}
      {note && <div style={{ marginTop: 8, fontSize: 12, color: AMBER }}>{note}</div>}

      <div style={{ marginTop: 16, paddingTop: 14, borderTop: '1px dashed var(--border)' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, fontSize: 13 }}>
          <div><span style={{ color: 'var(--text3)' }}>Chưa gửi KCS</span> <b style={{ color: openQty > 0 ? ACCENT : 'var(--text3)' }}>{openQty}</b></div>
          <div><span style={{ color: 'var(--text3)' }}>Chờ KCS duyệt</span> <b style={{ color: AMBER }}>{item.awaitingQcQty}</b></div>
          <div><span style={{ color: 'var(--text3)' }}>Đã chốt</span> <b style={{ color: GREEN }}>{item.passedQty}</b></div>
        </div>
      </div>

      <div style={{ marginTop: 14 }}>
        <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text3)', marginBottom: 8 }}>Các đợt đã gửi ({batchesSorted.length})</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {batchesSorted.map(b => (
            <ProductionBatchHistoryCard
              key={b.id} batch={b} orderIndex={orderIndexByBatchId.get(b.id) ?? 0}
              review={reviewByBatchId.get(b.id)}
            />
          ))}
          {batchesSorted.length === 0 && (
            <div style={{ ...card, padding: 16, textAlign: 'center', color: 'var(--text3)', fontSize: 12 }}>Chưa gửi KCS đợt nào</div>
          )}
        </div>
      </div>
    </div>
  )
}

// ── 1 "đợt" ProductionBatch (mảnh KHÔNG khai processSteps) - THUẦN XEM, mirror
// PieceStepBundleHistoryCard ở trên (không có cỡ đoạn để bóc, hiện thẳng 1 dòng). status OPEN
// (đang tích luỹ, chưa gửi KCS) hiện riêng để phân biệt với AWAITING_QC (đã gửi, chờ duyệt).
function ProductionBatchHistoryCard({ batch, orderIndex, review }: {
  batch: BeProductionBatch; orderIndex: number; review?: BeProductionBatchQcReview
}) {
  const failed = review?.failedQty ?? 0
  return (
    <div style={{ ...card, borderColor: failed > 0 ? RED : undefined, padding: '10px 14px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 13, fontWeight: 700 }}>Đợt {orderIndex}</div>
          <div style={{ fontSize: 11, color: 'var(--text3)' }}>
            {batch.reportedQty} mảnh · {new Date(batch.reportedAt).toLocaleString('vi-VN')}
          </div>
        </div>
        {batch.status === 'OPEN' ? (
          <span style={{ fontSize: 12, color: ACCENT, fontWeight: 600 }}>đang mở</span>
        ) : batch.status === 'AWAITING_QC' ? (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12, fontWeight: 700, color: AMBER }}><Clock size={12} /> chờ KCS</span>
        ) : failed === 0 && batch.status === 'QC_DONE' ? (
          // Theo góp ý người dùng (2026-09-10, cùng lý do với CutBundleCard bên Sắt): trước đây đợt
          // đã qua KCS không hiện badge nào, nhìn vào tưởng đợt chưa xử lý xong.
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12, fontWeight: 700, color: GREEN }}><Check size={12} /> đã duyệt</span>
        ) : null}
        {failed > 0 && (
          <span style={{ fontSize: 12, fontWeight: 700, color: RED }}>Lỗi {failed}</span>
        )}
      </div>
    </div>
  )
}
