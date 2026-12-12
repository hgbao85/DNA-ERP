'use client'
/**
 * Hàng gỗ/sofa (11/12/2026, Nhân trả lời câu 2a): THỦ KHO báo số bộ lắp ráp xong mỗi ngày; lắp xong mới sang chuyền kiểm.
 * Chỉ liệt kê SKU có mảnh gỗ trong định mức (tick "Mảnh gỗ" ở màn định mức). Báo nhầm thì huỷ lần báo (ghi lý do), không sửa số.
 */
import { useMemo, useState } from 'react'
import { ChevronLeft } from 'lucide-react'
import { format } from 'date-fns'
import { useFetch } from '../../../hooks/useFetch'
import * as api from '../../../services/api'
import { usePoInfoFloorGate } from '../../../hooks/usePoInfoFloorGate'
import { productionOrderRowKey, resolveProductionInvoiceRef } from '../../../services/production-invoice-item'
import {
  cancelAssembly, getAssembly, getAssemblyBatch, recordAssembly,
  type AssemblySummary, type ItemRef,
} from '../../../services/assembly-api'
import type { Sku } from '../../../types/sku'
import LoadingState from '../../../components/LoadingState'
import LoadErrorState from '../../../components/LoadErrorState'
import LenhCode from '../../../components/LenhCode'
import { pageTitle, pageSubtitle } from '../../../styles/typography'
import { useRealtimeRefetch } from '../../../realtime/hooks'
import { todayVn } from '../../../utils/bookingDates'
import { useIsMobile } from '../../../hooks/useMediaQuery'
import MobileListCards from '../../../components/MobileListCards'

type Props = { readOnly?: boolean; warehouseScope?: string | null }

type Row = { pf: Sku; ref: ItemRef; sum: AssemblySummary }

export default function KhoLapRapPage({ readOnly = false, warehouseScope }: Props) {
  // Điện thoại: thẻ thay bảng (cùng kiểu các màn kho khác sau đợt rà giao diện 11/12).
  const isMobile = useIsMobile()
  const { data: skus = [], isLoading, error, refetch } = useFetch(() => api.getSkus(), [])
  useRealtimeRefetch(['skus'], () => { void refetch() })
  const { poInfoFor, activePiIds, orderRows } = usePoInfoFloorGate()

  const active = useMemo(() => orderRows(skus as Sku[]).filter(p => {
    if (p.status === 'DRAFT') return false
    const info = poInfoFor(p)
    if (!activePiIds.has(info?.productionInvoiceId ?? '')) return false
    if (warehouseScope && info?.warehouseCode && info.warehouseCode !== warehouseScope) return false
    return true
  }), [skus, orderRows, poInfoFor, activePiIds, warehouseScope])
  const activeKey = active.map(productionOrderRowKey).join('|')

  // Tra (PI, dòng) của từng SKU rồi hỏi 1 lần SKU nào có mảnh gỗ.
  const { data: rows, isLoading: rowsLoading, refetch: refetchRows } = useFetch<Row[]>(async () => {
    const refs = await Promise.all(active.map(async pf => ({ pf, ref: await resolveProductionInvoiceRef(pf) })))
    const withRef = refs.filter((r): r is { pf: Sku; ref: ItemRef } => !!r.ref)
    const sums = await getAssemblyBatch(withRef.map(r => r.ref.itemId))
    return withRef.flatMap(r => {
      const sum = sums[r.ref.itemId]
      return sum?.hasWood ? [{ ...r, sum }] : []
    })
  }, [activeKey])

  const [selected, setSelected] = useState<Row | null>(null)

  if (selected) {
    return <LapRapDetail row={selected} readOnly={readOnly} poCode={poInfoFor(selected.pf)?.poCode ?? '—'} piCode={poInfoFor(selected.pf)?.piCode}
      onBack={() => { setSelected(null); void refetchRows() }} />
  }

  return (
    <div>
      <h2 style={{ ...pageTitle, margin: 0 }}>Lắp ráp</h2>
      <p style={{ ...pageSubtitle, marginBottom: 'var(--space-5)' }}>
        Hàng gỗ / sofa: báo số bộ lắp ráp xong mỗi ngày. Lắp xong mới sang chuyền kiểm.
      </p>
      {isLoading || rowsLoading ? <LoadingState /> : error ? <LoadErrorState error={error} onRetry={refetch} /> : isMobile ? (
        <MobileListCards emptyText="Không có lệnh hàng gỗ / sofa nào đang chạy" items={(rows ?? []).map(r => ({
          key: productionOrderRowKey(r.pf),
          onClick: () => setSelected(r),
          title: <><b>{r.pf.mfgProduct?.factoryCode}</b>{r.pf.mfgProduct?.name && <span style={{ color: 'var(--text3)' }}> — {r.pf.mfgProduct.name}</span>}</>,
          aside: <b style={{ color: r.sum.assembledSets >= r.sum.orderQty ? 'var(--fg-16a34a)' : 'var(--text)' }}>{r.sum.assembledSets} / {r.sum.orderQty}</b>,
          meta: [{ label: 'PO', value: poInfoFor(r.pf)?.poCode ?? '—' }, { label: 'Lệnh', value: <LenhCode piCode={poInfoFor(r.pf)?.piCode} fallback="—" /> }],
        }))} />
      ) : (
        <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, overflowX: 'auto' }}>
          <table style={{ width: '100%', minWidth: 560, borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ background: 'var(--surface2)', textAlign: 'left' }}>
                <th style={th}>PO</th><th style={th}>Lệnh</th><th style={th}>SKU</th>
                <th style={{ ...th, textAlign: 'right' }}>Đã lắp / Tổng bộ</th>
              </tr>
            </thead>
            <tbody>
              {(rows ?? []).map(r => (
                <tr key={productionOrderRowKey(r.pf)} onClick={() => setSelected(r)} style={{ borderTop: '1px solid var(--border)', cursor: 'pointer' }}>
                  <td style={{ ...td, color: 'var(--text3)' }}>{poInfoFor(r.pf)?.poCode ?? '—'}</td>
                  <td style={{ ...td, fontWeight: 600 }}><LenhCode piCode={poInfoFor(r.pf)?.piCode} fallback="—" /></td>
                  <td style={td}><b>{r.pf.mfgProduct?.factoryCode}</b>{r.pf.mfgProduct?.name && <span style={{ color: 'var(--text3)' }}> — {r.pf.mfgProduct.name}</span>}</td>
                  <td style={{ ...td, textAlign: 'right', fontWeight: 700, color: r.sum.assembledSets >= r.sum.orderQty ? 'var(--fg-16a34a)' : 'var(--text)' }}>
                    {r.sum.assembledSets} / {r.sum.orderQty}
                  </td>
                </tr>
              ))}
              {(rows ?? []).length === 0 && (
                <tr><td colSpan={4} style={{ padding: 32, textAlign: 'center', color: 'var(--text3)' }}>
                  <div className="table-empty-msg">Không có lệnh hàng gỗ / sofa nào đang chạy</div>
                </td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

function LapRapDetail({ row, readOnly, poCode, piCode, onBack }: {
  row: Row; readOnly: boolean; poCode: string; piCode?: string | null; onBack: () => void
}) {
  const isMobile = useIsMobile()
  const { data, isLoading, error, refetch } = useFetch(() => getAssembly(row.ref), [row.ref.itemId])
  const [qty, setQty] = useState('')
  const [day, setDay] = useState(todayVn())
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState('')

  const remaining = Math.max(0, (data?.orderQty ?? 0) - (data?.assembledSets ?? 0))
  // 12/12/2026: không lắp quá số bộ đủ mảnh đã về kho thành phẩm (BE tính, chặn lại lúc lưu).
  const maxNow = Math.min(remaining, data?.maxAssemblable ?? remaining)
  const n = Number(qty)
  const canSave = !saving && Number.isInteger(n) && n > 0 && n <= maxNow

  const save = async () => {
    if (!canSave) return
    setSaving(true); setMsg('')
    try {
      await recordAssembly(row.ref, { setsAssembled: n, assembledOn: day === todayVn() ? undefined : day, note: note.trim() || undefined })
      setQty(''); setNote('')
      await refetch()
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Không lưu được số lắp ráp')
    } finally { setSaving(false) }
  }

  const cancel = async (id: string) => {
    const reason = window.prompt('Lý do huỷ lần báo này (vd báo nhầm số):')
    if (!reason || reason.trim().length < 3) return
    try { await cancelAssembly(id, reason.trim()); await refetch() } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Không huỷ được')
    }
  }

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16, flexWrap: 'wrap' }}>
        <button onClick={onBack} style={backBtn}><ChevronLeft size={15} /> Quay lại</button>
        <div>
          <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>
            {row.pf.mfgProduct?.factoryCode}
            {row.pf.mfgProduct?.name && <span style={{ fontWeight: 400, color: 'var(--text2)', marginLeft: 6 }}>— {row.pf.mfgProduct.name}</span>}
          </h2>
          <div style={{ fontSize: 13, color: 'var(--text3)', marginTop: 2 }}>PO: {poCode} · Lệnh: <LenhCode piCode={piCode} fallback="—" /></div>
        </div>
      </div>

      {isLoading ? <LoadingState /> : error ? <LoadErrorState error={error} onRetry={refetch} /> : data && (
        <>
          <div style={{ display: 'flex', gap: 24, marginBottom: 16, fontSize: 14 }}>
            <span>Tổng: <b>{data.orderQty}</b> bộ</span>
            <span>Đã lắp: <b style={{ color: 'var(--fg-16a34a)' }}>{data.assembledSets}</b></span>
            <span>Còn lại: <b style={{ color: remaining > 0 ? 'var(--fg-d97706)' : 'var(--fg-16a34a)' }}>{remaining}</b></span>
            {data.setsReadyByPieces != null && (
              <span title={data.limitingPieceName ? `Mảnh ít nhất so với định mức: ${data.limitingPieceName}` : undefined}>
                Đủ mảnh ở kho: <b>{data.setsReadyByPieces}</b> bộ · Lắp được tối đa: <b style={{ color: maxNow > 0 ? 'var(--text)' : 'var(--fg-dc2626)' }}>{maxNow}</b>
              </span>
            )}
          </div>
          {remaining > 0 && maxNow < remaining && data.limitingPieceName && (
            <div style={{ fontSize: 12, color: 'var(--text3)', margin: '-8px 0 12px' }}>
              Chưa đủ mảnh về kho thành phẩm: mảnh &quot;{data.limitingPieceName}&quot; chỉ đủ cho {data.setsReadyByPieces} bộ. Chuyển thêm mảnh về kho rồi mới lắp tiếp được.
            </div>
          )}

          {!readOnly && remaining > 0 && (
            <div style={{ display: 'flex', gap: 10, alignItems: 'flex-end', flexWrap: 'wrap', marginBottom: 16, padding: 12, border: '1px solid var(--border)', borderRadius: 10, background: 'var(--surface)' }}>
              <div><label style={lbl}>Số bộ lắp xong *</label>
                <input type="number" min={1} max={maxNow} value={qty} onChange={e => setQty(e.target.value)} style={{ ...inp, width: 120 }} placeholder={`≤ ${maxNow}`} /></div>
              <div><label style={lbl}>Ngày lắp</label>
                <input type="date" value={day} max={todayVn()} onChange={e => setDay(e.target.value)} style={{ ...inp, width: 160 }} /></div>
              <div style={{ flex: 1, minWidth: 180 }}><label style={lbl}>Ghi chú</label>
                <input value={note} onChange={e => setNote(e.target.value)} style={inp} maxLength={500} /></div>
              <button onClick={() => { void save() }} disabled={!canSave} style={{ ...primaryBtn, opacity: canSave ? 1 : 0.5, cursor: canSave ? 'pointer' : 'not-allowed' }}>
                {saving ? 'Đang lưu...' : 'Lưu'}
              </button>
              {!!qty && n > remaining && <div style={{ width: '100%', color: 'var(--fg-dc2626)', fontSize: 12 }}>Vượt số bộ còn lại ({remaining})</div>}
              {!!qty && n <= remaining && n > maxNow && (
                <div style={{ width: '100%', color: 'var(--fg-dc2626)', fontSize: 12 }}>
                  Vượt số bộ đủ mảnh ở kho thành phẩm - lắp được tối đa {maxNow} bộ{data.limitingPieceName ? ` (thiếu mảnh "${data.limitingPieceName}")` : ''}
                </div>
              )}
            </div>
          )}
          {msg && <div role="alert" style={{ color: 'var(--fg-c62828)', fontSize: 13, marginBottom: 12 }}>{msg}</div>}

          {isMobile ? (
            <MobileListCards emptyText="Chưa báo lắp ráp lần nào" items={data.records.map(r => ({
              key: r.id,
              title: <span style={{ textDecoration: r.cancelledAt ? 'line-through' : undefined, color: r.cancelledAt ? 'var(--text3)' : undefined }}>{format(new Date(`${r.assembledOn}T00:00:00`), 'dd/MM/yyyy')} · <b>{r.setsAssembled} bộ</b></span>,
              aside: !readOnly && !r.cancelledAt ? <button onClick={() => { void cancel(r.id) }} style={linkBtn}>Huỷ</button> : undefined,
              subtitle: r.cancelledAt ? `Đã huỷ: ${r.cancelReason ?? ''}` : (r.note || undefined),
              meta: [{ label: 'Người báo', value: r.reportedByName }],
            }))} />
          ) : (
          <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, overflowX: 'auto' }}>
            <table style={{ width: '100%', minWidth: 560, borderCollapse: 'collapse', fontSize: 13 }}>
              <thead><tr style={{ background: 'var(--surface2)', textAlign: 'left' }}>
                <th style={th}>Ngày lắp</th><th style={{ ...th, textAlign: 'right' }}>Số bộ</th><th style={th}>Người báo</th><th style={th}>Ghi chú</th><th style={th}></th>
              </tr></thead>
              <tbody>
                {data.records.map(r => (
                  <tr key={r.id} style={{ borderTop: '1px solid var(--border)', color: r.cancelledAt ? 'var(--text3)' : undefined, textDecoration: r.cancelledAt ? 'line-through' : undefined }}>
                    <td style={td}>{format(new Date(`${r.assembledOn}T00:00:00`), 'dd/MM/yyyy')}</td>
                    <td style={{ ...td, textAlign: 'right', fontWeight: 700 }}>{r.setsAssembled}</td>
                    <td style={td}>{r.reportedByName}</td>
                    <td style={td}>{r.cancelledAt ? `Đã huỷ: ${r.cancelReason ?? ''}` : (r.note ?? '')}</td>
                    <td style={td}>{!readOnly && !r.cancelledAt && (
                      <button onClick={() => { void cancel(r.id) }} style={linkBtn}>Huỷ</button>
                    )}</td>
                  </tr>
                ))}
                {data.records.length === 0 && (
                  <tr><td colSpan={5} style={{ padding: 24, textAlign: 'center', color: 'var(--text3)' }}>Chưa báo lắp ráp lần nào</td></tr>
                )}
              </tbody>
            </table>
          </div>
          )}
        </>
      )}
    </div>
  )
}

const th: React.CSSProperties = { padding: '9px 12px', fontWeight: 600, fontSize: 12, color: 'var(--text2)' }
const td: React.CSSProperties = { padding: '8px 12px', color: 'var(--text)' }
const lbl: React.CSSProperties = { display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text2)', marginBottom: 4 }
const inp: React.CSSProperties = { width: '100%', padding: '8px 10px', border: '1px solid var(--border)', borderRadius: 8, fontSize: 13, background: 'var(--surface)', color: 'var(--text)', boxSizing: 'border-box' }
const backBtn: React.CSSProperties = { display: 'inline-flex', alignItems: 'center', gap: 5, padding: '6px 12px', fontSize: 13, border: '1px solid var(--border)', borderRadius: 8, background: 'var(--surface2)', color: 'var(--text)', cursor: 'pointer' }
const primaryBtn: React.CSSProperties = { padding: '8px 20px', fontSize: 13, fontWeight: 600, border: 'none', borderRadius: 8, background: 'var(--bg-e65100)', color: '#fff' }
const linkBtn: React.CSSProperties = { background: 'none', border: 'none', color: 'var(--fg-c62828)', cursor: 'pointer', fontSize: 12, fontWeight: 600 }
