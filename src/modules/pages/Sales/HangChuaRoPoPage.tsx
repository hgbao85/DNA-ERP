'use client'

/**
 * Màn "Hàng chưa rõ PO" của Sales (lượt 6c, 02/12/2026 - Nhân 02/12 câu 1-5): thủ kho đếm đầu kỳ ra hàng không rõ thuộc PO nào.
 *  - Gán hàng của 1 ô cho 1 hoặc nhiều PO cùng SKU (câu 2b); chỉ Sales phụ trách khách gán được (câu 3b - khách chưa khai Sales
 *    phụ trách thì Sales nào cũng gán được). Chưa gán thì không load cont được (câu 1a).
 *  - Gán nhầm thì "Sửa gán": hàng còn nguyên ở ô (chưa load cont) thì trả về "chưa rõ PO" để gán lại (câu 5b).
 *
 * Rà giao diện 11/12/2026: 2 khối là Panel có tiêu đề + số đếm; điện thoại dùng thẻ (nút Gán PO / Sửa gán cao ≥ 36 px);
 * bảng rỗng không vẽ hàng tiêu đề mà báo AllClear.
 */
import { useState, type CSSProperties } from 'react'
import { format } from 'date-fns'
import { useFetch } from '../../../hooks/useFetch'
import { useRetrySafeKey } from '../../../hooks/useRetrySafeKey'
import { useConfirm } from '../../../hooks/useConfirm'
import { useIsMobile } from '../../../hooks/useMediaQuery'
import {
  assignUnassigned, getUnassigned, revertAssignment, type FgCandidatePo, type FgUnassignedRow,
} from '../../../services/vi-tri-kho-api'
import LoadingState from '../../../components/LoadingState'
import LoadErrorState from '../../../components/LoadErrorState'
import MobileListCards from '../../../components/MobileListCards'
import { pageSubtitle, pageTitle } from '../../../styles/typography'
import { errMsg } from '../../../utils/errors'
import { fmtQty } from '../../../utils/numberFormat'
import { AllClear, Panel } from '../Boss/bossUi'
import { btn, note, numStyle, sub, td, tdR, th, thR } from '../InboundWarehouse/viTriKho/vtkUi'
import { assignTotal, assignProblem } from './hangChuaRoPoModel'

const when = (iso: string) => format(new Date(iso), 'dd/MM HH:mm')
/** Cột thao tác dính mép phải bảng cuộn ngang - màn nhỏ vẫn thấy nút "Sửa gán" (góp ý Nhân 03/12). */
const stickyTh: CSSProperties = { ...th, position: 'sticky', right: 0, background: 'var(--surface)' }
const stickyTd: CSSProperties = { ...td, position: 'sticky', right: 0, background: 'var(--surface)', boxShadow: '-6px 0 6px -6px rgba(0,0,0,0.25)' }
const day = (iso: string | null) => (iso ? format(new Date(iso), 'dd/MM/yyyy') : '—')
/** Nút / ô nhập trên điện thoại cao ≥ 36 px. */
const TOUCH: CSSProperties = { minHeight: 36 }

export default function HangChuaRoPoPage({ readOnly = false }: { readOnly?: boolean }) {
  const { data, isLoading, error, refetch } = useFetch(() => getUnassigned(), [])
  const [open, setOpen] = useState<string | null>(null)
  const [flash, setFlash] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null)
  // Hộp xác nhận của app: confirm() của trình duyệt bị chặn thì "Sửa gán" không làm gì (Nhân báo 03/12).
  const { ask, confirmModal } = useConfirm()
  const isMobile = useIsMobile()

  if (isLoading && !data) return <LoadingState />
  if (error || !data) return <LoadErrorState error={error ?? 'Không rõ nguyên nhân'} onRetry={refetch} />
  if (!data.enabled) return <div style={note('warn')}>Vị trí kho chưa bật - chưa có hàng “chưa rõ PO”.</div>

  const revert = (id: string, label: string) => {
    ask({
      title: 'Sửa gán',
      message: `Trả ${label} về "chưa rõ PO" để gán lại?`,
      confirmLabel: 'Sửa gán',
    }, async () => {
      setFlash(null)
      try { await revertAssignment(id) } catch (e) { throw new Error(errMsg(e)) }
      setFlash({ tone: 'ok', text: `Đã trả ${label} về "chưa rõ PO"` })
      refetch()
    })
  }

  const revertLabel = (a: (typeof data.recent)[number]) => `${fmtQty(a.qty)} bộ ${a.sku} của PO ${a.poCode}`
  const revertCell = (a: (typeof data.recent)[number]) => (
    a.revertedAt
      ? <span style={sub}>Đã sửa gán {when(a.revertedAt)}{a.revertedByName ? ` · ${a.revertedByName}` : ''}</span>
      : a.canRevert && !readOnly
        ? <button type="button" onClick={() => void revert(a.id, revertLabel(a))} style={{ ...btn(false), ...(isMobile ? TOUCH : {}) }}>Sửa gán</button>
        : <span style={sub}>—</span>
  )

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {confirmModal}
      <div>
        <h2 style={{ ...pageTitle, margin: 0 }}>Hàng chưa rõ PO</h2>
        <p style={{ ...pageSubtitle, margin: '4px 0 0' }}>
          Thủ kho đếm đầu kỳ ra hàng chưa rõ thuộc PO nào. Gán PO thì hàng mới load cont được. Gán nhầm thì sửa được khi hàng chưa load cont.
        </p>
      </div>
      {flash && <div style={note(flash.tone)}>{flash.text}</div>}

      <Panel title="Chờ gán PO" count={data.rows.length} countTone={data.rows.length > 0 ? 'warn' : 'neutral'} bodyPadding={isMobile && data.rows.length > 0 ? 10 : 0}>
        {data.rows.length === 0 ? (
          <AllClear>Không có hàng “chưa rõ PO”</AllClear>
        ) : isMobile ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {data.rows.map((r) => (
              <RowWithAssign key={r.id} row={r} open={open === r.id} readOnly={readOnly} mobile
                onToggle={() => setOpen(open === r.id ? null : r.id)}
                onDone={(text) => { setOpen(null); setFlash({ tone: 'ok', text }); refetch() }} />
            ))}
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', minWidth: 720, borderCollapse: 'collapse' }}>
              <thead>
                <tr><th style={th}>Kho</th><th style={th}>Ô</th><th style={th}>SKU</th><th style={thR}>Số bộ</th><th style={th}>PO cùng SKU</th><th style={stickyTh} /></tr>
              </thead>
              <tbody>
                {data.rows.map((r) => (
                  <RowWithAssign key={r.id} row={r} open={open === r.id} readOnly={readOnly}
                    onToggle={() => setOpen(open === r.id ? null : r.id)}
                    onDone={(text) => { setOpen(null); setFlash({ tone: 'ok', text }); refetch() }} />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <Panel title="Đã gán gần đây" count={data.recent.length} bodyPadding={isMobile && data.recent.length > 0 ? 10 : 0}>
        {data.recent.length === 0 ? (
          <div style={{ padding: '18px 16px', fontSize: 13, color: 'var(--text3)' }}>Chưa gán lần nào</div>
        ) : isMobile ? (
          <MobileListCards
            emptyText="Chưa gán lần nào"
            items={data.recent.map((a) => ({
              key: a.id,
              title: <span style={{ fontWeight: 600, opacity: a.revertedAt ? 0.55 : 1 }}>{a.locationCode} · {a.sku}</span>,
              subtitle: `${when(a.assignedAt)} · ${a.warehouseName}`,
              aside: <span style={{ opacity: a.revertedAt ? 0.55 : 1 }}>{fmtQty(a.qty)} <span style={{ fontSize: 12, fontWeight: 400, color: 'var(--text3)' }}>bộ</span></span>,
              meta: [
                { label: 'PO', value: <span style={{ opacity: a.revertedAt ? 0.55 : 1 }}>{a.poCode}{a.lenhCode ? <> · lệnh <b>{a.lenhCode}</b></> : null}</span> },
                { label: 'Khách', value: a.customerName || '—' },
                { label: 'Người gán', value: a.assignedByName ?? '—' },
              ],
              footer: revertCell(a),
            }))}
          />
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', minWidth: 820, borderCollapse: 'collapse' }}>
              <thead>
                <tr>
                  <th style={th}>Lúc</th><th style={th}>Ô</th><th style={th}>SKU</th><th style={th}>PO · lệnh · khách</th>
                  <th style={thR}>Số bộ</th><th style={th}>Người gán</th><th style={stickyTh} />
                </tr>
              </thead>
              <tbody>
                {data.recent.map((a) => (
                  <tr key={a.id} style={{ borderTop: '1px solid var(--border)', opacity: a.revertedAt ? 0.55 : 1 }}>
                    <td style={td}>{when(a.assignedAt)}</td>
                    <td style={td}>{a.locationCode} <span style={sub}>{a.warehouseName}</span></td>
                    <td style={td}>{a.sku}</td>
                    <td style={td}>{a.poCode}{a.lenhCode ? <> · lệnh <b>{a.lenhCode}</b></> : null} <span style={sub}>{a.customerName}</span></td>
                    <td style={tdR}>{fmtQty(a.qty)}</td>
                    <td style={td}>{a.assignedByName ?? '—'}</td>
                    <td style={stickyTd}>{revertCell(a)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  )
}

function RowWithAssign({ row, open, readOnly, mobile = false, onToggle, onDone }: {
  row: FgUnassignedRow & { candidates: FgCandidatePo[] }
  open: boolean
  readOnly: boolean
  /** Điện thoại: vẽ thẻ thay cho dòng bảng. */
  mobile?: boolean
  onToggle: () => void
  onDone: (text: string) => void
}) {
  const [qty, setQty] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const retryKey = useRetrySafeKey()
  const assignable = row.candidates.filter((c) => c.canAssign)
  const total = assignTotal(qty)
  const problem = assignProblem(qty, row.qty, row.candidates)
  const touch = mobile ? TOUCH : {}

  const save = async () => {
    setBusy(true); setErr(null)
    const parts = Object.entries(qty)
      .map(([salesOrderItemId, v]) => ({ salesOrderItemId, qty: Number(v) }))
      .filter((p) => Number.isInteger(p.qty) && p.qty > 0)
    const body = { unassignedId: row.id, parts }
    try {
      await assignUnassigned(body, retryKey.take(body))
      retryKey.settle()
      onDone(`Đã gán ${total} bộ ${row.sku} ở ô ${row.locationCode}`)
    } catch (e) { retryKey.settle(e); setErr(errMsg(e)) } finally { setBusy(false) }
  }

  const candidatesText = `${row.candidates.length} PO${assignable.length < row.candidates.length ? ` (bạn gán được ${assignable.length})` : ''}`

  const form = row.candidates.length === 0
    ? <span style={sub}>Không có PO nào của SKU này còn nhận hàng.</span>
    : (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        {row.candidates.map((c) => (
          <div key={c.salesOrderItemId} style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', opacity: c.canAssign ? 1 : 0.55 }}>
            <input value={qty[c.salesOrderItemId] ?? ''} disabled={!c.canAssign} inputMode="numeric" placeholder="0"
              aria-label={`Số bộ gán PO ${c.poCode}`}
              onChange={(e) => setQty({ ...qty, [c.salesOrderItemId]: e.target.value })} style={{ ...numStyle, ...touch }} />
            <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>PO <b>{c.poCode}</b> · {c.customerName} · lệnh {c.lenhCode} · giao {day(c.deliveryDate)} · còn nhận {fmtQty(c.roomQty)} bộ</span>
            {!c.canAssign && <span style={sub}>Sales phụ trách: {c.salesOwnerName ?? '—'}</span>}
          </div>
        ))}
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <span>Tổng gán <b>{fmtQty(total)}</b> / {fmtQty(row.qty)} bộ</span>
          <button type="button" disabled={!!problem || busy} onClick={() => void save()} style={{ ...btn(true, !!problem || busy), ...touch }}>
            {busy ? 'Đang gán…' : 'Gán'}
          </button>
          {problem && total > 0 && <span style={{ fontSize: 12, color: 'var(--fg-c62828)' }}>{problem}</span>}
        </div>
        {err && <div style={note('err')}>{err}</div>}
      </div>
    )

  if (mobile) {
    return (
      <MobileListCards
        emptyText=""
        items={[{
          key: row.id,
          title: <span style={{ fontWeight: 600 }}>{row.locationCode} · {row.sku}</span>,
          subtitle: `${row.warehouseName}${row.productName ? ` · ${row.productName}` : ''}`,
          aside: <>{fmtQty(row.qty)} <span style={{ fontSize: 12, fontWeight: 400, color: 'var(--text3)' }}>bộ</span></>,
          meta: [{ label: 'PO cùng SKU', value: candidatesText }],
          footer: (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {!readOnly && <button type="button" onClick={onToggle} style={{ ...btn(!open), ...TOUCH, justifyContent: 'center' }}>{open ? 'Đóng' : 'Gán PO'}</button>}
              {open && <div style={{ padding: 10, background: 'var(--surface2)', borderRadius: 8 }}>{form}</div>}
            </div>
          ),
        }]}
      />
    )
  }

  return (
    <>
      <tr style={{ borderTop: '1px solid var(--border)' }}>
        <td style={td}>{row.warehouseName}</td>
        <td style={td}><b>{row.locationCode}</b></td>
        <td style={td}>{row.sku} <span style={sub}>{row.productName}</span></td>
        <td style={tdR}><b>{fmtQty(row.qty)}</b></td>
        <td style={td}>{candidatesText}</td>
        <td style={stickyTd}>
          {!readOnly && <button type="button" onClick={onToggle} style={btn(!open)}>{open ? 'Đóng' : 'Gán PO'}</button>}
        </td>
      </tr>
      {open && (
        <tr>
          <td colSpan={6} style={{ ...td, background: 'var(--surface2)' }}>{form}</td>
        </tr>
      )}
    </>
  )
}
