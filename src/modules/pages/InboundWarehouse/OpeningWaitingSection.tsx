'use client'

/**
 * Đầu kỳ ngày bật giao nhận (câu 2, chốt 28/11/2026 cách 1) - phần của thủ kho Hàn (xưởng có kho Sơn), hiện trên tab "Giao khung cho
 * Sơn". Khung đã Hàn đạt KCS trước ngày bật mà đang chờ ở tổ Sơn không có phiếu giao nào: thủ kho đếm thật rồi nhập số theo từng SKU,
 * mảnh - Sơn coi như đã nhận số đó, khung vào tồn kho Sơn. Mỗi dòng nhập 1 lần. Gợi ý = Hàn đạt KCS − Sơn đã báo.
 */
import { useState } from 'react'
import { useFetch } from '../../../hooks/useFetch'
import {
  createOpeningWaiting, getOpeningWaitingPlan, type OpeningWaitingRow,
} from '../../../services/stage-handover-api'
import { errMsg } from '../../../utils/errors'
import { useIsMobile } from '../../../hooks/useMediaQuery'
import { buttonStyle } from '../../../components/ui/Button'
import { num, mutedText, wrapText } from '../Boss/bossUi'
import { openingRowKey, openingWaitingError, parseOpeningQty } from './openingWaitingModel'

const th: React.CSSProperties = { padding: '9px 12px', fontSize: 12, fontWeight: 600, color: 'var(--text2)', textAlign: 'left', whiteSpace: 'nowrap' }
const thR: React.CSSProperties = { ...th, textAlign: 'right' }
const td: React.CSSProperties = { padding: '8px 12px', fontSize: 13, verticalAlign: 'middle' }
const tdR: React.CSSProperties = { ...td, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }
const card: React.CSSProperties = { background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, overflow: 'hidden', marginBottom: 16 }
const btn: React.CSSProperties = { padding: '4px 12px', fontSize: 12, fontWeight: 600, border: '1px solid var(--border)', borderRadius: 6, background: 'var(--surface)', color: 'var(--text)', cursor: 'pointer', whiteSpace: 'nowrap' }
// Nút Lưu bị khoá (chưa nhập đủ): trông rõ là khoá, không giống nút bấm được.
const btnKhoa: React.CSSProperties = { background: 'var(--surface2)', color: 'var(--text3)', cursor: 'not-allowed' }
const fmt = (n: number) => n.toLocaleString('vi-VN')

/** Chữ giải thích phần Đầu kỳ - hiện trong "Cách làm" của tab Giao khung cho Sơn (GiaoNhanToPage), không còn hộp Cách làm riêng. */
export const OPENING_WAITING_HOW = 'Ngày bật giao nhận: đếm số khung đã Hàn đạt nhưng chưa sơn đang nằm ở tổ Sơn, nhập theo từng SKU, mảnh. Sơn coi như đã nhận số này, khung vào tồn kho Sơn. Mỗi dòng nhập 1 lần.'

export default function OpeningWaitingSection() {
  const { data, error, refetch } = useFetch(() => getOpeningWaitingPlan())
  const [open, setOpen] = useState(true)
  const isMobile = useIsMobile()
  if (error || !data?.enabled || !data.applicable || data.rows.length === 0) return null
  const pending = data.rows.filter((r) => r.openingWaitingQty == null).length
  return (
    <div style={card}>
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open}
        style={{ width: '100%', textAlign: 'left', padding: '10px 14px', background: 'var(--surface2)', border: 'none', cursor: 'pointer', color: 'var(--text)' }}>
        <div style={{ fontSize: 14, fontWeight: 700 }}>Đầu kỳ: khung Hàn đạt đang chờ ở tổ Sơn {pending > 0 ? `(còn ${pending} dòng chưa nhập)` : '(đã nhập hết)'}</div>
      </button>
      {open && (
        isMobile ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: 10 }}>
            {data.rows.map((r) => <MobileRow key={openingRowKey(r)} r={r} onSaved={refetch} />)}
          </div>
        ) : (
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 760 }}>
            <thead>
              <tr>
                <th style={th}>Lệnh</th><th style={th}>SKU</th><th style={th}>Mảnh</th>
                <th style={thR}>Hàn đạt KCS</th><th style={thR}>Sơn đã báo</th><th style={thR}>Gợi ý</th><th style={thR}>Đếm được</th><th style={th} />
              </tr>
            </thead>
            <tbody>
              {data.rows.map((r) => <Row key={openingRowKey(r)} r={r} onSaved={refetch} />)}
            </tbody>
          </table>
        </div>
        )
      )}
    </div>
  )
}

function useOpeningRow(r: OpeningWaitingRow, onSaved: () => void) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const done = r.openingWaitingQty != null
  const bad = openingWaitingError(text)
  const save = async () => {
    const qty = parseOpeningQty(text)
    if (qty == null) return
    if (!window.confirm(`Nhập ${fmt(qty)} ${r.pieceName} (SKU ${r.sku}) đang chờ Sơn? Mỗi dòng chỉ nhập được 1 lần.`)) return
    setBusy(true); setErr(null)
    try { await createOpeningWaiting({ productionOrderId: r.productionOrderId, pieceId: r.pieceId, qty }); onSaved() }
    catch (e) { setErr(errMsg(e)) } finally { setBusy(false) }
  }
  return { text, setText, busy, err, done, bad, save }
}

/** Điện thoại: mỗi dòng 1 thẻ - Lệnh · SKU · Mảnh, 3 số, ô "Đếm được" cao 36 + nút Lưu thấy ngay (rà giao diện 11/12/2026). */
function MobileRow({ r, onSaved }: { r: OpeningWaitingRow; onSaved: () => void }) {
  const { text, setText, busy, err, done, bad, save } = useOpeningRow(r, onSaved)
  const stat = (label: string, value: string) => (
    <div style={{ minWidth: 0 }}>
      <div style={mutedText}>{label}</div>
      <div style={{ fontSize: 14, fontWeight: 600, ...num }}>{value}</div>
    </div>
  )
  const khoa = busy || !!bad
  return (
    <div className="card" style={{ padding: '11px 13px' }}>
      <div style={{ fontSize: 13, fontWeight: 700, ...wrapText }}>
        <span style={{ fontWeight: 600 }}>{r.lenhCode}</span> · {r.sku} · {r.pieceName}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8, marginTop: 8 }}>
        {stat('Hàn đạt KCS', fmt(r.hanPassedQty))}
        {stat('Sơn đã báo', fmt(r.sonReportedQty))}
        {stat('Gợi ý', fmt(r.suggestedQty))}
      </div>
      <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid var(--border)' }}>
        {done ? (
          <div style={{ fontSize: 13 }}>Đếm được: <b style={num}>{fmt(r.openingWaitingQty ?? 0)}</b> <span style={{ fontSize: 12, color: 'var(--green)' }}>Đã nhập</span></div>
        ) : (
          <>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 1, minWidth: 0, fontSize: 12, color: 'var(--text2)', fontWeight: 600 }}>
                <span style={{ whiteSpace: 'nowrap' }}>Đếm được</span>
                <input aria-label={`Số khung chờ Sơn ${r.sku} ${r.pieceName}`} inputMode="numeric" value={text}
                  onChange={(e) => setText(e.target.value.replace(/[^\d]/g, ''))}
                  style={{ flex: 1, minWidth: 0, height: 36, boxSizing: 'border-box', padding: '4px 8px', border: `1px solid ${text && bad ? 'var(--fg-dc2626)' : 'var(--border)'}`, borderRadius: 6, fontSize: 14, textAlign: 'right', background: 'var(--surface)', color: 'var(--text)' }} />
              </label>
              <button type="button" style={{ ...btn, minHeight: 36, minWidth: 64, fontSize: 13, ...(khoa ? btnKhoa : null) }} disabled={khoa} title={bad ?? undefined} onClick={() => void save()}>{busy ? 'Đang lưu…' : 'Lưu'}</button>
            </div>
            <div style={{ ...mutedText, marginTop: 4 }}>{`Gợi ý: ${fmt(r.suggestedQty)}`}{bad ? ` · ${bad}` : ''}</div>
          </>
        )}
        {err && <div style={{ color: 'var(--red)', fontSize: 12, marginTop: 4 }}>{err}</div>}
      </div>
    </div>
  )
}

function Row({ r, onSaved }: { r: OpeningWaitingRow; onSaved: () => void }) {
  const { text, setText, busy, err, done, bad, save } = useOpeningRow(r, onSaved)
  return (
    <tr style={{ borderTop: '1px solid var(--border)' }}>
      <td style={{ ...td, fontWeight: 600 }}>{r.lenhCode}</td>
      <td style={td}>{r.sku}</td>
      <td style={td}>{r.pieceName}</td>
      <td style={tdR}>{fmt(r.hanPassedQty)}</td>
      <td style={tdR}>{fmt(r.sonReportedQty)}</td>
      <td style={{ ...tdR, color: 'var(--text2)' }}>{fmt(r.suggestedQty)}</td>
      <td style={tdR}>
        {done ? <b>{fmt(r.openingWaitingQty ?? 0)}</b> : (
          <input aria-label={`Số khung chờ Sơn ${r.sku} ${r.pieceName}`} inputMode="numeric" value={text} placeholder={String(r.suggestedQty)}
            onChange={(e) => setText(e.target.value.replace(/[^\d]/g, ''))}
            style={{ width: 80, height: 32, boxSizing: 'border-box', padding: '4px 8px', border: `1px solid ${text && bad ? 'var(--fg-dc2626)' : 'var(--border)'}`, borderRadius: 6, fontSize: 13, textAlign: 'right', background: 'var(--surface)', color: 'var(--text)' }} />
        )}
        {err && <div style={{ color: 'var(--red)', fontSize: 12, textAlign: 'left', marginTop: 4, maxWidth: 260 }}>{err}</div>}
      </td>
      <td style={td}>
        {done ? <span style={{ fontSize: 12, color: 'var(--green)' }}>Đã nhập</span> : (
          <button type="button" style={buttonStyle('secondary', 'sm', !!(busy || bad))} disabled={busy || !!bad} title={bad ?? undefined} onClick={() => void save()}>{busy ? 'Đang lưu…' : 'Lưu'}</button>
        )}
      </td>
    </tr>
  )
}
