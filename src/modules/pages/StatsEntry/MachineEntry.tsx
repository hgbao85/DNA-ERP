'use client'

/**
 * "Nhập theo máy" của màn Nhập sản lượng: sau khi đã chọn xưởng, tổ, máy, công nhân thì chọn lệnh -> sản phẩm -> nhập số.
 * Dùng lại nguyên bộ chọn lệnh / SKU và 2 form nhập số (đoạn theo cỡ, mảnh) của màn quét công nhân; chỉ khác lời gọi:
 * theo id máy + có công nhân đã làm. Lưu xong giữ nguyên lệnh / SKU / loại sắt / mảnh, chỉ ô số về trống (AC35).
 */

import { useEffect, useRef, useState } from 'react'
import { useRetrySafeKey } from '../../../hooks/useRetrySafeKey'
import { ApiError } from '../../../services/core/apiError'
import { useLenhCodeLookup } from '../../../components/LenhCode'
import type { BeScanContext, BeScanPi, ScanReportInput } from '../../../services/floor-api'
import {
  getEntryContext, postEntryReport, type BeEntryScanMaterial, type BeEntryWorker, type BeEntryWorkstation, type EntryReportInput,
} from '../../../services/floor-entry-api'
import { describeError, hhmm } from '../Floor/floorUi'
import {
  hasPickablePi, noPiText, pickablePis, soleStagePi, STAGE_LABEL, STEP_LABEL,
} from '../Floor/scan/scanModel'
import { isRowDone } from '../Floor/cutAllocationModel'
import { Banner } from '../Floor/scan/ScanParts'
import { column, hint, hintFaint, loadingText } from '../Floor/scan/scanUi'
import EntryMachineWork from './EntryMachineWork'
import { EntryPiPicker, EntrySkuPicker } from './EntryPickers'
import EntryPalletPanel from './EntryPalletPanel'
import EntryPieceForm from './EntryPieceForm'
import EntrySegmentForm from './EntrySegmentForm'
import {
  entryBlockReason, isPiPaused, nextPisToTry, pickDefaultOrder, PAUSED_LABEL, piBlockedLabel, pisCoveredByRows, type PausedSet,
} from './entryFlowModel'
import { usePausedPis } from './usePausedPis'
import { buildConfirmation, savedText, type EntrySelection } from './statsEntryModel'
import { useEntryLoad } from './useEntryLoad'

type Flash = { tone: 'ok' | 'err' | 'warn'; text: string; alert?: boolean }

/** Ngữ cảnh máy + các lệnh đã biết là chưa làm được (mã lệnh -> "Tạm dừng" / "Chưa cho làm"). */
interface Loaded { ctx: BeScanContext; blocked: Record<string, string> }

/**
 * Tải ngữ cảnh máy. Cùng cách màn quét: sau khi lưu, hỏi lại KHÔNG kèm lệnh trước (lệnh vừa báo đủ số có thể đã ẩn, kèm lệnh
 * BE trả 409), rồi mới kèm lệnh nếu vẫn còn trong danh sách; lệnh đang chọn bị từ chối (4xx) thì tải lại không kèm lệnh;
 * Hàn / Sơn chỉ có 1 lệnh làm được thì chọn sẵn.
 * Chưa ai chọn lệnh mà lệnh BE chọn sẵn đang tạm dừng / chưa cho làm: thử vài lệnh kế tiếp, lấy lệnh làm được đầu tiên
 * (lệnh đã thử mà không làm được được ghi vào `known` để xếp cuối, xám).
 */
async function loadContext(
  workstationId: string, workerId: string, piId: string | null, afterSave: boolean, known: Record<string, string>,
  paused: PausedSet,
): Promise<Loaded> {
  const ask = (pi?: string | null) => getEntryContext(workstationId, { productionInvoiceId: pi, workerId })
  let c: BeScanContext
  try {
    if (afterSave && piId) {
      c = await ask()
      const list = c.stagePis ?? []
      const still = list.length === 0 || list.some((x) => x.productionInvoiceId === piId)
      if (still && c.pi?.productionInvoiceId !== piId) c = await ask(piId)
    } else {
      c = await ask(piId)
    }
  } catch (e) {
    if (!piId || !(e instanceof ApiError) || e.statusCode < 400 || e.statusCode >= 500) throw e
    c = await ask()
  }
  const sole = !c.pi ? soleStagePi(c) : null
  if (sole) c = await ask(sole.productionInvoiceId)
  const note = (x: BeScanContext) => {
    if (!x.pi) return true
    const label = isPiPaused(paused, x.pi.productionInvoiceId, x.pi.code) ? PAUSED_LABEL : piBlockedLabel(x.pi.orders)
    if (label) known[x.pi.productionInvoiceId] = label
    else delete known[x.pi.productionInvoiceId]
    return !label
  }
  if (!note(c) && !piId && !afterSave) {
    const all = pickablePis(c)
    const tried = [c.pi?.productionInvoiceId ?? '', ...all.filter((p) => isPiPaused(paused, p.productionInvoiceId, p.code)).map((p) => p.productionInvoiceId)]
    for (const id of nextPisToTry(all, tried)) {
      try {
        const next = await ask(id)
        if (note(next)) { c = next; break }
      } catch { /* lệnh này không mở được: bỏ qua, thử lệnh khác */ }
    }
  }
  return { ctx: c, blocked: { ...known } }
}

/**
 * Form nhập số của lệnh + SKU đang chọn. Mỗi SKU 1 form (key theo SKU + loại sắt chọn sẵn) nên đổi SKU / bấm dòng khác của
 * "Việc của máy" thì số nhập về trống.
 */
function EntryForms({ ctx, pi, orderId, worker, onSend, onPalletSaved, onPickOrder, pickedMaterialId, onReceiveNow, showLenh }: {
  /** Lưu Sơn xong pallet (mảnh có đan) xong: dòng thông báo + tải lại. */
  onPalletSaved: (text: string, tone: 'ok' | 'warn') => void
  /** Chỉ có 1 lệnh (không có ô chọn lệnh): ghi tên lệnh ngay trên sản phẩm. */
  showLenh: boolean
  ctx: BeScanContext; pi: BeScanPi; orderId: string | null; worker: BeEntryWorker
  onSend: (payload: ScanReportInput, summary: string) => Promise<boolean>
  onPickOrder: (id: string) => void
  /** Loại sắt của dòng "Việc của máy" vừa bấm (máy cắt) - form đoạn chọn sẵn. */
  pickedMaterialId: string | null
  onReceiveNow: (steelIssueId: string) => void
}) {
  const w = ctx.workstation
  const lenhOf = useLenhCodeLookup([pi.code])
  const order = pickDefaultOrder(pi.orders, orderId)
  const base = (o: NonNullable<typeof order>) => ({ productionInvoiceId: pi.productionInvoiceId, productionOrderId: o.productionOrderId })
  const context = order
    ? buildConfirmation({ workerName: worker.fullName, workstationName: w.name, lsxCode: lenhOf(pi.code), skuCode: order.sku }).context
    : ''
  return (
    <>
      {showLenh && <div style={hint}>Lệnh <b style={{ color: 'var(--text)' }}>{lenhOf(pi.code)}</b></div>}
      <EntrySkuPicker orders={pi.orders} value={order?.productionOrderId ?? null} onChange={onPickOrder} />
      {order?.cutContinued && (
        <Banner tone="info">Sản phẩm này đã huỷ - quản lý cho cắt tiếp phần sắt đã nhận. Chỉ nhập trong số &quot;còn báo được&quot; bên dưới.</Banner>
      )}
      {order && (w.kind === 'PIECE' ? (
        <EntryPieceForm key={order.productionOrderId} items={pi.piecePlans?.[order.productionOrderId]?.items ?? []}
          context={context} stageLabel={STAGE_LABEL[w.stage].toLowerCase()} workerName={worker.fullName}
          blockReason={entryBlockReason(order)}
          palletSlot={w.stage === 'SON' ? (p) => (
            <EntryPalletPanel key={`${order.productionOrderId}:${p.pieceId}`} workstationId={w.id} orderId={order.productionOrderId}
              pieceId={p.pieceId} pieceName={p.pieceName} workerId={worker.id} workerName={worker.fullName} context={context}
              onSaved={onPalletSaved} />
          ) : undefined}
          onSubmit={(pieceId, qty, summary) => onSend({ ...base(order), pieceId, qty }, summary)} />
      ) : (
        <EntrySegmentForm key={`${order.productionOrderId}:${pickedMaterialId ?? ''}`}
          materials={(pi.materials ?? []) as BeEntryScanMaterial[]}
          orderId={order.productionOrderId} initialMaterialId={pickedMaterialId} workerName={worker.fullName}
          blockReason={entryBlockReason(order)}
          kindLabel={w.kind === 'CUT' ? 'Cắt' : STEP_LABEL[w.processStep ?? ''] ?? 'Làm'} context={context}
          onReceiveNow={onReceiveNow}
          onSubmit={(materialId, segments, summary) => onSend({ ...base(order), materialId, segments }, summary)} />
      ))}
    </>
  )
}

export default function MachineEntry({ workstation, worker, sel, onPickPi, onPickOrder, onSaved, onReceiveNow }: {
  workstation: BeEntryWorkstation
  worker: BeEntryWorker
  sel: EntrySelection
  onPickPi: (id: string) => void
  onPickOrder: (id: string) => void
  /** Gọi sau mỗi lần lưu thành công (làm mới "Lần nhập gần đây"). */
  onSaved: () => void
  /** "Nhận ngay" ở câu loại sắt chưa nhận: mở mục Nhận sắt, chọn sẵn lô. */
  onReceiveNow: (steelIssueId: string) => void
}) {
  const reqPi = sel.productionInvoiceId
  const livePi = useRef<string | null>(null)
  const known = useRef<Record<string, string>>({})
  const { paused, ready } = usePausedPis()
  const { data, error: loadErr, loading, reload } = useEntryLoad<Loaded>(
    ready ? `${workstation.id}|${worker.id}|${reqPi ?? ''}` : null,
    (afterSave) => loadContext(workstation.id, worker.id, afterSave ? (livePi.current ?? reqPi) : reqPi, afterSave, known.current, paused),
  )
  const ctx = data?.ctx ?? null
  useEffect(() => { livePi.current = ctx?.pi?.productionInvoiceId ?? null }, [ctx])

  const [flash, setFlash] = useState<Flash | null>(null)
  const flashRef = useRef<HTMLDivElement>(null)
  // "Việc của máy": loại sắt của dòng vừa bấm. Đổi lệnh bằng ô chọn lệnh thì bỏ chọn sẵn (form tự chọn như cũ).
  const [pickedMaterialId, setPickedMaterialId] = useState<string | null>(null)
  const pickRow = (piId: string, materialId: string) => {
    setPickedMaterialId(materialId)
    onPickPi(piId)
  }
  const pickPi = (piId: string) => {
    setPickedMaterialId(null)
    onPickPi(piId)
  }
  const retryKey = useRetrySafeKey()
  useEffect(() => { flashRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }) }, [flash])

  const send = async (payload: ScanReportInput, summary: string): Promise<boolean> => {
    setFlash(null)
    const body: EntryReportInput = { ...payload, workerId: worker.id }
    try {
      // Khoá gắn với máy + công nhân + nội dung: bấm lại sau lỗi mạng giữ khoá cũ (không cộng 2 lần); nhập lần mới thì khoá mới.
      await postEntryReport(workstation.id, body, retryKey.take({ workstationId: workstation.id, ...body }))
      retryKey.settle()
      setFlash({ tone: 'ok', text: savedText(summary, worker.fullName, hhmm()) })
      onSaved()
      await reload(true)
      return true
    } catch (e) {
      retryKey.settle(e)
      const info = describeError(e, true)
      setFlash({ tone: info.tone, text: info.text, alert: true })
      // Máy chủ chặn (4xx, vd vượt số còn báo được): tải lại để "còn báo được" đúng; số đã nhập vẫn còn trong form.
      if (e instanceof ApiError && e.statusCode >= 400 && e.statusCode < 500) void reload(true)
      return false
    }
  }

  const palletSaved = (text: string, tone: 'ok' | 'warn') => {
    setFlash({ tone, text: `${text} · ${hhmm()}` })
    onSaved()
    void reload(true)
  }

  if (loadErr) return <Banner tone="err">{loadErr}</Banner>
  if (loading || !data || !ctx) return <div style={loadingText}>Đang tải…</div>
  const w = ctx.workstation
  const blockedAll: Record<string, string> = { ...data.blocked }
  for (const p of pickablePis(ctx)) if (isPiPaused(paused, p.productionInvoiceId, p.code)) blockedAll[p.productionInvoiceId] = PAUSED_LABEL
  const pickable = pickablePis(ctx)
  const rows = w.kind === 'CUT' ? (ctx.machineWork?.rows ?? []) : []
  // Máy cắt: mọi lệnh làm được đã có dòng "Việc của máy" chưa xong -> bấm dòng là chọn lệnh, khỏi hiện thêm ô chọn lệnh.
  const covered = rows.length > 0 && pisCoveredByRows(pickable, new Set(rows.filter((r) => !isRowDone(r)).map((r) => r.productionInvoiceId)))
  return (
    <div style={column(14)}>
      {flash && (
        <div ref={flashRef} style={{ scrollMarginTop: 120 }}>
          <Banner tone={flash.tone} alert={flash.alert}>{flash.text}</Banner>
        </div>
      )}
      {w.kind === 'CUT' && ctx.machineWork && (
        <EntryMachineWork work={ctx.machineWork} selectedPiId={ctx.pi?.productionInvoiceId ?? null}
          pickedMaterialId={pickedMaterialId} paused={paused} onPick={pickRow} />
      )}
      {!covered && (pickable.length > 1 || (pickable.length === 1 && !ctx.pi)) && (
        <EntryPiPicker ctx={ctx} selectedPi={ctx.pi?.productionInvoiceId ?? null} blocked={blockedAll} onSelect={pickPi} />
      )}
      {ctx.pi
        ? <EntryForms ctx={ctx} pi={ctx.pi} orderId={sel.productionOrderId} worker={worker} onSend={send} onPalletSaved={palletSaved}
            onPickOrder={onPickOrder} pickedMaterialId={pickedMaterialId} onReceiveNow={onReceiveNow}
            showLenh={covered || pickable.length <= 1} />
        : hasPickablePi(ctx)
          ? <div style={hintFaint}>Chọn lệnh để nhập.</div>
          : <Banner tone="info">{noPiText(w.stage)}</Banner>}
    </div>
  )
}
