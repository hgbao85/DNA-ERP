'use client'
/**
 * Phần giao diện dùng chung của 2 màn thủ kho thành phẩm Chuyền kiểm / Đóng gói (09/12/2026):
 * ô "Công nhân đã làm", hộp xác nhận trước khi lưu, khối "Lần nhập gần đây".
 */
import { useMemo, useState } from 'react'
import { useFetch } from '../../../../hooks/useFetch'
import { useLenhCodeLookup } from '../../../../components/LenhCode'
import MobileListCards from '../../../../components/MobileListCards'
import { useIsMobile } from '../../../../hooks/useMediaQuery'
import { getFgEntryRecent, getFgWorkers, type BeFgWorkers } from '../../../../services/fg-entry-api'
import {
  buildConfirmRows, emptyWorkersText, fgPickMode, filterFgWorkers, summarizeFgRecent, FG_LOAD_ERROR_TEXT,
  type ConfirmInput, type FgKind, type FgPickMode,
} from './fgEntryModel'

const inp: React.CSSProperties = { width: '100%', padding: '8px 10px', border: '1px solid var(--border)', borderRadius: 8, fontSize: 13, background: 'var(--surface)', color: 'var(--text)', boxSizing: 'border-box' }

/** Tải danh sách công nhân của kho cho 1 lệnh / SKU; chỉ gọi khi `ref` có (đang mở form nhập). */
export function useFgWorkers(ref: { productionInvoiceId: string; itemId: string } | null | undefined, kind: FgKind, active: boolean) {
  const key = active && ref ? `${ref.productionInvoiceId}/${ref.itemId}/${kind}` : ''
  const { data, isLoading, error } = useFetch<BeFgWorkers | null>(
    () => (active && ref ? getFgWorkers(ref.productionInvoiceId, ref.itemId, kind) : Promise.resolve(null)),
    [key],
  )
  const mode: FgPickMode = !active || !ref ? 'off' : fgPickMode(data, isLoading, error)
  return { info: data, mode, workers: data?.workers ?? [] }
}

export function FgWorkerPicker({ kind, mode, workers, workerId, onChange }: {
  kind: FgKind
  mode: FgPickMode
  workers: readonly { id: string; name: string; username: string }[]
  workerId: string
  onChange: (id: string) => void
}) {
  const [query, setQuery] = useState('')
  const shown = useMemo(() => filterFgWorkers(workers, query, workerId), [workers, query, workerId])
  if (mode === 'off') return null
  if (mode === 'loading') return <div style={{ fontSize: 12, color: 'var(--text3)', marginBottom: 12 }}>Đang tải…</div>
  if (mode === 'error') return <div role="alert" style={{ fontSize: 12, color: 'var(--fg-c62828)', marginBottom: 12 }}>{FG_LOAD_ERROR_TEXT}</div>
  return (
    <div style={{ marginBottom: 14 }}>
      <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text2)', marginBottom: 4 }}>Công nhân đã làm *</label>
      {workers.length === 0 ? (
        <div role="alert" style={{ fontSize: 12, color: 'var(--fg-d97706)', fontWeight: 600 }}>{emptyWorkersText(kind)}</div>
      ) : (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          <input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Tìm tên công nhân…" aria-label="Tìm công nhân"
            style={{ ...inp, flex: '1 1 130px', width: 'auto', minWidth: 0 }} />
          <select value={workerId} onChange={e => onChange(e.target.value)} aria-label="Chọn công nhân đã làm"
            style={{ ...inp, flex: '2 1 170px', width: 'auto', minWidth: 0 }}>
            <option value="">Chọn công nhân…</option>
            {shown.map(w => <option key={w.id} value={w.id}>{w.name || w.username}</option>)}
          </select>
        </div>
      )}
    </div>
  )
}

/** Hộp xác nhận trước khi lưu: Công nhân · Lệnh · SKU · (mảnh) · Số. `busy` chặn bấm 2 lần. */
export function FgConfirmDialog({ input, busy, error, onConfirm, onBack }: {
  input: ConfirmInput
  busy: boolean
  error?: string
  onConfirm: () => void
  onBack: () => void
}) {
  // Hiện mã lệnh (như tiêu đề màn), không hiện mã PI.
  const lenhOf = useLenhCodeLookup([input.piCode])
  const rows = buildConfirmRows({ ...input, piCode: input.piCode ? lenhOf(input.piCode) : '' })
  return (
    <div role="dialog" aria-modal="true" aria-label="Xác nhận trước khi lưu"
      style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.5)', zIndex: 1100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 12 }}>
      <div style={{ background: 'var(--surface)', borderRadius: 14, width: 'min(420px, 100%)', maxHeight: '90vh', overflow: 'auto', boxShadow: '0 8px 40px rgba(0,0,0,.25)' }}>
        <div style={{ padding: '14px 18px', borderBottom: '1px solid var(--border)', fontSize: 15, fontWeight: 700 }}>Kiểm lại trước khi lưu</div>
        <div style={{ padding: '14px 18px' }}>
          {rows.map(r => (
            <div key={r.label} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, padding: '5px 0', fontSize: 14 }}>
              <span style={{ color: 'var(--text3)', flexShrink: 0 }}>{r.label}</span>
              <span style={{ fontWeight: 600, textAlign: 'right', overflowWrap: 'anywhere', minWidth: 0 }}>{r.value}</span>
            </div>
          ))}
          {error && <div role="alert" style={{ color: 'var(--fg-c62828)', fontSize: 12, marginTop: 10 }}>{error}</div>}
        </div>
        <div style={{ padding: '12px 18px', borderTop: '1px solid var(--border)', display: 'flex', justifyContent: 'flex-end', gap: 8, flexWrap: 'wrap' }}>
          <button onClick={onBack} disabled={busy}
            style={{ padding: '8px 18px', fontSize: 13, fontWeight: 600, border: '1px solid var(--border)', borderRadius: 8, background: 'var(--surface2)', color: 'var(--text)', cursor: busy ? 'not-allowed' : 'pointer' }}>Sửa lại</button>
          <button onClick={() => { if (!busy) onConfirm() }} disabled={busy}
            style={{ padding: '8px 18px', fontSize: 13, fontWeight: 600, border: 'none', borderRadius: 8, background: busy ? 'var(--surface2)' : 'var(--bg-e65100)', color: busy ? 'var(--text3)' : '#fff', cursor: busy ? 'not-allowed' : 'pointer' }}>
            {busy ? 'Đang lưu...' : 'Đúng, lưu'}
          </button>
        </div>
      </div>
    </div>
  )
}

/** "Lần nhập gần đây" của kho: giờ · lệnh · SKU · (mảnh) · số · người làm · nhập bởi. `reloadKey` đổi thì tải lại. */
export function FgRecentList({ kind, reloadKey }: { kind: FgKind; reloadKey: number }) {
  const { data, isLoading, error } = useFetch(() => getFgEntryRecent(kind, 20), [kind, reloadKey])
  const list = summarizeFgRecent(data)
  const lenhOf = useLenhCodeLookup(list.map(r => r.piCode))
  const showPiece = kind === 'TRANSFER_CHECK'
  const isMobile = useIsMobile()
  const th: React.CSSProperties = { padding: '7px 10px', fontWeight: 600, fontSize: 12, color: 'var(--text2)', textAlign: 'left', whiteSpace: 'nowrap' }
  const td: React.CSSProperties = { padding: '7px 10px', fontSize: 13, whiteSpace: 'nowrap' }
  return (
    <section aria-label="Lần nhập gần đây" style={{ marginTop: 24 }}>
      <h3 style={{ fontSize: 15, fontWeight: 700, margin: '0 0 8px' }}>Lần nhập gần đây</h3>
      {error && <div role="alert" style={{ fontSize: 12, color: 'var(--fg-c62828)' }}>{error}</div>}
      {isLoading && !data && <div style={{ fontSize: 12, color: 'var(--text3)' }}>Đang tải…</div>}
      {data && list.length === 0 && <div style={{ fontSize: 12, color: 'var(--text3)' }}>Chưa có lần nhập nào.</div>}
      {list.length > 0 && isMobile && (
        // G-11 (11/12/2026): điện thoại - mỗi lần nhập một thẻ, số (quan trọng nhất) ở bên phải, không phải vuốt ngang.
        <MobileListCards
          emptyText=""
          items={list.map(r => ({
            key: r.key,
            title: <span style={{ fontWeight: 600 }}>{showPiece ? (r.pieceName || r.sku) : r.sku}</span>,
            subtitle: [lenhOf(r.piCode), showPiece && r.pieceName ? r.sku : '', r.time].filter(Boolean).join(' · '),
            aside: <><span style={{ fontSize: 12, fontWeight: 400, color: 'var(--text3)' }}>Số </span>{r.qty}</>,
            meta: [{ label: 'Người làm', value: r.worker }, { label: 'Nhập bởi', value: r.enteredBy }],
          }))}
        />
      )}
      {list.length > 0 && !isMobile && (
        <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ background: 'var(--surface2)' }}>
                <th style={th}>Giờ</th><th style={th}>Lệnh</th><th style={th}>SKU</th>
                {showPiece && <th style={th}>Mảnh</th>}
                <th style={{ ...th, textAlign: 'right' }}>Số</th><th style={th}>Người làm</th><th style={th}>Nhập bởi</th>
              </tr>
            </thead>
            <tbody>
              {list.map(r => (
                <tr key={r.key} style={{ borderTop: '1px solid var(--border)' }}>
                  <td style={{ ...td, color: 'var(--text3)' }}>{r.time}</td>
                  <td style={td}>{lenhOf(r.piCode)}</td>
                  <td style={td}>{r.sku}</td>
                  {showPiece && <td style={td}>{r.pieceName || '—'}</td>}
                  <td style={{ ...td, textAlign: 'right', fontWeight: 700 }}>{r.qty}</td>
                  <td style={{ ...td, color: r.worker === 'Chưa rõ người' ? 'var(--text3)' : undefined }}>{r.worker}</td>
                  <td style={{ ...td, color: 'var(--text2)' }}>{r.enteredBy}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
