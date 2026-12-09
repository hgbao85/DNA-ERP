'use client'

/**
 * "Nhập theo máy" của màn Nhập sản lượng: sau khi đã chọn xưởng, tổ, máy, công nhân thì chọn lệnh -> sản phẩm -> nhập số.
 * Dùng lại nguyên bộ chọn lệnh / SKU và 2 form nhập số (đoạn theo cỡ, mảnh) của màn quét công nhân; chỉ khác lời gọi:
 * theo id máy + có công nhân đã làm. Lưu xong giữ nguyên lệnh / SKU / loại sắt / mảnh, chỉ ô số về trống (AC35).
 */

import { useEffect, useRef, useState } from 'react'
import { useLenhCodeLookup } from '../../../components/LenhCode'
import { useRetrySafeKey } from '../../../hooks/useRetrySafeKey'
import { ApiError } from '../../../services/core/apiError'
import type { BeScanContext, BeScanPi, ScanReportInput } from '../../../services/floor-api'
import {
  getEntryContext, postEntryReport, type BeEntryWorker, type BeEntryWorkstation, type EntryReportInput,
} from '../../../services/floor-entry-api'
import { describeError, hhmm } from '../Floor/floorUi'
import MachineWork from '../Floor/scan/MachineWork'
import { PiPicker, SkuPicker } from '../Floor/scan/Pickers'
import PieceForm from '../Floor/scan/PieceForm'
import SegmentForm from '../Floor/scan/SegmentForm'
import {
  defaultScanOrder, hasPickablePi, noPiText, orderReportable, reportTitle, soleStagePi, STAGE_LABEL, STEP_LABEL, workstationSubtitle,
} from '../Floor/scan/scanModel'
import { Banner } from '../Floor/scan/ScanParts'
import { column, hint, hintFaint, loadingText } from '../Floor/scan/scanUi'
import { buildConfirmation, savedText, type EntrySelection } from './statsEntryModel'
import { useEntryLoad } from './useEntryLoad'

type Flash = { tone: 'ok' | 'err' | 'warn'; text: string; alert?: boolean }

/**
 * Tải ngữ cảnh máy. Cùng cách màn quét: sau khi lưu, hỏi lại KHÔNG kèm lệnh trước (lệnh vừa báo đủ số có thể đã ẩn, kèm lệnh
 * BE trả 409), rồi mới kèm lệnh nếu vẫn còn trong danh sách; lệnh đang chọn bị từ chối (4xx) thì tải lại không kèm lệnh;
 * Hàn / Sơn chỉ có 1 lệnh làm được thì chọn sẵn.
 */
async function loadContext(workstationId: string, workerId: string, piId: string | null, afterSave: boolean): Promise<BeScanContext> {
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
  return c
}

/**
 * Form nhập số của lệnh + SKU đang chọn. Mỗi SKU 1 form (key theo SKU + loại sắt chọn sẵn) nên đổi SKU / bấm dòng khác của
 * "Việc của máy" thì số nhập về trống.
 */
function EntryForms({ ctx, pi, orderId, worker, onSend, onPickOrder, pickedMaterialId }: {
  ctx: BeScanContext; pi: BeScanPi; orderId: string | null; worker: BeEntryWorker
  onSend: (payload: ScanReportInput, summary: string) => Promise<boolean>
  onPickOrder: (id: string) => void
  /** Loại sắt của dòng "Việc của máy" vừa bấm (máy cắt) - form đoạn chọn sẵn. */
  pickedMaterialId: string | null
}) {
  const w = ctx.workstation
  const lenhOf = useLenhCodeLookup([pi.code])
  const order = defaultScanOrder(pi.orders, orderId)
  const base = (o: NonNullable<typeof order>) => ({ productionInvoiceId: pi.productionInvoiceId, productionOrderId: o.productionOrderId })
  const context = order
    ? buildConfirmation({ workerName: worker.fullName, workstationName: w.name, lsxCode: lenhOf(pi.code), skuCode: order.sku }).context
    : ''
  return (
    <>
      <SkuPicker orders={pi.orders} value={order?.productionOrderId ?? null} onChange={onPickOrder} />
      {order && !orderReportable(order) && (
        <Banner tone="warn">Sản phẩm này quản lý chưa cho làm (hoặc đang tạm dừng). Chưa nhập được.</Banner>
      )}
      {order?.cutContinued && (
        <Banner tone="info">Sản phẩm này đã huỷ - quản lý cho cắt tiếp phần sắt đã nhận. Chỉ nhập trong số &quot;còn báo được&quot; bên dưới.</Banner>
      )}
      {order && (w.kind === 'PIECE' ? (
        <PieceForm key={order.productionOrderId} items={pi.piecePlans?.[order.productionOrderId]?.items ?? []}
          context={context} stageLabel={STAGE_LABEL[w.stage].toLowerCase()}
          onSubmit={(pieceId, qty, summary) => onSend({ ...base(order), pieceId, qty }, summary)} />
      ) : (
        <SegmentForm key={`${order.productionOrderId}:${pickedMaterialId ?? ''}`} materials={pi.materials ?? []}
          orderId={order.productionOrderId} initialMaterialId={pickedMaterialId}
          kindLabel={w.kind === 'CUT' ? 'Cắt' : STEP_LABEL[w.processStep ?? ''] ?? 'Làm'} context={context}
          onSubmit={(materialId, segments, summary) => onSend({ ...base(order), materialId, segments }, summary)} />
      ))}
    </>
  )
}

export default function MachineEntry({ workstation, worker, sel, onPickPi, onPickOrder, onSaved }: {
  workstation: BeEntryWorkstation
  worker: BeEntryWorker
  sel: EntrySelection
  onPickPi: (id: string) => void
  onPickOrder: (id: string) => void
  /** Gọi sau mỗi lần lưu thành công (làm mới "Lần nhập gần đây"). */
  onSaved: () => void
}) {
  const reqPi = sel.productionInvoiceId
  const livePi = useRef<string | null>(null)
  const { data: ctx, error: loadErr, loading, reload } = useEntryLoad<BeScanContext>(
    `${workstation.id}|${worker.id}|${reqPi ?? ''}`,
    (afterSave) => loadContext(workstation.id, worker.id, afterSave ? (livePi.current ?? reqPi) : reqPi, afterSave),
  )
  useEffect(() => { livePi.current = ctx?.pi?.productionInvoiceId ?? null }, [ctx])

  const [flash, setFlash] = useState<Flash | null>(null)
  const flashRef = useRef<HTMLDivElement>(null)
  // "Việc của máy" (09/12): loại sắt của dòng vừa bấm. Đổi lệnh bằng ô chọn lệnh thì bỏ chọn sẵn (form tự chọn như cũ).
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

  if (loadErr) return <Banner tone="err">{loadErr}</Banner>
  if (loading || !ctx) return <div style={loadingText}>Đang tải…</div>
  const w = ctx.workstation
  return (
    <div style={column(16)}>
      <div>
        <h3 style={{ fontSize: 18, fontWeight: 700, margin: 0 }}>{reportTitle(w)}</h3>
        <div style={hint}>{workstationSubtitle(w)}</div>
        <div style={hint}>Nhập cho <b style={{ color: 'var(--text)' }}>{worker.fullName}</b></div>
      </div>
      {flash && (
        <div ref={flashRef} style={{ scrollMarginTop: 120 }}>
          <Banner tone={flash.tone} alert={flash.alert}>{flash.text}</Banner>
        </div>
      )}
      {/* Máy cắt: kế hoạch QLSX chia cho máy (thứ tự cắt, còn bao nhiêu cây). Bấm 1 dòng -> chọn sẵn lệnh + loại sắt. */}
      {w.kind === 'CUT' && ctx.machineWork && (
        <MachineWork work={ctx.machineWork} selectedPiId={ctx.pi?.productionInvoiceId ?? null} onPick={pickRow}
          pickText="Nhập cho lệnh này" pickedText="Đang nhập lệnh này · nhập số ở dưới" />
      )}
      <PiPicker ctx={ctx} selectedPi={ctx.pi?.productionInvoiceId ?? null} onSelect={pickPi} />
      {ctx.pi
        ? <EntryForms ctx={ctx} pi={ctx.pi} orderId={sel.productionOrderId} worker={worker} onSend={send}
            onPickOrder={onPickOrder} pickedMaterialId={pickedMaterialId} />
        : hasPickablePi(ctx)
          ? <div style={hintFaint}>Chọn lệnh để nhập.</div>
          : <Banner tone="info">{noPiText(w.stage)}</Banner>}
    </div>
  )
}
