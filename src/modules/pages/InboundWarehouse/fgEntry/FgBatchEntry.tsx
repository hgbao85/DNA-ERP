'use client'
/**
 * "Nhập nhiều mảnh một lần" của màn Chuyền kiểm (09/12/2026): mỗi mảnh còn kiểm được có 1 ô số đạt, chọn công nhân 1 lần,
 * 1 nút "Lưu cho <tên>". Gửi tuần tự từng mảnh, báo kết quả từng dòng. Hộp "Kiểm" từng mảnh (ghi lỗi, ảnh lỗi) giữ nguyên ở bảng.
 */
import { useMemo, useState } from 'react'
import * as api from '../../../../services/api'
import type { BeTransferCheckPiece } from '../../../../services/transfer-check-api'
import type { Sku } from '../../../../types/sku'
import { FgWorkerPicker, useFgWorkers } from './FgEntryParts'
import { fgWorkerIdToSend } from './fgEntryModel'
import { newUuid } from '../../../../services/core/uuid'
import {
  batchablePieces, batchBlockReason, batchSaveLabel, buildBatchPlan, clearSavedInputs, resolveUnknown, runBatch, summarizeBatch,
  type LineResult,
} from './fgBatchModel'

const inp: React.CSSProperties = { width: 84, padding: '7px 8px', border: '1px solid var(--border)', borderRadius: 8, fontSize: 14, background: 'var(--surface)', color: 'var(--text)', boxSizing: 'border-box', textAlign: 'right' }

export default function FgBatchEntry({ sku, itemRef, pieces, onSaved }: {
  sku: Sku
  itemRef: { productionInvoiceId: string; itemId: string } | null | undefined
  pieces: readonly BeTransferCheckPiece[]
  onSaved: () => void | Promise<void>
}) {
  const [open, setOpen] = useState(false)
  const [inputs, setInputs] = useState<Record<string, string>>({})
  const [workerId, setWorkerId] = useState('')
  const [saving, setSaving] = useState(false)
  const [results, setResults] = useState<LineResult[]>([])
  const fg = useFgWorkers(itemRef, 'TRANSFER_CHECK', open)

  const rows = useMemo(() => batchablePieces(pieces), [pieces])
  const plan = useMemo(() => buildBatchPlan(rows, inputs), [rows, inputs])
  const workerName = fg.workers.find((w) => w.id === workerId)?.name ?? ''
  const block = batchBlockReason(plan, fg.mode, 'TRANSFER_CHECK', fg.workers.length, workerId)
  const resultOf = (id: string) => results.find((r) => r.pieceId === id)

  if (rows.length === 0 && results.length === 0) return null

  const save = async () => {
    if (block || saving) return
    const sendWorker = fgWorkerIdToSend(fg.mode, workerId)
    setSaving(true)
    setResults([])
    try {
      const before = Object.fromEntries(pieces.map((p) => [p.pieceId, p.checkedQty]))
      let res = await runBatch(plan.toSend, async (line) => {
        const body = { pieceId: line.pieceId, checkedQty: line.qty, workerId: sendWorker }
        // BE không chống trùng theo khoá: khoá mới mỗi lần, lỗi mạng / 5xx thì KHÔNG bấm lại ngay (xem resolveUnknown).
        await api.recordTransferCheck(sku, body, newUuid())
      })
      if (res.some((r) => r.status === 'unknown')) {
        try {
          const fresh = await api.getTransferCheckPieces(sku)
          res = resolveUnknown(res, before, Object.fromEntries(fresh.map((p) => [p.pieceId, p.checkedQty])))
        } catch {
          // không tải lại được: giữ "chưa rõ", giữ số trong ô
        }
      }
      setResults(res)
      setInputs((cur) => clearSavedInputs(cur, res))
      await onSaved()
    } finally {
      setSaving(false)
    }
  }

  const summary = results.length > 0 ? summarizeBatch(results) : null

  return (
    <div style={{ marginBottom: 14 }}>
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open}
        style={{ padding: '8px 14px', fontSize: 13, fontWeight: 600, border: '1px solid var(--border)', borderRadius: 8, background: 'var(--surface2)', color: 'var(--text)', cursor: 'pointer' }}>
        {open ? 'Đóng nhập nhiều mảnh' : 'Nhập nhiều mảnh một lần'}
      </button>
      {open && (
        <div style={{ marginTop: 10, background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, padding: '14px 14px 12px' }}>
          <div style={{ fontSize: 12, color: 'var(--text3)', marginBottom: 10 }}>
            Gõ số đạt cho từng mảnh, bỏ trống mảnh nào chưa kiểm. Mảnh có lỗi cần ghi thì bấm “Kiểm” ở bảng.
          </div>
          <FgWorkerPicker kind="TRANSFER_CHECK" mode={fg.mode} workers={fg.workers} workerId={workerId} onChange={setWorkerId} />
          {rows.map((p) => {
            const line = plan.lines.find((l) => l.pieceId === p.pieceId)
            const r = resultOf(p.pieceId)
            return (
              <div key={p.pieceId} style={{ padding: '7px 0', borderTop: '1px solid var(--border)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 13, fontWeight: 600, overflowWrap: 'anywhere' }}>{p.pieceName}</div>
                    <div style={{ fontSize: 11, color: 'var(--text3)' }}>còn kiểm được {p.remaining}</div>
                  </div>
                  <input type="number" inputMode="numeric" min={0} max={p.remaining} value={inputs[p.pieceId] ?? ''}
                    onChange={(e) => setInputs((cur) => ({ ...cur, [p.pieceId]: e.target.value }))}
                    aria-label={`Số đạt - ${p.pieceName}`} placeholder="Số đạt" disabled={saving}
                    style={{ ...inp, borderColor: line?.error ? 'var(--fg-dc2626)' : undefined }} />
                </div>
                {line?.error && <div style={{ color: 'var(--fg-dc2626)', fontSize: 12, marginTop: 3 }}>{line.error}</div>}
                {r && (
                  <div role={r.status === 'error' ? 'alert' : 'status'}
                    style={{ fontSize: 12, marginTop: 3, color: r.status === 'ok' ? 'var(--fg-16a34a)' : r.status === 'unknown' ? 'var(--fg-d97706)' : 'var(--fg-c62828)' }}>
                    {r.status === 'ok' ? `Đã lưu ${r.qty} mảnh` : r.message}
                  </div>
                )}
              </div>
            )
          })}
          {/* Dòng đã lưu xong và không còn trong bảng (kiểm hết) vẫn hiện kết quả. */}
          {results.filter((r) => !rows.some((p) => p.pieceId === r.pieceId)).map((r) => (
            <div key={r.pieceId} role="status" style={{ padding: '7px 0', borderTop: '1px solid var(--border)', fontSize: 12, color: r.status === 'ok' ? 'var(--fg-16a34a)' : 'var(--fg-c62828)' }}>
              {r.pieceName}: {r.status === 'ok' ? `Đã lưu ${r.qty} mảnh` : r.message}
            </div>
          ))}
          {summary && (
            <div role="status" style={{ marginTop: 8, fontSize: 13, fontWeight: 600, color: summary.failed ? 'var(--fg-c62828)' : 'var(--fg-16a34a)' }}>{summary.text}</div>
          )}
          {block && plan.lines.length > 0 && <div style={{ color: 'var(--text3)', fontSize: 12, marginTop: 8 }}>{block}</div>}
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 10 }}>
            <button type="button" onClick={() => { void save() }} disabled={!!block || saving}
              style={{ padding: '9px 18px', fontSize: 13, fontWeight: 600, border: 'none', borderRadius: 8, maxWidth: '100%', overflowWrap: 'anywhere', background: !block && !saving ? 'var(--module-accent-solid, var(--bg-2563eb))' : 'var(--surface2)', color: !block && !saving ? '#fff' : 'var(--text3)', cursor: !block && !saving ? 'pointer' : 'not-allowed' }}>
              {batchSaveLabel(fg.mode, workerName, saving)}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
