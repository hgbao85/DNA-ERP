'use client'

/**
 * Rà soát 18/12/2026 (C1): mảnh có đan ở tổ Sơn chỉ báo qua pallet, nhưng từ 09/12 công nhân không tự quét pallet được nữa (mọi xưởng
 * đã chuyển sang thống kê nhập). Người thống kê chọn pallet Chờ sơn của đúng lệnh + mảnh rồi bấm "Sơn xong" (hoặc "Báo thiếu") thay
 * công nhân đã chọn. BE giữ mọi chặn của báo Sơn (kế hoạch, hàng đã nhận) và đánh dấu pallet trong cùng lần ghi.
 */
import { useCallback, useEffect, useState } from 'react'
import { useRetrySafeKey } from '../../../hooks/useRetrySafeKey'
import { listEntryPallets, postEntryPalletPaint, type BeEntryPallet } from '../../../services/floor-entry-api'
import { canReportShort, checkShort, qtyDigits, SINGLE_PIECE_HINT } from '../InboundWarehouse/palletModel'
import { errText } from '../Floor/scan/scanModel'
import { Banner, ConfirmSheet } from '../Floor/scan/ScanParts'
import { btn, card, cardFlush, column, divider, hint, label, loadingText, numInput } from '../Floor/scan/scanUi'

type Confirm = { pallet: BeEntryPallet; qty?: number; shortReason?: string; value: string }

export default function EntryPalletPanel({ workstationId, orderId, pieceId, pieceName, workerId, workerName, context, onSaved }: {
  workstationId: string
  orderId: string
  pieceId: string
  pieceName: string
  workerId: string
  workerName: string
  context: string
  /** Lưu xong: báo màn cha (dòng thông báo + tải lại số "còn báo được"). */
  onSaved: (text: string, tone: 'ok' | 'warn') => void
}) {
  const [pallets, setPallets] = useState<BeEntryPallet[] | null>(null)
  const [loadErr, setLoadErr] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [shortId, setShortId] = useState<string | null>(null)
  const [qty, setQty] = useState('')
  const [reason, setReason] = useState('')
  const [confirm, setConfirm] = useState<Confirm | null>(null)
  const retryKey = useRetrySafeKey()

  const load = useCallback(async () => {
    try {
      setPallets(await listEntryPallets(workstationId, orderId, pieceId))
      setLoadErr(null)
    } catch (e) { setLoadErr(errText(e)) }
  }, [workstationId, orderId, pieceId])
  // Tải danh sách pallet khi đổi lệnh / mảnh - setState chỉ xảy ra sau khi request trả về.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load() }, [load])

  const submit = async (c: Confirm) => {
    setBusy(true); setErr(null)
    const body = { workerId, ...(c.qty != null ? { qty: c.qty, shortReason: c.shortReason } : {}) }
    try {
      const out = await postEntryPalletPaint(workstationId, c.pallet.palletId, body,
        retryKey.take({ workstationId, palletId: c.pallet.palletId, ...body }))
      retryKey.settle()
      const n = c.qty ?? c.pallet.qty
      onSaved(
        out.short
          ? `Đã báo thiếu cho ${workerName}: sơn xong ${n} / ${c.pallet.qty} ${pieceName} pallet ${c.pallet.code}. Quản lý và kho Sơn đã được báo.`
          : `Đã lưu Sơn xong ${n} ${pieceName} pallet ${c.pallet.code} cho ${workerName}`,
        out.short ? 'warn' : 'ok',
      )
      setShortId(null); setQty(''); setReason('')
    } catch (e) {
      retryKey.settle(e)
      setErr(errText(e))
    } finally {
      setBusy(false)
      setConfirm(null)
      void load()
    }
  }

  if (loadErr) return <Banner tone="err">{loadErr}</Banner>
  if (!pallets) return <div style={loadingText}>Đang tải pallet…</div>
  if (!pallets.length) {
    return <Banner tone="info">Mảnh có đan báo Sơn theo pallet. Chưa có pallet Chờ sơn của {pieceName} - báo thủ kho Sơn xếp pallet.</Banner>
  }
  const shortPallet = pallets.find((p) => p.palletId === shortId) ?? null
  const shortCheck = shortPallet ? checkShort(shortPallet.qty, qty, reason) : null
  return (
    <div style={column(12)}>
      <div style={hint}>Mảnh có đan báo Sơn theo pallet: chọn pallet đã sơn xong.</div>
      {err && <Banner tone="err" alert>{err}</Banner>}
      <div style={cardFlush}>
        {pallets.map((p, i) => (
          <div key={p.palletId} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '12px 16px', ...divider(i) }}>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 18, fontWeight: 600 }}>Pallet {p.code}</div>
              <div style={hint}>{p.qty} {pieceName} chờ sơn</div>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" disabled={busy} style={{ ...btn(true, busy), width: 'auto' }}
                onClick={() => setConfirm({ pallet: p, value: `${p.qty} mảnh` })}>
                Sơn xong
              </button>
              <button type="button" disabled={busy || !canReportShort(p.qty)} title={canReportShort(p.qty) ? undefined : SINGLE_PIECE_HINT}
                style={{ ...btn(false, busy || !canReportShort(p.qty)), width: 'auto' }}
                onClick={() => { setShortId(p.palletId); setQty(''); setReason(''); setErr(null) }}>
                Báo thiếu
              </button>
            </div>
          </div>
        ))}
      </div>

      {shortPallet && shortCheck && (
        <div style={{ ...card, ...column(12) }}>
          <div style={label}>Báo thiếu pallet {shortPallet.code} - số mảnh đã sơn xong (trên pallet có {shortPallet.qty})</div>
          <input inputMode="numeric" pattern="[0-9]*" aria-label="Số mảnh sơn xong" value={qty}
            onChange={(e) => setQty(qtyDigits(e.target.value))} style={{ ...numInput, width: 120 }} />
          <div style={label}>Lý do thiếu (bắt buộc)</div>
          <textarea aria-label="Lý do thiếu" value={reason} maxLength={300} rows={3} onChange={(e) => setReason(e.target.value)}
            style={{ fontSize: 16, padding: 10, borderRadius: 10, border: '1px solid var(--border2)', background: 'var(--surface)', color: 'var(--text)' }} />
          {(qty || reason) && shortCheck.error && <div style={{ ...hint, color: 'var(--red)' }}>{shortCheck.error}</div>}
          <button type="button" disabled={busy || !!shortCheck.error} style={btn(true, busy || !!shortCheck.error)}
            onClick={() => setConfirm({
              pallet: shortPallet, qty: shortCheck.qty!, shortReason: shortCheck.reason,
              value: `${shortCheck.qty} / ${shortPallet.qty} mảnh`,
            })}>
            Gửi báo thiếu
          </button>
          <button type="button" disabled={busy} onClick={() => setShortId(null)} style={btn(false)}>Quay lại</button>
        </div>
      )}

      {confirm && (
        <ConfirmSheet
          title={confirm.qty != null ? 'Xác nhận báo thiếu' : 'Xác nhận Sơn xong pallet'}
          context={`${context} · pallet ${confirm.pallet.code}`}
          rows={[{ label: pieceName, value: confirm.value }]}
          confirmLabel={`Đúng, lưu cho ${workerName}`}
          busy={busy}
          onConfirm={() => void submit(confirm)}
          onCancel={() => setConfirm(null)}
        />
      )}
    </div>
  )
}
