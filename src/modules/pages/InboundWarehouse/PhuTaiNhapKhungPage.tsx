'use client'
/**
 * Phú Tài nhập khung (14/12/2026, anh Nhân trả lời 10 câu): xưởng gia công ngoài Phú Tài CHỈ nhập số khung hàn xong theo từng lệnh
 * (câu 4b) - không qua KCS Phôi (5a). Mỗi lần nhập là 1 lô gửi KCS; KCS của mình chấm khi khung về. Đạt thì khung vào Kho Hàn Phú
 * Tài, chuyển sang Kho Sơn Phú An ở "Xuất theo đơn hàng" (thủ kho Sơn nhận theo phiếu có ký, 10a). Lỗi / thiếu bị trừ - làm bù rồi
 * nhập lại. Phần tính dùng chung với Tổ gỗ báo mảnh (toGoModel).
 */
import { useMemo, useState } from 'react'
import { ChevronLeft, Factory } from 'lucide-react'
import { format } from 'date-fns'
import { useFetch } from '../../../hooks/useFetch'
import { useRealtimeRefetch } from '../../../realtime/hooks'
import { useIsMobile } from '../../../hooks/useMediaQuery'
import { useRetrySafeKey } from '../../../hooks/useRetrySafeKey'
import {
  getOutsourcePlan,
  reportOutsourceBatch,
  type OutsourcePlanOrder,
  type OutsourcePlanPiece,
} from '../../../services/outsource-batches-api'
import LoadingState from '../../../components/LoadingState'
import LoadErrorState from '../../../components/LoadErrorState'
import LenhCode from '../../../components/LenhCode'
import MobileListCards from '../../../components/MobileListCards'
import { pageTitle, pageSubtitle } from '../../../styles/typography'
import { errMsg } from '../../../utils/errors'
import { GO_ORDER_STATE, goOrderState, goOrderTotals, goQtyError } from './toGoModel'

const REALTIME_TOPICS = ['production-batches', 'qc-reviews', 'production-orders']

const dayText = (d: string | null, fmt = 'dd/MM/yyyy') => (d ? format(new Date(`${d}T00:00:00`), fmt) : null)
const lenhOf = (o: OutsourcePlanOrder) => o.lsxCode ?? <LenhCode piCode={o.piCode} fallback="—" />

/** Ẩn lệnh đã đạt đủ khung (không còn lô chờ KCS) khi bật "Chỉ lệnh còn việc". */
export function visibleOutsourceOrders(orders: OutsourcePlanOrder[], onlyOpen: boolean): OutsourcePlanOrder[] {
  return onlyOpen ? orders.filter(o => goOrderState(o) !== 'du') : orders
}

export default function PhuTaiNhapKhungPage({ readOnly = false }: { readOnly?: boolean }) {
  const isMobile = useIsMobile()
  const { data, isLoading, error, refetch } = useFetch(() => getOutsourcePlan(), [])
  useRealtimeRefetch(REALTIME_TOPICS, () => { void refetch() }, { debounceMs: 2000 })
  const [onlyOpen, setOnlyOpen] = useState(true)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const orders = useMemo(() => visibleOutsourceOrders(data ?? [], onlyOpen), [data, onlyOpen])
  const selected = (data ?? []).find(o => o.productionOrderId === selectedId) ?? null

  if (selected) {
    return <OrderDetail order={selected} readOnly={readOnly} onBack={() => setSelectedId(null)} onChanged={() => { void refetch() }} />
  }

  return (
    <div>
      <h2 style={{ ...pageTitle, margin: 0, display: 'inline-flex', alignItems: 'center', gap: 8 }}><Factory size={20} /> Phú Tài nhập khung</h2>
      <p style={{ ...pageSubtitle, marginBottom: 'var(--space-4)' }}>
        Nhập số khung hàn xong theo từng lệnh - mỗi lần nhập gửi KCS. KCS chấm khi khung về: đạt thì khung vào Kho Hàn Phú Tài; không đạt
        thì làm bù rồi nhập lại ở đây. Khung đạt chuyển sang Kho Sơn Phú An ở mục <b>Xuất theo đơn hàng</b> (phiếu chuyển kho có ký).
      </p>
      <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, marginBottom: 12, cursor: 'pointer' }}>
        <input type="checkbox" checked={onlyOpen} onChange={e => setOnlyOpen(e.target.checked)} /> Chỉ lệnh còn việc
      </label>
      {isLoading && !data ? <LoadingState /> : error ? <LoadErrorState error={error} onRetry={refetch} /> : isMobile ? (
        <MobileListCards emptyText="Không có lệnh nào của xưởng" items={orders.map(o => {
          const st = GO_ORDER_STATE[goOrderState(o)]
          const t = goOrderTotals(o.pieces)
          return {
            key: o.productionOrderId,
            onClick: () => setSelectedId(o.productionOrderId),
            title: <><b>{o.sku}</b><span style={{ color: 'var(--text3)' }}> — {o.productName}</span></>,
            badge: <span style={{ ...badge, color: st.color, background: st.bg }}>{st.label}</span>,
            aside: <span>{t.passed} / {t.planned}</span>,
            meta: [
              { label: 'Lệnh', value: lenhOf(o) },
              { label: 'Số bộ', value: o.orderQty },
              { label: 'Hạn giao khung', value: dayText(o.dueDate, 'dd/MM') ?? 'Chưa đặt' },
              { label: 'Chờ KCS', value: t.awaiting },
              ...(o.canReport ? [] : [{ label: 'Xưởng', value: 'Chưa bắt đầu / tạm dừng' }]),
            ],
          }
        })} />
      ) : (
        <div style={card}>
          <table style={{ width: '100%', minWidth: 760, borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ background: 'var(--surface2)', textAlign: 'left' }}>
                <th style={th}>Lệnh</th><th style={th}>SKU</th><th style={thR}>Số bộ</th>
                <th style={thR}>Đạt / Cần (khung)</th><th style={thR}>Chờ KCS</th><th style={th}>Hạn giao khung</th><th style={th}>Trạng thái</th>
              </tr>
            </thead>
            <tbody>
              {orders.map(o => {
                const st = GO_ORDER_STATE[goOrderState(o)]
                const t = goOrderTotals(o.pieces)
                return (
                  <tr key={o.productionOrderId} onClick={() => setSelectedId(o.productionOrderId)} style={{ borderTop: '1px solid var(--border)', cursor: 'pointer' }}>
                    <td style={{ ...td, fontWeight: 600 }}>{lenhOf(o)}</td>
                    <td style={td}><b>{o.sku}</b><span style={{ color: 'var(--text3)' }}> — {o.productName}</span></td>
                    <td style={tdR}>{o.orderQty}</td>
                    <td style={{ ...tdR, fontWeight: 700 }}>{t.passed} / {t.planned}</td>
                    <td style={tdR}>{t.awaiting || '—'}</td>
                    <td style={td}>{dayText(o.dueDate) ?? <span style={{ color: 'var(--text3)' }}>Chưa đặt</span>}</td>
                    <td style={td}>
                      <span style={{ ...badge, color: st.color, background: st.bg }}>{st.label}</span>
                      {!o.canReport && <span style={{ marginLeft: 6, fontSize: 12, color: 'var(--text3)' }}>· chưa bắt đầu / tạm dừng</span>}
                    </td>
                  </tr>
                )
              })}
              {orders.length === 0 && (
                <tr><td colSpan={7} style={{ padding: 32, textAlign: 'center', color: 'var(--text3)' }}>
                  <div className="table-empty-msg">Không có lệnh nào của xưởng</div>
                </td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

function OrderDetail({ order, readOnly, onBack, onChanged }: {
  order: OutsourcePlanOrder; readOnly: boolean; onBack: () => void; onChanged: () => void
}) {
  const isMobile = useIsMobile()
  const [inputs, setInputs] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState<string | null>(null)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [done, setDone] = useState<Record<string, string>>({})
  const retryKey = useRetrySafeKey()
  const canWrite = !readOnly && order.canReport

  const report = async (p: OutsourcePlanPiece) => {
    const raw = inputs[p.pieceId] ?? ''
    const err = goQtyError(raw, p.remainingQty)
    if (err || raw.trim() === '') { setErrors(e => ({ ...e, [p.pieceId]: err ?? 'Nhập số khung làm xong' })); return }
    const payload = { pieceId: p.pieceId, qty: Number(raw) }
    setBusy(p.pieceId); setErrors(e => ({ ...e, [p.pieceId]: '' })); setDone(d => ({ ...d, [p.pieceId]: '' }))
    try {
      await reportOutsourceBatch(order.productionOrderId, payload, retryKey.take({ order: order.productionOrderId, ...payload }))
      retryKey.settle()
      setInputs(i => ({ ...i, [p.pieceId]: '' }))
      setDone(d => ({ ...d, [p.pieceId]: `Đã gửi KCS ${payload.qty}` }))
      onChanged()
    } catch (e) {
      retryKey.settle(e)
      setErrors(x => ({ ...x, [p.pieceId]: errMsg(e) }))
    } finally { setBusy(null) }
  }

  const inputCell = (p: OutsourcePlanPiece) => {
    if (!canWrite) return null
    if (p.remainingQty <= 0) return <span style={{ fontSize: 12, color: 'var(--text3)' }}>Đã nhập đủ</span>
    const raw = inputs[p.pieceId] ?? ''
    const err = goQtyError(raw, p.remainingQty)
    return (
      <div onClick={e => e.stopPropagation()}>
        <div style={{ display: 'flex', gap: 6, alignItems: 'center', justifyContent: isMobile ? 'flex-start' : 'flex-end' }}>
          <input type="number" inputMode="numeric" min={1} max={p.remainingQty} value={raw} placeholder={`≤ ${p.remainingQty}`}
            aria-label={`Số ${p.pieceName} làm xong`}
            onChange={e => setInputs(i => ({ ...i, [p.pieceId]: e.target.value }))} style={{ ...inp, width: 72 }} />
          <button onClick={() => { void report(p) }} disabled={busy !== null || !!err || raw.trim() === ''}
            style={{ ...primaryBtn, opacity: busy !== null || !!err || raw.trim() === '' ? 0.5 : 1 }}>
            {busy === p.pieceId ? 'Đang gửi...' : 'Gửi KCS'}
          </button>
        </div>
        {(err || errors[p.pieceId]) && <div role="alert" style={{ color: 'var(--fg-dc2626)', fontSize: 12, marginTop: 4, whiteSpace: 'pre-wrap' }}>{err || errors[p.pieceId]}</div>}
        {done[p.pieceId] && <div style={{ color: 'var(--fg-16a34a)', fontSize: 12, marginTop: 4 }}>{done[p.pieceId]}</div>}
      </div>
    )
  }

  const pieceName = (p: OutsourcePlanPiece) => (
    <><b>{p.pieceName}</b> <span style={{ color: 'var(--text3)' }}>{p.pieceCode}</span></>
  )

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16, flexWrap: 'wrap' }}>
        <button onClick={onBack} style={backBtn}><ChevronLeft size={15} /> Quay lại</button>
        <div>
          <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>
            {order.sku}<span style={{ fontWeight: 400, color: 'var(--text2)', marginLeft: 6 }}>— {order.productName}</span>
          </h2>
          <div style={{ fontSize: 13, color: 'var(--text3)', marginTop: 2 }}>
            Lệnh: {lenhOf(order)} · {order.orderQty} bộ{order.dueDate ? ` · hạn giao khung ${dayText(order.dueDate)}` : ''}
          </div>
        </div>
      </div>
      {!readOnly && !order.canReport && (
        <div role="status" style={{ padding: '10px 14px', marginBottom: 14, borderRadius: 'var(--radius)', background: 'var(--amber-bg, var(--surface2))', color: 'var(--fg-d97706)', fontSize: 13 }}>
          Lệnh chưa được QLSX bấm &quot;Bắt đầu&quot; (hoặc đang tạm dừng / đã kết thúc) - chưa nhập khung được.
        </div>
      )}

      {isMobile ? (
        <MobileListCards emptyText="Lệnh không có khung trong định mức" items={order.pieces.map(p => ({
          key: p.pieceId,
          title: pieceName(p),
          aside: <span>{p.passedQty} / {p.plannedQty}</span>,
          meta: [
            { label: 'Cần', value: `${p.plannedQty} (${p.qtyPerUnit}/bộ)${p.stage === 'PHOI' ? ' · không hàn' : ''}` },
            { label: 'Chờ KCS', value: p.awaitingQcQty },
            { label: 'Đạt', value: p.passedQty },
            { label: 'Lỗi (đã chấm)', value: p.failedQty + (p.shortQty ? ` · thiếu ${p.shortQty}` : '') },
            { label: 'Còn nhập được', value: p.remainingQty },
          ],
          footer: inputCell(p) ?? undefined,
        }))} />
      ) : (
        <div style={card}>
          <table style={{ width: '100%', minWidth: 720, borderCollapse: 'collapse', fontSize: 13 }}>
            <thead><tr style={{ background: 'var(--surface2)', textAlign: 'left' }}>
              <th style={th}>Khung / mảnh</th><th style={thR}>Cần</th><th style={thR}>Đã nhập</th><th style={thR}>Chờ KCS</th>
              <th style={thR}>Đạt</th><th style={thR}>Lỗi (đã chấm)</th><th style={thR}>Còn nhập được</th>{canWrite && <th style={thR}>Nhập lần này (gửi KCS)</th>}
            </tr></thead>
            <tbody>
              {order.pieces.map(p => (
                <tr key={p.pieceId} style={{ borderTop: '1px solid var(--border)', verticalAlign: 'top' }}>
                  <td style={td}>{pieceName(p)}
                    <div style={{ fontSize: 12, color: 'var(--text3)' }}>{p.qtyPerUnit} / bộ{p.stage === 'PHOI' ? ' · không hàn' : ''}</div></td>
                  <td style={tdR}>{p.plannedQty}</td>
                  <td style={tdR}>{p.reportedQty}</td>
                  <td style={{ ...tdR, color: p.awaitingQcQty ? 'var(--fg-d97706)' : undefined }}>{p.awaitingQcQty}</td>
                  <td style={{ ...tdR, fontWeight: 700, color: p.passedQty >= p.plannedQty ? 'var(--fg-16a34a)' : undefined }}>{p.passedQty}</td>
                  <td style={{ ...tdR, color: p.failedQty ? 'var(--fg-dc2626)' : undefined }}>{p.failedQty}{p.shortQty ? ` · thiếu ${p.shortQty}` : ''}</td>
                  <td style={tdR}>{p.remainingQty}</td>
                  {canWrite && <td style={tdR}>{inputCell(p)}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <h3 style={{ margin: '24px 0 10px', fontSize: 15, fontWeight: 650 }}>Các lần nhập gần đây</h3>
      {isMobile ? (
        <MobileListCards emptyText="Chưa nhập lần nào" items={order.history.map(h => ({
          key: h.id,
          title: <><b>{h.pieceName}</b> · {h.status === 'QC_DONE' ? `đạt ${h.qty}` : `nhập ${h.qty}`}</>,
          badge: <HistoryBadge status={h.status} failedQty={h.failedQty} />,
          subtitle: `${format(new Date(h.reportedAt), 'dd/MM HH:mm')} · ${h.reportedByName}`,
          meta: h.status === 'QC_DONE' && (h.failedQty || h.shortQty)
            ? [{ label: 'Lỗi', value: `${h.failedQty}${h.defectReason ? ` (${h.defectReason})` : ''}` }, ...(h.shortQty ? [{ label: 'Thiếu', value: h.shortQty }] : [])]
            : undefined,
        }))} />
      ) : (
        <div style={card}>
          <table style={{ width: '100%', minWidth: 640, borderCollapse: 'collapse', fontSize: 13 }}>
            <thead><tr style={{ background: 'var(--surface2)', textAlign: 'left' }}>
              <th style={th}>Lúc nhập</th><th style={th}>Khung / mảnh</th><th style={thR}>Số</th><th style={th}>KCS</th><th style={th}>Người nhập</th>
            </tr></thead>
            <tbody>
              {order.history.map(h => (
                <tr key={h.id} style={{ borderTop: '1px solid var(--border)' }}>
                  <td style={td}>{format(new Date(h.reportedAt), 'dd/MM HH:mm')}</td>
                  <td style={td}>{h.pieceName}</td>
                  <td style={tdR}>{h.status === 'QC_DONE' ? h.qty + h.failedQty + h.shortQty : h.qty}</td>
                  <td style={td}>
                    <HistoryBadge status={h.status} failedQty={h.failedQty} />
                    {h.status === 'QC_DONE' && <span style={{ marginLeft: 6, fontSize: 12, color: 'var(--text2)' }}>
                      đạt {h.qty}{h.failedQty ? `, lỗi ${h.failedQty}${h.defectReason ? ` (${h.defectReason})` : ''}` : ''}{h.shortQty ? `, thiếu ${h.shortQty}` : ''}
                    </span>}
                  </td>
                  <td style={td}>{h.reportedByName}</td>
                </tr>
              ))}
              {order.history.length === 0 && (
                <tr><td colSpan={5} style={{ padding: 24, textAlign: 'center', color: 'var(--text3)' }}>Chưa nhập lần nào</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

function HistoryBadge({ status, failedQty }: { status: string; failedQty: number }) {
  const cfg = status === 'QC_DONE'
    ? (failedQty > 0 ? { label: 'Có lỗi', color: 'var(--fg-dc2626)', bg: 'var(--bg-fee2e2)' } : { label: 'Đạt', color: 'var(--fg-166534)', bg: 'var(--bg-dcfce7)' })
    : { label: 'Chờ KCS', color: 'var(--fg-92400e)', bg: 'var(--bg-fef3c7)' }
  return <span style={{ ...badge, color: cfg.color, background: cfg.bg }}>{cfg.label}</span>
}

const card: React.CSSProperties = { background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, overflowX: 'auto' }
const th: React.CSSProperties = { padding: '9px 12px', fontWeight: 600, fontSize: 12, color: 'var(--text2)', whiteSpace: 'nowrap' }
const thR: React.CSSProperties = { ...th, textAlign: 'right' }
const td: React.CSSProperties = { padding: '8px 12px', color: 'var(--text)' }
const tdR: React.CSSProperties = { ...td, textAlign: 'right', whiteSpace: 'nowrap' }
const badge: React.CSSProperties = { display: 'inline-block', padding: '2px 8px', borderRadius: 999, fontSize: 12, fontWeight: 600, whiteSpace: 'nowrap' }
const inp: React.CSSProperties = { padding: '7px 9px', border: '1px solid var(--border)', borderRadius: 8, fontSize: 13, background: 'var(--surface)', color: 'var(--text)', boxSizing: 'border-box', minHeight: 36 }
const backBtn: React.CSSProperties = { display: 'inline-flex', alignItems: 'center', gap: 5, padding: '6px 12px', fontSize: 13, border: '1px solid var(--border)', borderRadius: 8, background: 'var(--surface2)', color: 'var(--text)', cursor: 'pointer' }
const primaryBtn: React.CSSProperties = { padding: '8px 12px', fontSize: 13, fontWeight: 600, border: 'none', borderRadius: 8, background: 'var(--bg-e65100)', color: '#fff', cursor: 'pointer', whiteSpace: 'nowrap', minHeight: 36 }
