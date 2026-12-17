'use client'

/**
 * "Thiết lập" của màn QLSX "Sản lượng xưởng" (2026-10-13): (1) máy / điểm làm việc + mã QR in tem, (2) tài khoản công
 * nhân (username + mật khẩu do QLSX đặt, không email). Xem changelog BE changelog-2026-10-08-ke-hoach-tem-qr-bo-sat-phoi.md mục 22-24.
 */

import { useEffect, useState } from 'react'
import { KeyRound, Pencil, Plus, Printer, QrCode, RefreshCw } from 'lucide-react'
import {
  floorAdmin, type BeFloorSettings, type BeFloorWorker, type BeWorkstation, type FloorAccountStage, type FloorStage, type UpdateWorkstationInput,
  type WorkstationKind, type WorkstationStage,
} from '../../../services/floor-api'
import { getWarehouses, type BeWarehouse } from '../../../services/warehouses-api'
import { useCkDgEnabled } from '../../../hooks/useCkDgEnabled'
import { getWorkshops } from '../../../services/workshops-api'
import type { Workshop } from '../../../types/workshop'
import type { SolverMachine } from '../../../types/admin'
import { MACHINE_LABEL } from '../../../utils/cutMachine'
import { useScopedWorkshop } from '../../../hooks/useScopedWorkshop'
import { useConfirm } from '../../../hooks/useConfirm'
import { useFetch } from '../../../hooks/useFetch'
import { useIsMobile } from '../../../hooks/useMediaQuery'
import { errMsg } from '../../../utils/errors'
import Modal from '../../../components/Modal'
import { buttonStyle } from '../../../components/ui/Button'
import LoadingState from '../../../components/LoadingState'
import LoadErrorState from '../../../components/LoadErrorState'
import { NoteList } from '../Boss/bossUi'
import { btn, card, countNonCutUnassigned, input, isCutUnassigned, isWorkshopUnassigned, KIND_LABEL, kindWithMachine, Notice, Pill, STAGE_LABEL, STEP_LABEL, summarizeCutMachines, td, th, UNASSIGNED_DEFAULT_WORKSHOP_TITLE, UNASSIGNED_WORKSHOP_TITLE } from './qlsxUi'
import { isLocalOrigin, kindCaption, printTems, qrDataUrl, workstationLink } from './qrPrint'
import { codeValue, cutTypeChangeMessage, offMessage, workshopChangeMessage } from './workstationConfirm'
import {
  accountStageOptions, createWorkerError, editWorkerError, fgCodeForStage, fgWarehouseLine, needsFgWarehouse, passwordState,
  workerPasswordError, workerWorkshopChangeMessage, workshopFieldRule, workshopForCreate,
} from './qlsxWorkerModel'

const STAGES: FloorStage[] = ['PHOI', 'HAN', 'SON']
// 24/11/2026 (CK_DG_QR): chỉ hiện khi BE bật công tắc.
const CK_DG_WS_STAGES: WorkstationStage[] = ['CHUYEN_KIEM', 'DONG_GOI']
/** Loại điểm làm được của từng tổ (khớp CHECK workstations_stage_chk của BE). */
const kindsOf = (s: WorkstationStage): WorkstationKind[] =>
  s === 'PHOI' ? ['CUT', 'STEP', 'PIECE', 'STEEL_RECEIVE']
    : s === 'CHUYEN_KIEM' ? ['TRANSFER_CHECK']
      : s === 'DONG_GOI' ? ['PACKING']
        : ['PIECE']
const isFgKind = (k: WorkstationKind) => k === 'TRANSFER_CHECK' || k === 'PACKING'
const STEPS = ['UON', 'DAP', 'DUC_LO', 'TAN', 'TOP_DAU', 'XE', 'NHAN']

/** 21/11/2026: màn chỉ còn mã máy (bỏ tên gọi). */
const wsTitle = (w: BeWorkstation) => w.code
const CUT_TYPES: SolverMachine[] = ['laser', 'tu_dong']
// select nhỏ sửa nhanh ngay trên dòng (13/11/2026)
const miniSelect = { ...input, minHeight: 30, padding: '4px 8px', fontSize: 12 }

// ─── Máy / điểm làm việc ─────────────────────────────────────────────────────

function QrModal({ ws, base, fromSetting, onClose }: {
  ws: BeWorkstation | null
  /** Địa chỉ gốc in lên tem: địa chỉ đã cài, hoặc địa chỉ trình duyệt đang mở. */
  base: string
  fromSetting: boolean
  onClose: () => void
}) {
  const [img, setImg] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const link = ws ? workstationLink(ws.qrToken, base) : ''
  useEffect(() => {
    let live = true
    if (ws) void qrDataUrl(link, 420).then((u) => { if (live) setImg(u) })
    return () => { live = false; setImg(null); setCopied(false) }
  }, [ws, link])
  // Tem trỏ về địa chỉ nội bộ -> điện thoại không mở được; tem trỏ về địa chỉ KHÁC nơi đang xem (đã cài) -> chỉ quét được nếu máy
  // này cũng tồn tại ở hệ thống đó (mã QR nằm trong dữ liệu của từng môi trường).
  const isLocal = isLocalOrigin(base)
  const otherHost = fromSetting && !isLocal && typeof window !== 'undefined' && new URL(base).host !== window.location.host
  return (
    <Modal open={!!ws} onClose={onClose} maxWidth={420}>
      {ws && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, alignItems: 'center', textAlign: 'center' }}>
          <div style={{ fontSize: 17, fontWeight: 700 }}>{wsTitle(ws)}</div>
          <div style={{ fontSize: 12, color: 'var(--text2)' }}>Tổ {STAGE_LABEL[ws.stage]} · {kindCaption(ws).toLowerCase()}</div>
          {/* eslint-disable-next-line @next/next/no-img-element -- data URL do máy tạo, không cần tối ưu ảnh */}
          {img ? <img src={img} alt={`Mã QR ${ws.code}`} width={220} height={220} style={{ background: '#fff', borderRadius: 8 }} /> : <LoadingState />}
          <div style={{ fontSize: 11, color: 'var(--text3)', wordBreak: 'break-all' }}>{link}</div>
          {isLocal && <Notice tone="warn">Tem đang trỏ về địa chỉ nội bộ ({new URL(base).host}) - điện thoại ngoài mạng này (hoặc chính điện thoại) không mở được. Đặt “Địa chỉ ERP dùng cho tem” ở trên, hoặc in tem từ ERP thật.</Notice>}
          {otherHost && <Notice tone="info">Tem trỏ về {new URL(base).host} (địa chỉ đã cài), không phải nơi bạn đang xem. Tem chỉ quét được nếu máy này cũng đã được tạo trên hệ thống {new URL(base).host}.</Notice>}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
            <button type="button" style={btn('secondary')} onClick={() => { void navigator.clipboard?.writeText(link).then(() => setCopied(true)) }}>
              {copied ? 'Đã chép link' : 'Chép link'}
            </button>
            <button type="button" style={btn('primary')} onClick={() => void printTems([ws], base)}><Printer size={14} /> In tem</button>
            <button type="button" style={btn('secondary')} onClick={onClose}>Đóng</button>
          </div>
        </div>
      )}
    </Modal>
  )
}

/** Đổi mã ngắn của máy / điểm làm việc (21/11/2026: màn bỏ tên gọi, chỉ còn mã; QLSX và Admin đổi được). Mã QR giữ nguyên nên tem đã
 *  dán vẫn quét được, chỉ chữ in trên tem cũ không còn đúng. */
function CodeModal({ ws, onSave, onClose }: {
  ws: BeWorkstation | null
  onSave: (ws: BeWorkstation, code: string) => Promise<void>
  onClose: () => void
}) {
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [openedFor, setOpenedFor] = useState<BeWorkstation | null>(null)
  if (ws !== openedFor) {
    setOpenedFor(ws)
    setTyped(ws?.code ?? '')
    setErr(null)
  }
  if (!ws) return null
  const next = codeValue(ws.code, typed)
  const save = async () => {
    if (!next) return
    setBusy(true); setErr(null)
    try { await onSave(ws, next); onClose() } catch (e) { setErr(errMsg(e)) } finally { setBusy(false) }
  }
  return (
    <Modal open onClose={busy ? undefined : onClose} maxWidth={400}>
      <form onSubmit={(e) => { e.preventDefault(); void save() }} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ fontSize: 16, fontWeight: 700 }}>Đổi mã {ws.code}</div>
        <label style={{ fontSize: 12, fontWeight: 600 }}>
          Mã mới (in trên tem)
          <input value={typed} onChange={(e) => setTyped(e.target.value)} maxLength={32} autoFocus aria-label={`Mã mới của ${ws.code}`}
            placeholder="vd DAP-PA" style={{ ...input, marginTop: 4, width: '100%', boxSizing: 'border-box' }} />
        </label>
        <div style={{ fontSize: 12, color: 'var(--text3)' }}>
          <NoteList items={[
            'Chỉ gồm chữ không dấu, số, dấu chấm, gạch dưới, gạch ngang (2-32 ký tự).',
            'Mã QR giữ nguyên nên tem đã dán vẫn quét được.',
            'Nếu đã in tem thì in lại để chữ trên tem đúng mã mới.',
          ]} />
        </div>
        {err && <Notice tone="warn">{err}</Notice>}
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <button type="button" style={btn('secondary')} disabled={busy} onClick={onClose}>Hủy</button>
          <button type="submit" style={btn('primary', busy || !next)} disabled={busy || !next}>{busy ? 'Đang lưu…' : 'Lưu mã'}</button>
        </div>
      </form>
    </Modal>
  )
}

function AddWorkstation({ workshops, defaultWorkshopId, ckDg, fgWarehouses, onDone, onCancel }: {
  workshops: Workshop[]
  defaultWorkshopId: string | null
  /** Bật chuyền kiểm / đóng gói QR: thêm tổ Chuyền kiểm / Đóng gói (điểm gắn kho Thành phẩm). */
  ckDg: boolean
  fgWarehouses: BeWarehouse[]
  onDone: () => void
  onCancel: () => void
}) {
  const [code, setCode] = useState('')
  const [stage, setStage] = useState<WorkstationStage>('PHOI')
  const [warehouseId, setWarehouseId] = useState('')
  const [kind, setKind] = useState<WorkstationKind>('CUT')
  const [step, setStep] = useState('UON')
  // Máy cắt: loại máy BẮT BUỘC chọn (không mặc định, tránh khai nhầm laze). Xưởng áp cho mọi loại máy (BE lấy lệnh của tổ theo xưởng
  // của máy); mặc định = xưởng phụ trách của QLSX.
  const [cutType, setCutType] = useState<SolverMachine | ''>('')
  const [workshopId, setWorkshopId] = useState(defaultWorkshopId ?? '')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  // Máy cắt / công đoạn phụ / nhận sắt chỉ của tổ Phôi - ép đúng lựa chọn thay vì để BE báo lỗi.
  const kinds = kindsOf(stage)
  const changeStage = (s: WorkstationStage) => { setStage(s); setKind(kindsOf(s)[0]) }
  const stages: WorkstationStage[] = ckDg ? [...STAGES, ...CK_DG_WS_STAGES] : STAGES
  const valid = code.trim().length >= 2 && (kind !== 'CUT' || cutType !== '') && (!isFgKind(kind) || warehouseId !== '')

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!valid) return
    setBusy(true); setErr(null)
    try {
      await floorAdmin.createWorkstation({
        code: code.trim(), stage, kind, processStep: kind === 'STEP' ? step : undefined,
        workshopId: workshopId || undefined,
        ...(kind === 'CUT' ? { cutMachineType: cutType || undefined } : {}),
        ...(isFgKind(kind) ? { warehouseId } : {}),
      })
      onDone()
    } catch (e2) { setErr(errMsg(e2)); setBusy(false) }
  }
  const lab = (t: string) => <span style={{ fontSize: 12, color: 'var(--text2)', fontWeight: 600 }}>{t}</span>
  return (
    <form onSubmit={submit} style={{ ...card, display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))' }}>
      <label style={{ display: 'grid', gap: 4 }}>{lab('Mã ngắn (in trên tem)')}
        <input style={input} value={code} onChange={(e) => setCode(e.target.value)} placeholder="LASER-01" maxLength={32} /></label>
      <label style={{ display: 'grid', gap: 4 }}>{lab('Tổ')}
        <select style={input} value={stage} onChange={(e) => changeStage(e.target.value as WorkstationStage)}>
          {stages.map((s) => <option key={s} value={s}>{STAGE_LABEL[s]}</option>)}</select></label>
      <label style={{ display: 'grid', gap: 4 }}>{lab('Loại')}
        <select style={input} value={kind} onChange={(e) => setKind(e.target.value as WorkstationKind)}>
          {kinds.map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}</select></label>
      {kind === 'STEP' && (
        <label style={{ display: 'grid', gap: 4 }}>{lab('Công đoạn')}
          <select style={input} value={step} onChange={(e) => setStep(e.target.value)}>
            {STEPS.map((s) => <option key={s} value={s}>{STEP_LABEL[s]}</option>)}</select></label>
      )}
      {kind === 'CUT' && (
        <label style={{ display: 'grid', gap: 4 }}>{lab('Loại máy cắt')}
          <select style={input} value={cutType} onChange={(e) => setCutType(e.target.value as SolverMachine | '')}>
            <option value="">- Chọn loại -</option>
            {CUT_TYPES.map((t) => <option key={t} value={t}>{MACHINE_LABEL[t]}</option>)}</select></label>
      )}
      {isFgKind(kind) && (
        <label style={{ display: 'grid', gap: 4 }}>{lab('Kho Thành phẩm')}
          <select style={input} value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)}>
            <option value="">- Chọn kho -</option>
            {fgWarehouses.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
      )}
      <label style={{ display: 'grid', gap: 4 }}>{lab('Xưởng')}
        <select style={input} value={workshopId} onChange={(e) => setWorkshopId(e.target.value)}>
          <option value="">- Chưa gán xưởng -</option>
          {workshops.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
      <div style={{ gridColumn: '1 / -1', display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <button type="submit" disabled={!valid || busy} style={btn('primary', !valid || busy)}>Tạo máy</button>
        <button type="button" onClick={onCancel} style={btn('secondary')}>Hủy</button>
        {err && <Notice tone="err">{err}</Notice>}
      </div>
    </form>
  )
}

/**
 * Địa chỉ ERP in lên tem - QLSX chỉ XEM; Admin đặt ở "Cấu hình hệ thống" (SystemConfig.floorPublicUrl, theo từng môi trường).
 * Chưa đặt thì tem dùng địa chỉ trình duyệt đang mở.
 */
function TemAddress({ saved, current }: { saved: string | null; current: string }) {
  if (saved) {
    return (
      <div style={{ fontSize: 12, color: 'var(--text2)', lineHeight: 1.5, overflowWrap: 'anywhere' }}>
        <b>Địa chỉ trên tem</b> · Tem trỏ về <b>{saved}</b>. Do Admin cài ở “Cấu hình hệ thống”. Đã dán tem rồi thì đừng nhờ đổi nếu không cần.
      </div>
    )
  }
  return (
    <Notice tone="warn">
      <div style={{ fontSize: 13, fontWeight: 700 }}>Địa chỉ trên tem</div>
      <div style={{ fontSize: 13, overflowWrap: 'anywhere' }}>Chưa cài - tem dùng địa chỉ đang mở (<b>{current}</b>).</div>
      <div style={{ fontSize: 12, fontWeight: 400 }}>
        Trước khi in tem thật, nhờ Admin điền “Địa chỉ ERP dùng cho tem QR” ở Admin › Cấu hình hệ thống.
      </div>
    </Notice>
  )
}

function Workstations() {
  const { data, isLoading, error, refetch } = useFetch<BeWorkstation[]>(() => floorAdmin.workstations(), [])
  const settings = useFetch<BeFloorSettings>(() => floorAdmin.settings(), [])
  const shops = useFetch<Workshop[]>(() => getWorkshops(), [])
  // 24/11/2026 (CK_DG_QR): kho Thành phẩm cho điểm chuyền kiểm / khu đóng gói - chỉ tải khi bật công tắc.
  const ckDg = useCkDgEnabled() === true
  const fgWh = useFetch<BeWarehouse[]>(
    () => (ckDg ? getWarehouses().then((l) => l.filter((x) => x.kind === 'THANH_PHAM' && x.isActive && !x.isVirtual)) : Promise.resolve([])),
    [ckDg],
  )
  const { scopedWorkshopId } = useScopedWorkshop()
  const { ask, confirmModal } = useConfirm()
  const [adding, setAdding] = useState(false)
  const [show, setShow] = useState<BeWorkstation | null>(null)
  const [recoding, setRecoding] = useState<BeWorkstation | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [printing, setPrinting] = useState(false)
  const list = data ?? []
  const workshops = shops.data ?? []
  const cutSummary = summarizeCutMachines(list, workshops.map((x) => x.name))
  const otherUnassigned = countNonCutUnassigned(list)
  // Địa chỉ in lên tem: đã cài thì dùng, chưa cài thì địa chỉ đang mở.
  const savedBase = settings.data?.publicUrl ?? null
  const base = savedBase ?? (typeof window !== 'undefined' ? window.location.origin : '')

  const doToggle = async (w: BeWorkstation) => {
    setErr(null)
    try { await floorAdmin.updateWorkstation(w.id, { isActive: !w.isActive }); void refetch() } catch (e) { setErr(errMsg(e)) }
  }
  // Tắt máy có hộp hỏi lại (18/11/2026); bật lại máy đã tắt thì không hỏi.
  const toggle = (w: BeWorkstation) => {
    if (!w.isActive) { void doToggle(w); return }
    const t = offMessage(w, w.kind === 'CUT')
    ask({ title: t.title, message: t.message, confirmLabel: t.confirmLabel, danger: true }, () => doToggle(w))
  }
  // Sửa nhanh xưởng / loại máy cắt trên dòng; lỗi BE hiện ở banner đầu bảng.
  const patch = async (w: BeWorkstation, d: UpdateWorkstationInput) => {
    setErr(null)
    try { await floorAdmin.updateWorkstation(w.id, d); void refetch() } catch (e) { setErr(errMsg(e)) }
  }
  const printAll = async () => {
    setPrinting(true); setErr(null)
    try { await printTems(list.filter((w) => w.isActive), base) } catch (e) { setErr(errMsg(e)) } finally { setPrinting(false) }
  }

  const isMobile = useIsMobile()
  // 13/11/2026: dùng chung cho bảng (màn rộng) và thẻ (< 640px). Ô Xưởng và ô Loại máy cắt cùng rộng/cao để thẳng hàng;
  // `full` = rộng hết thẻ trên điện thoại.
  const selStyle = (full: boolean) => ({ ...miniSelect, width: full ? '100%' : 190, minWidth: 0, minHeight: full ? 40 : 32, boxSizing: 'border-box' as const })
  // Ô chọn luôn có viền; ô cảnh báo (chưa gán xưởng) giữ viền vàng.
  const quiet = (full: boolean, keep = false) => {
    // Giữ viền nhạt thường trực (trước đây ẩn viền, chỉ hiện khi rê chuột).
    void full; void keep
    return { style: {}, handlers: {} }
  }
  const machineCell = (w: BeWorkstation) => (
    <>
      <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
        <b>{w.code}</b>
        <button type="button" style={{ ...btn('ghost'), padding: 2 }} title="Đổi mã" aria-label={`Đổi mã ${w.code}`} onClick={() => setRecoding(w)}>
          <Pencil size={12} />
        </button>
      </div>
    </>
  )
  const workshopCell = (w: BeWorkstation, full: boolean) => {
    const isCut = w.kind === 'CUT'
    const none = isCut ? isCutUnassigned(w) : isWorkshopUnassigned(w)
    // Luôn đặt borderColor (không thêm / bớt): bớt thuộc tính lẻ khi style còn `border` gộp thì React cảnh báo và có thể giữ sai viền.
    return (
      <select style={{ ...selStyle(full), borderColor: none ? 'var(--amber)' : 'var(--border2)', ...quiet(full, none).style }} {...quiet(full, none).handlers} value={w.workshopId ?? ''} aria-label={`Xưởng của ${w.code}`}
        title={none ? (isCut ? UNASSIGNED_WORKSHOP_TITLE : UNASSIGNED_DEFAULT_WORKSHOP_TITLE) : undefined}
        onChange={(e) => {
          // Hỏi lại trước khi đổi. Ô chọn lấy giá trị từ dữ liệu nên Hủy thì tự về giá trị cũ, không gọi API.
          const nextId = e.target.value || null
          const nameOfId = (id: string | null | undefined) => (id ? workshops.find((x) => x.id === id)?.name ?? null : null)
          const t = workshopChangeMessage(w, nameOfId(w.workshopId) ?? w.workshopName, nameOfId(nextId), isCut)
          ask({ title: t.title, message: t.message, confirmLabel: t.confirmLabel, danger: isCut }, () => patch(w, { workshopId: nextId }))
        }}>
        <option value="">- Chưa gán -</option>
        {workshops.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
      </select>
    )
  }
  const typeCell = (w: BeWorkstation, full: boolean) => {
    const plain = (t: string) => (full ? t : <span style={{ display: 'inline-flex', alignItems: 'center', minHeight: 30 }}>{t}</span>)
    if (isFgKind(w.kind)) return plain(`${kindWithMachine(w)} · ${w.warehouseName ?? 'chưa gắn kho'}`)
    if (w.kind !== 'CUT') return plain(`${kindWithMachine(w)}${w.processStep ? ` · ${STEP_LABEL[w.processStep]}` : ''}`)
    return (
      <select style={{ ...selStyle(full), ...quiet(full).style }} {...quiet(full).handlers} value={w.cutMachineType ?? ''} aria-label={`Loại máy cắt của ${w.code}`}
        onChange={(e) => {
          if (!e.target.value) return
          const nextType = e.target.value as SolverMachine
          const t = cutTypeChangeMessage(w, w.cutMachineType, nextType)
          ask({ title: t.title, message: t.message, confirmLabel: t.confirmLabel }, () => patch(w, { cutMachineType: nextType }))
        }}>
        {!w.cutMachineType && <option value="">- Chọn -</option>}
        {CUT_TYPES.map((t) => <option key={t} value={t}>{MACHINE_LABEL[t]}</option>)}
      </select>
    )
  }
  const statusCell = (w: BeWorkstation) => (
    <button type="button" onClick={() => toggle(w)} style={{ ...btn('ghost'), padding: 0 }} aria-label={w.isActive ? `Tắt ${w.code}` : `Bật ${w.code}`}>
      {w.isActive ? <Pill tone="green">Đang dùng</Pill> : <Pill tone="gray">Đã tắt</Pill>}
    </button>
  )
  const qrActions = (w: BeWorkstation) => (
    <div style={{ display: 'flex', gap: 6, alignItems: 'center', justifyContent: isMobile ? 'flex-start' : 'flex-end' }}>
      <button type="button" style={buttonStyle('ghost', 'sm')} onClick={() => setShow(w)}><QrCode size={14} /> Xem / in</button>
      <button type="button" style={btn('ghost')} title="Đổi mã QR (tem cũ hết dùng)" aria-label={`Đổi mã QR của ${w.code}`}
        onClick={() => ask({ title: 'Đổi mã QR', message: `Đổi mã QR của ${wsTitle(w)}?\nTem đang dán sẽ KHÔNG quét được nữa - phải in và dán tem mới. Dùng khi tem bị mất hoặc bị chụp mang đi chỗ khác.`, confirmLabel: 'Đổi mã', danger: true },
          async () => { await floorAdmin.regenerateToken(w.id); void refetch() })}>
        <RefreshCw size={14} />
      </button>
    </div>
  )

  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }} aria-label="Máy và mã QR">
      {confirmModal}
      <QrModal ws={show} base={base} fromSetting={!!savedBase} onClose={() => setShow(null)} />
      <CodeModal ws={recoding} onClose={() => setRecoding(null)}
        onSave={async (w, code) => { await floorAdmin.updateWorkstation(w.id, { code }); void refetch() }} />
      {settings.isLoading ? <LoadingState /> : settings.error ? (
        <LoadErrorState error={settings.error} onRetry={() => void settings.refetch()} />
      ) : (
        <TemAddress saved={savedBase} current={base} />
      )}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <div style={{ flex: '1 1 240px', minWidth: 0 }}>
          <div style={{ fontSize: 15, fontWeight: 700 }}>Máy &amp; điểm làm việc</div>
          <details style={{ fontSize: 12, color: 'var(--text2)' }}>
            <summary style={{ cursor: 'pointer', fontWeight: 600 }}>Cách làm</summary>
            <NoteList items={[
              'Mỗi máy 1 mã QR dán cố định.',
              'Mã không chứa lệnh.',
              'Hàn / Sơn tự chọn lệnh trên màn quét.',
              'Phôi theo bảng chia máy cắt.',
            ]} />
          </details>
        </div>
        <button type="button" disabled={printing || !list.some((w) => w.isActive)} onClick={() => void printAll()} style={{ ...btn('secondary', printing), ...(isMobile ? { flex: '1 1 auto', minHeight: 44 } : null) }}>
          <Printer size={14} /> In tất cả tem
        </button>
        <button type="button" onClick={() => setAdding(true)} style={{ ...btn('primary'), ...(isMobile ? { flex: '1 1 auto', minHeight: 44 } : null) }}><Plus size={14} /> Thêm máy</button>
      </div>
      {cutSummary && (
        <div style={{ ...card, fontSize: 13 }} aria-label="Tóm tắt máy cắt theo xưởng">
          <b>Máy cắt đang dùng:</b> {cutSummary}
          <div style={{ fontSize: 12, color: 'var(--text3)' }}>
            <NoteList items={[
              'Hệ thống dùng danh sách này để chia sắt cho máy laze / máy tự động.',
              'Máy nào chưa gán xưởng thì khai thêm ở bảng dưới.',
            ]} />
          </div>
        </div>
      )}
      {otherUnassigned > 0 && (
        <Notice tone="warn">
          <NoteList items={[
            `${otherUnassigned} máy / điểm làm việc chưa gán xưởng - đang được tính theo xưởng mặc định.`,
            'Máy đặt ở xưởng khác phải gán đúng xưởng, nếu không công nhân quét tem sẽ thấy lệnh của xưởng mặc định.',
          ]} />
        </Notice>
      )}
      {adding && <AddWorkstation workshops={workshops} defaultWorkshopId={scopedWorkshopId} ckDg={ckDg} fgWarehouses={fgWh.data ?? []} onCancel={() => setAdding(false)} onDone={() => { setAdding(false); void refetch() }} />}
      {err && <Notice tone="err">{err}</Notice>}
      {isLoading ? <LoadingState /> : error ? <LoadErrorState error={error} onRetry={() => void refetch()} /> : list.length === 0 ? (
        <div style={{ ...card, textAlign: 'center', color: 'var(--text3)', padding: 28 }}>
          Chưa có máy nào. Bấm “Thêm máy” - tạo máy laser, điểm Hàn, điểm Sơn.
        </div>
      ) : (
        isMobile ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {list.map((w) => (
              <div key={w.id} style={{ ...card, display: 'flex', flexDirection: 'column', gap: 10, opacity: w.isActive ? 1 : 0.6 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                  <div style={{ minWidth: 0 }}>{machineCell(w)}</div>
                  {statusCell(w)}
                </div>
                <div style={{ fontSize: 12, color: 'var(--text2)' }}>Tổ {STAGE_LABEL[w.stage]}</div>
                <label style={{ display: 'grid', gap: 4 }}>
                  <span style={{ fontSize: 12, color: 'var(--text2)', fontWeight: 600 }}>Xưởng</span>
                  {workshopCell(w, true)}
                </label>
                {w.kind === 'CUT' ? (
                  <label style={{ display: 'grid', gap: 4 }}>
                    <span style={{ fontSize: 12, color: 'var(--text2)', fontWeight: 600 }}>Loại máy cắt</span>
                    {typeCell(w, true)}
                  </label>
                ) : (
                  <div style={{ fontSize: 13 }}>{typeCell(w, true)}</div>
                )}
                {qrActions(w)}
              </div>
            ))}
          </div>
        ) : (
        <div style={{ ...card, padding: 0, overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 720 }}>
            <thead><tr style={{ background: 'var(--surface2)' }}>
              <th style={th}>Máy</th><th style={th}>Tổ</th><th style={th}>Xưởng</th><th style={th}>Loại máy cắt</th><th style={th}>Trạng thái</th><th style={{ ...th, textAlign: 'right' }}>Mã QR</th>
            </tr></thead>
            <tbody>
              {list.map((w) => (
                <tr key={w.id} style={{ borderTop: '1px solid var(--border)', opacity: w.isActive ? 1 : 0.6 }}>
                  <td style={td}>{machineCell(w)}</td>
                  <td style={td}>{STAGE_LABEL[w.stage]}</td>
                  <td style={td}>{workshopCell(w, false)}</td>
                  <td style={td}>{typeCell(w, false)}</td>
                  <td style={td}>{statusCell(w)}</td>
                  <td style={{ ...td, textAlign: 'right', whiteSpace: 'nowrap' }}>{qrActions(w)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        )
      )}
    </section>
  )
}

// ─── Công nhân ───────────────────────────────────────────────────────────────
// 09/12/2026 (bỏ quét QR): QLSX đặt mật khẩu cho công nhân; công nhân đăng nhập web ở trang đăng nhập chính và chỉ xem
// "Sản lượng của tôi". Chuyền kiểm / Đóng gói không ghi tên công nhân (chốt 09/12): thủ kho thành phẩm nhập số cho cả tổ.

function passwordPill(w: BeFloorWorker) {
  const st = passwordState(w.pinState)
  return <Pill tone={st.tone}>{st.text}</Pill>
}

const fieldLab = (t: string) => <span style={{ fontSize: 12, color: 'var(--text2)', fontWeight: 600 }}>{t}</span>

/** Danh sách kho thành phẩm chọn cho công nhân: đang dùng, không ảo. */
const loadFgWarehouses = () => getWarehouses().then((l) => l.filter((x) => x.kind === 'THANH_PHAM' && x.isActive && !x.isVirtual))

function FgWarehouseSelect({ value, onChange, warehouses }: { value: string; onChange: (v: string) => void; warehouses: BeWarehouse[] }) {
  return (
    <label style={{ display: 'grid', gap: 4 }}>{fieldLab('Kho thành phẩm')}
      <select style={input} value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">— Chọn kho —</option>
        {warehouses.map((x) => <option key={x.id} value={x.code}>{x.name}</option>)}
      </select>
    </label>
  )
}

function AddWorker({ workshops, scopedWorkshopId, onDone, onCancel }: {
  workshops: Workshop[]; scopedWorkshopId: string | null; onDone: (w: BeFloorWorker) => void; onCancel: () => void
}) {
  const [lastName, setLastName] = useState('')
  const [firstName, setFirstName] = useState('')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [stage, setStage] = useState<FloorAccountStage>('PHOI')
  // QLSX gắn xưởng: xưởng mình, khoá. Không gắn: để trống, tổ Phôi / Hàn / Sơn bắt chọn.
  const [pickedWorkshop, setPickedWorkshop] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  // Không còn tổ Chuyền kiểm / Đóng gói (chốt 09/12); tổ KCS chuyền kiểm luôn chọn được.
  const stages = accountStageOptions(false)
  const wsRule = workshopFieldRule(stage, scopedWorkshopId)
  const workshopId = scopedWorkshopId ?? pickedWorkshop
  const problem = createWorkerError({ firstName, username, password, stage, fgWarehouseCode: '', workshopId, scopedWorkshopId })

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (problem) { setErr(problem); return }
    setBusy(true); setErr(null)
    try {
      onDone(await floorAdmin.createWorker({
        username: username.trim(), firstName: firstName.trim(), lastName: lastName.trim(), stage, password, ...workshopForCreate(workshopId),
      }))
    } catch (e2) { setErr(errMsg(e2)); setBusy(false) }
  }
  return (
    <form onSubmit={submit} style={{ ...card, display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))' }}>
      <label style={{ display: 'grid', gap: 4 }}>{fieldLab('Họ')}<input style={input} value={lastName} onChange={(e) => setLastName(e.target.value)} placeholder="Nguyễn Văn" /></label>
      <label style={{ display: 'grid', gap: 4 }}>{fieldLab('Tên')}<input style={input} value={firstName} onChange={(e) => setFirstName(e.target.value)} placeholder="An" /></label>
      <label style={{ display: 'grid', gap: 4 }}>{fieldLab('Tên đăng nhập')}
        <input style={input} value={username} autoCapitalize="none" onChange={(e) => setUsername(e.target.value.replace(/[^a-zA-Z0-9_.-]/g, ''))} placeholder="phoi.an" /></label>
      <label style={{ display: 'grid', gap: 4 }}>{fieldLab('Mật khẩu')}
        <input style={input} type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Tối thiểu 8 ký tự" /></label>
      <label style={{ display: 'grid', gap: 4 }}>{fieldLab('Tổ')}
        <select style={input} value={stage} onChange={(e) => setStage(e.target.value as FloorAccountStage)}>
          {stages.map((s) => <option key={s} value={s}>{STAGE_LABEL[s]}</option>)}</select></label>
      <label style={{ display: 'grid', gap: 4 }}>{fieldLab('Xưởng')}
        <select style={input} value={workshopId} disabled={wsRule.locked} onChange={(e) => setPickedWorkshop(e.target.value)}>
          {!wsRule.locked && <option value="">{wsRule.required ? '— Chọn xưởng —' : '— Chưa gắn —'}</option>}
          {(wsRule.locked ? workshops.filter((x) => x.id === scopedWorkshopId) : workshops).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
        </select></label>
      <div style={{ gridColumn: '1 / -1', fontSize: 12, color: 'var(--text3)' }}>
        Công nhân đăng nhập ở trang đăng nhập chính bằng tên đăng nhập và mật khẩu này, rồi xem sản lượng của mình. Nhớ báo mật khẩu cho công nhân.
      </div>
      <div style={{ gridColumn: '1 / -1', display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <button type="submit" disabled={!!problem || busy} style={btn('primary', !!problem || busy)}>Tạo tài khoản</button>
        <button type="button" onClick={onCancel} style={btn('secondary')}>Hủy</button>
        {err ? <Notice tone="err">{err}</Notice> : problem && (firstName || username || password) ? <span style={{ fontSize: 12, color: 'var(--text3)' }}>{problem}</span> : null}
      </div>
    </form>
  )
}

/** Sửa tổ / kho thành phẩm của công nhân đã có. */
function EditWorkerModal({ w, fgWarehouses, onClose, onDone }: { w: BeFloorWorker; fgWarehouses: BeWarehouse[]; onClose: () => void; onDone: () => void }) {
  const stages = accountStageOptions(false, w.stage)
  const [stage, setStage] = useState<FloorAccountStage>(w.stage ?? 'PHOI')
  const [fgCode, setFgCode] = useState(w.fgWarehouseCode ?? '')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const problem = editWorkerError({ stage, fgWarehouseCode: fgCode })
  const save = async () => {
    if (problem) { setErr(problem); return }
    setBusy(true); setErr(null)
    try {
      await floorAdmin.updateWorker(w.id, { stage, ...fgCodeForStage(stage, fgCode) })
      onDone()
    } catch (e) { setErr(errMsg(e)); setBusy(false) }
  }
  return (
    <Modal open onClose={busy ? undefined : onClose}>
      <div style={{ display: 'grid', gap: 12 }}>
        <div style={{ fontSize: 16, fontWeight: 700 }}>Sửa tổ · {w.fullName ?? w.username}</div>
        <label style={{ display: 'grid', gap: 4 }}>{fieldLab('Tổ')}
          <select style={input} value={stage} onChange={(e) => setStage(e.target.value as FloorAccountStage)}>
            {stages.map((s) => <option key={s} value={s}>{STAGE_LABEL[s]}</option>)}</select></label>
        {needsFgWarehouse(stage) && <FgWarehouseSelect value={fgCode} onChange={setFgCode} warehouses={fgWarehouses} />}
        {err && <Notice tone="err">{err}</Notice>}
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
          <button type="button" style={btn('secondary')} disabled={busy} onClick={onClose}>Hủy</button>
          <button type="button" style={btn('primary', busy || !!problem)} disabled={busy || !!problem} onClick={() => void save()}>Lưu</button>
        </div>
      </div>
    </Modal>
  )
}

/** QLSX đặt lại mật khẩu cho công nhân (POST /floor/workers/:id/reset-pin, body { password }). */
function ResetPasswordModal({ w, onClose, onDone }: { w: BeFloorWorker; onClose: () => void; onDone: () => void }) {
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const problem = workerPasswordError(password)
  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    if (problem) { setErr(problem); return }
    setBusy(true); setErr(null)
    try {
      await floorAdmin.resetWorkerPassword(w.id, password)
      onDone()
    } catch (e2) { setErr(errMsg(e2)); setBusy(false) }
  }
  return (
    <Modal open onClose={busy ? undefined : onClose}>
      <form onSubmit={save} style={{ display: 'grid', gap: 12 }}>
        <div style={{ fontSize: 16, fontWeight: 700 }}>Đặt lại mật khẩu · {w.fullName ?? w.username}</div>
        <div style={{ fontSize: 13, color: 'var(--text2)' }}>
          Công nhân bị đăng xuất khỏi mọi máy và đăng nhập lại bằng mật khẩu mới. Nhớ báo mật khẩu mới cho công nhân.
        </div>
        <label style={{ display: 'grid', gap: 4 }}>{fieldLab('Mật khẩu mới')}
          <input style={input} type="password" autoComplete="new-password" autoFocus value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Tối thiểu 8 ký tự" /></label>
        {err && <Notice tone="err">{err}</Notice>}
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
          <button type="button" style={btn('secondary')} disabled={busy} onClick={onClose}>Hủy</button>
          <button type="submit" style={btn('primary', busy || !!problem)} disabled={busy || !!problem}>Đặt mật khẩu</button>
        </div>
      </form>
    </Modal>
  )
}

function Workers() {
  const { data, isLoading, error, refetch } = useFetch<BeFloorWorker[]>(() => floorAdmin.workers(), [])
  const fgWh = useFetch<BeWarehouse[]>(() => loadFgWarehouses(), [])
  const shops = useFetch<Workshop[]>(() => getWorkshops(), [])
  const { scopedWorkshopId } = useScopedWorkshop()
  const { ask, confirmModal } = useConfirm()
  const [adding, setAdding] = useState(false)
  const [wsErr, setWsErr] = useState<string | null>(null)
  const [created, setCreated] = useState<BeFloorWorker | null>(null)
  const [editing, setEditing] = useState<BeFloorWorker | null>(null)
  const [resetting, setResetting] = useState<BeFloorWorker | null>(null)
  const list = data ?? []

  const toggle = (w: BeFloorWorker) => {
    const lock = w.isActive
    ask({
      title: lock ? 'Khoá tài khoản' : 'Mở khoá tài khoản',
      message: lock ? `Khoá ${w.fullName ?? w.username}? Công nhân bị đăng xuất khỏi mọi máy và không đăng nhập được. Số đã báo vẫn giữ nguyên.` : `Mở khoá ${w.fullName ?? w.username}?`,
      confirmLabel: lock ? 'Khoá' : 'Mở khoá', danger: lock,
    }, async () => { await floorAdmin.updateWorker(w.id, { isActive: !w.isActive }); void refetch() })
  }
  const unlock = (w: BeFloorWorker) => ask({
    title: 'Mở khoá tạm',
    message: `${w.fullName ?? w.username} đang bị khoá tạm vì nhập sai mật khẩu quá 5 lần. Mở khoá ngay?`,
    confirmLabel: 'Mở khoá',
  }, async () => { await floorAdmin.unlockWorker(w.id); void refetch() })

  const isMobile = useIsMobile()
  const workshops = shops.data ?? []

  // Đổi xưởng ngay trên dòng, hỏi xác nhận như bảng máy; Hủy thì ô chọn tự về giá trị cũ (lấy từ dữ liệu).
  const workshopCell = (w: BeFloorWorker, full: boolean) => {
    const none = !w.workshopId && !!w.stage && workshopFieldRule(w.stage, null).required
    // QLSX gắn xưởng chỉ đặt về xưởng mình; công nhân xưởng khác thì khoá ô.
    const foreign = !!scopedWorkshopId && !!w.workshopId && w.workshopId !== scopedWorkshopId
    const options = scopedWorkshopId ? workshops.filter((x) => x.id === scopedWorkshopId || x.id === w.workshopId) : workshops
    return (
      <select style={{ ...miniSelect, width: full ? '100%' : 190, minWidth: 0, boxSizing: 'border-box', borderColor: none ? 'var(--amber)' : 'var(--border2)' }}
        value={w.workshopId ?? ''} disabled={foreign} aria-label={`Xưởng của ${w.fullName ?? w.username}`}
        title={none ? 'Chưa gắn xưởng: người thống kê chưa chọn được công nhân này' : undefined}
        onChange={(e) => {
          const nextId = e.target.value || null
          const nameOfId = (id: string | null | undefined) => (id ? workshops.find((x) => x.id === id)?.name ?? null : null)
          const t = workerWorkshopChangeMessage(w.fullName ?? w.username, nameOfId(w.workshopId) ?? w.workshopName, nameOfId(nextId))
          ask({ title: t.title, message: t.message, confirmLabel: t.confirmLabel }, async () => {
            setWsErr(null)
            try { await floorAdmin.updateWorker(w.id, { workshopId: nextId }); void refetch() } catch (e2) { setWsErr(errMsg(e2)) }
          })
        }}>
        {!scopedWorkshopId && <option value="">- Chưa gắn -</option>}
        {options.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
      </select>
    )
  }

  // Dùng chung cho bảng (màn rộng) và thẻ (điện thoại < 640px - quy ước chung của FE: thẻ thay bảng).
  const who = (w: BeFloorWorker) => (
    <>
      <b>{w.fullName ?? '—'}</b>
      <div style={{ fontSize: 12, color: 'var(--text2)', overflowWrap: 'anywhere' }}>{w.username} · tổ {w.stage ? STAGE_LABEL[w.stage] : '—'}</div>
      {fgWarehouseLine(w) && <div style={{ fontSize: 12, color: 'var(--text2)', overflowWrap: 'anywhere' }}>{fgWarehouseLine(w)}</div>}
    </>
  )
  const status = (w: BeFloorWorker) => (
    <>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {w.isActive ? passwordPill(w) : <Pill tone="gray">Đã khoá</Pill>}
        {w.lockedUntil && <Pill tone="red">Khoá tạm đến {new Date(w.lockedUntil).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}</Pill>}
      </div>
    </>
  )
  // Nút tự xuống dòng khi hẹp - trước đây nowrap làm cột này tràn khỏi bảng ở khung ~670px.
  // Điện thoại: 3 nút chính chia đều một hàng, cao 44; "Mở khoá tạm" chiếm cả hàng riêng.
  const mBtn = (v: 'secondary' | 'danger', full = false): React.CSSProperties => isMobile
    ? { ...btn(v), flex: full ? '1 1 100%' : '1 1 0', minWidth: 0, minHeight: 44, whiteSpace: 'normal', justifyContent: 'center' }
    : btn(v)
  const actions = (w: BeFloorWorker) => (
    <div style={isMobile ? { display: 'flex', flexWrap: 'wrap', gap: 6 } : { display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
      {w.lockedUntil && <button type="button" style={mBtn('secondary', true)} onClick={() => unlock(w)}>Mở khoá tạm</button>}
      <button type="button" style={mBtn('secondary')} onClick={() => setEditing(w)}><Pencil size={14} /> Sửa tổ</button>
      <button type="button" style={mBtn('secondary')} onClick={() => setResetting(w)}><KeyRound size={14} style={{ flexShrink: 0 }} /> Đặt lại mật khẩu</button>
      <button type="button" style={mBtn(w.isActive ? 'danger' : 'secondary')} onClick={() => toggle(w)}>{w.isActive ? 'Khoá' : 'Mở khoá'}</button>
    </div>
  )

  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }} aria-label="Tài khoản công nhân">
      {confirmModal}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <div style={{ flex: '1 1 240px', minWidth: 0 }}>
          <div style={{ fontSize: 15, fontWeight: 700 }}>Tài khoản công nhân</div>
          <div style={{ fontSize: 12, color: 'var(--text2)' }}>Mỗi người 1 tài khoản riêng, QLSX đặt mật khẩu. Công nhân đăng nhập web để xem sản lượng của mình.</div>
        </div>
        <button type="button" onClick={() => { setAdding(true); setCreated(null) }} style={{ ...btn('primary'), ...(isMobile ? { flex: '1 1 100%', minHeight: 44 } : null) }}><Plus size={14} /> Thêm công nhân</button>
      </div>
      {created && (
        <Notice tone="ok">
          Đã tạo <b>{created.username}</b>. Báo tên đăng nhập và mật khẩu cho công nhân: công nhân đăng nhập ở trang đăng nhập chính của hệ thống.
        </Notice>
      )}
      {wsErr && <Notice tone="err">{wsErr}</Notice>}
      {adding && <AddWorker workshops={workshops} scopedWorkshopId={scopedWorkshopId} onCancel={() => setAdding(false)} onDone={(w) => { setAdding(false); setCreated(w); void refetch() }} />}
      {isLoading ? <LoadingState /> : error ? <LoadErrorState error={error} onRetry={() => void refetch()} /> : list.length === 0 ? (
        <div style={{ ...card, textAlign: 'center', color: 'var(--text3)', padding: 28 }}>Chưa có tài khoản công nhân nào.</div>
      ) : isMobile ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {list.map((w) => (
            <div key={w.id} style={{ ...card, display: 'flex', flexDirection: 'column', gap: 8, opacity: w.isActive ? 1 : 0.6 }}>
              <div style={{ minWidth: 0 }}>{who(w)}</div>
              <label style={{ display: 'grid', gap: 4 }}>{fieldLab('Xưởng')}{workshopCell(w, true)}</label>
              <div>{status(w)}</div>
              {actions(w)}
            </div>
          ))}
        </div>
      ) : (
        <div style={{ ...card, padding: 0, overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead><tr style={{ background: 'var(--surface2)' }}>
              <th style={th}>Công nhân</th><th style={th}>Xưởng</th><th style={{ ...th, width: 220 }}>Trạng thái</th><th style={{ ...th, textAlign: 'right' }}> </th>
            </tr></thead>
            <tbody>
              {list.map((w) => (
                <tr key={w.id} style={{ borderTop: '1px solid var(--border)', opacity: w.isActive ? 1 : 0.6 }}>
                  <td style={td}>{who(w)}</td>
                  <td style={td}>{workshopCell(w, false)}</td>
                  <td style={td}>{status(w)}</td>
                  <td style={td}>{actions(w)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {editing && <EditWorkerModal w={editing} fgWarehouses={fgWh.data ?? []} onClose={() => setEditing(null)} onDone={() => { setEditing(null); void refetch() }} />}
      {resetting && <ResetPasswordModal w={resetting} onClose={() => setResetting(null)} onDone={() => { setResetting(null); void refetch() }} />}
    </section>
  )
}

export default function QlsxSetup({ section }: { section: 'machines' | 'workers' }) {
  return section === 'machines' ? <Workstations /> : <Workers />
}
