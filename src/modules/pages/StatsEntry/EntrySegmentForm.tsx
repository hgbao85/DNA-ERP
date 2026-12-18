'use client'

/**
 * Nhập số đoạn theo từng cỡ của loại sắt đã chọn (tổ Phôi, máy cắt / công đoạn phụ) - bản của màn Nhập sản lượng.
 * Khác form của màn quét: nút lưu ghi "Lưu cho <công nhân>"; loại sắt chưa nhận có câu theo trạng thái kho (chưa xuất / chờ
 * nhận) và nút "Nhận ngay" khi đã có lô chờ nhận.
 */

import { useMemo, useState } from 'react'
import type { BeEntryScanMaterial } from '../../../services/floor-entry-api'
import {
  anySegmentOverMax, digits, fmtMm, materialsForSku, segmentAction, segmentConfirmRows, segmentLeft, segmentLeftText, segmentLines,
  segmentMaxNow, segmentPlanText, segmentSummary, splitByReceived, type ScanMaterial,
} from '../Floor/scan/scanModel'
import { ActionBar, Banner, ConfirmSheet } from '../Floor/scan/ScanParts'
import { btn, cardFlush, chip, chipRow, divider, hint, label, numInput } from '../Floor/scan/scanUi'
import { steelBlock, steelWaitingLine, withBlockReason, withSaveName } from './entryFlowModel'

function LeftText({ s, kind }: { s: ScanMaterial['segments'][number]; kind: string }) {
  const left = segmentLeft(s)
  const strong = { fontSize: 16 } as const
  const plan = segmentPlanText(s)
  return (
    <div style={hint}>
      Đã {kind.toLowerCase()} {s.done}/{s.required}
      {plan && <> · {plan}</>}
      {left.kind === 'left' && <> · <b style={{ ...strong, color: 'var(--text)' }}>{segmentLeftText(s)}</b></>}
      {left.kind === 'none' && <> · <b style={{ ...strong, color: 'var(--amber)' }}>{segmentLeftText(s)}</b></>}
      {left.kind === 'done' && <> · <b style={{ ...strong, color: 'var(--green)' }}><span aria-hidden>✓ </span>{segmentLeftText(s)}</b></>}
    </div>
  )
}

function SegmentRows({ segments, kind, qty, blocked, onQty }: {
  segments: ScanMaterial['segments']; kind: string; qty: Record<string, string>; blocked: boolean
  onQty: (segmentSpecId: string, value: string) => void
}) {
  return (
    <div style={cardFlush}>
      {segments.map((s, i) => (
        <div key={s.segmentSpecId} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 16px', ...divider(i) }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 20, fontWeight: 700 }}>{fmtMm(s.cutLengthMm)} mm</div>
            <LeftText s={s} kind={kind} />
            {Number(qty[s.segmentSpecId] || 0) > segmentMaxNow(s) && (
              <div role="alert" style={{ fontSize: 14, fontWeight: 600, color: 'var(--red)' }}>
                Chỉ còn báo được {segmentMaxNow(s)} đoạn. Sửa lại số.
              </div>
            )}
          </div>
          <input aria-label={`Số đoạn ${s.cutLengthMm}mm`} inputMode="numeric" disabled={blocked}
            value={qty[s.segmentSpecId] ?? ''} placeholder="0" style={numInput}
            onChange={(e) => onQty(s.segmentSpecId, digits(e.target.value))} />
        </div>
      ))}
    </div>
  )
}

/** Chọn loại sắt đã nhận; loại chưa nhận gom vào 1 dòng bấm mở. */
function MaterialChooser({ usable, waiting, current, onPick }: {
  usable: ScanMaterial[]; waiting: BeEntryScanMaterial[]; current: ScanMaterial; onPick: (id: string) => void
}) {
  const [showWaiting, setShowWaiting] = useState(false)
  return (
    <>
      {usable.length > 1 ? (
        <div>
          <div style={label}>Loại sắt</div>
          <div style={chipRow}>
            {usable.map((m) => (
              <button key={m.materialId} type="button" aria-pressed={m.materialId === current.materialId}
                style={chip(m.materialId === current.materialId)} onClick={() => onPick(m.materialId)}>
                {m.materialName}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div style={hint}>Loại sắt <b style={{ fontSize: 16, color: 'var(--text)' }}>{current.materialName}</b></div>
      )}
      {waiting.length > 0 && (
        <div>
          <button type="button" aria-expanded={showWaiting} onClick={() => setShowWaiting((v) => !v)}
            style={{ ...chip(false), fontSize: 14, color: 'var(--floor-hint)' }}>
            {waiting.length} loại sắt chưa nhận <span aria-hidden>{showWaiting ? '▴' : '▾'}</span>
          </button>
          {showWaiting && (
            <div style={{ ...hint, marginTop: 8 }}>
              {waiting.map((m) => <div key={m.materialId}>{steelWaitingLine(m)}</div>)}
            </div>
          )}
        </div>
      )}
    </>
  )
}

export default function EntrySegmentForm({ materials, orderId, kindLabel, context, workerName, onSubmit, onReceiveNow, initialMaterialId, blockReason = null }: {
  materials: BeEntryScanMaterial[]; orderId: string; kindLabel: string
  /** Sản phẩm không chạy (tạm dừng / chưa Bắt đầu / đã Kết thúc): khoá ô nhập và nút lưu, ghi lý do cạnh nút. */
  blockReason?: string | null
  /** Loại sắt chọn sẵn (bấm 1 dòng "Việc của máy"); không có trong sản phẩm này thì bỏ qua. */
  initialMaterialId?: string | null
  context: string
  workerName: string
  onSubmit: (materialId: string, segments: { segmentSpecId: string; qty: number }[], summary: string) => Promise<boolean>
  /** Bấm "Nhận ngay": chuyển sang mục Nhận sắt, chọn sẵn lô. */
  onReceiveNow: (steelIssueId: string) => void
}) {
  const forSku = useMemo(() => materialsForSku(materials, orderId), [materials, orderId])
  const [materialId, setMaterialId] = useState<string | null>(initialMaterialId ?? null)
  const [qty, setQty] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const { needsReceived, usable, waiting } = splitByReceived(forSku, kindLabel)
  const current = usable.find((m) => m.materialId === materialId) ?? usable[0] ?? forSku[0] ?? null

  if (!current) return <Banner tone="info">Sản phẩm này không có đoạn nào cần {kindLabel.toLowerCase()}.</Banner>

  // `materialsForSku` giữ nguyên các trường thêm của BE (receiveState, toReceiveIssueIds) vì chép bằng `...m`.
  const extra = (m: ScanMaterial) => m as BeEntryScanMaterial
  const lines = segmentLines(current.segments, qty)
  const total = lines.reduce((t, x) => t + x.n, 0)
  const blocked = needsReceived && !current.hasReceivedSteel
  const block = blocked ? steelBlock(extra(current)) : null
  const confirmRows = segmentConfirmRows(lines)
  const over = anySegmentOverMax(lines)
  const skuBlocked = !!blockReason

  const submit = async () => {
    if (!lines.length || blocked || over || skuBlocked) return
    setBusy(true)
    const segments = lines.map((x) => ({ segmentSpecId: x.s.segmentSpecId, qty: x.n }))
    const ok = await onSubmit(current.materialId, segments, segmentSummary(lines))
    setBusy(false)
    setConfirming(false)
    if (ok) setQty({})
  }

  return (
    <>
      <MaterialChooser usable={usable} waiting={waiting.map(extra)} current={current}
        onPick={(id) => { setMaterialId(id); setQty({}) }} />
      {block && <Banner tone="warn">{block.text}</Banner>}
      {block?.receiveIssueId && (
        <button type="button" onClick={() => onReceiveNow(block.receiveIssueId as string)} style={btn(true)}>Nhận ngay</button>
      )}
      <SegmentRows segments={current.segments} kind={kindLabel} qty={qty} blocked={blocked || skuBlocked}
        onQty={(id, v) => setQty((q) => ({ ...q, [id]: v }))} />
      <ActionBar action={withBlockReason(withSaveName(segmentAction({ busy, total, blocked, over }), workerName), blockReason)}
        onClick={() => { if (lines.length && !blocked && !over && !skuBlocked) setConfirming(true) }} />
      {confirming && (
        <ConfirmSheet
          title={`Xác nhận báo ${kindLabel.toLowerCase()}`}
          context={`${current.materialName} · ${context}`}
          rows={confirmRows}
          total={`Tổng ${total} đoạn`}
          confirmLabel={`Đúng, lưu ${total} đoạn`}
          busy={busy}
          onConfirm={() => void submit()}
          onCancel={() => setConfirming(false)}
        />
      )}
    </>
  )
}
