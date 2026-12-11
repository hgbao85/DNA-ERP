'use client'
// Tab "Thiếu theo ngày" của "Vật tư cần về" (bản demo, CHỈ XEM): vật tư nào sẽ thiếu cho cả xưởng trong N ngày tới.
// BE (`GET /materials-shortage`) tính sẵn; FE chỉ lọc, tô màu và trình bày.
import { useState } from 'react'
import { PackageCheck } from 'lucide-react'
import { useFetch } from '../../../hooks/useFetch'
import { useIsCompact } from '../../../hooks/useMediaQuery'
import { getMaterialsShortage, type MaterialShortageRow } from '../../../services/materials-shortage-api'
import EmptyState from '../../../components/EmptyState'
import LoadErrorState from '../../../components/LoadErrorState'
import LoadingState from '../../../components/LoadingState'
import RefreshButton from '../../../components/RefreshButton'
import { pageTitle, pageSubtitle } from '../../../styles/typography'
import { th, td, tableWrap } from '../../../styles/table'
import { fmtDayMonth, fmtQty } from './vatTuCanVe'
import {
  DEFAULT_HORIZON, HORIZON_OPTIONS, filterRows, isFreshFor, materialSubline, negativeStockNote, overdueText, poolSubline, qtyWithUnit, shortTone, summaryText, type ShortTone,
} from './thieuVatTuModel'

const TONE_COLOR: Record<ShortTone, string> = { urgent: 'var(--fg-c62828)', soon: 'var(--amber)', none: 'var(--text3)' }
const label: React.CSSProperties = { fontSize: 11, color: 'var(--text3)' }

function ShortDay({ row, today }: { row: MaterialShortageRow; today: string }) {
  const tone = shortTone(row.firstShortDay, today)
  if (tone === 'none') return <span style={{ color: 'var(--text3)' }}>—</span>
  return <span style={{ color: TONE_COLOR[tone], fontWeight: tone === 'urgent' ? 800 : 600, whiteSpace: 'nowrap' }}>{fmtDayMonth(row.firstShortDay)}</span>
}

function ShortQty({ row, today }: { row: MaterialShortageRow; today: string }) {
  const tone = shortTone(row.firstShortDay, today)
  if (tone === 'none') return <span style={{ color: 'var(--text3)' }}>—</span>
  return <span style={{ color: 'var(--fg-c62828)', fontWeight: 700, whiteSpace: 'nowrap' }}>{qtyWithUnit(row.shortQty, row.unit)}</span>
}

/** Dòng phụ đỏ "X quá hạn nhập" dưới số đã đặt chưa về (không hiện khi không có hàng quá hạn). */
function OverdueNote({ row }: { row: MaterialShortageRow }) {
  const t = overdueText(row)
  if (!t) return null
  return <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--fg-c62828)' }}>{t}</div>
}

function MaterialName({ row }: { row: MaterialShortageRow }) {
  const sub = materialSubline(row)
  const pool = poolSubline(row)
  const negative = negativeStockNote(row)
  return (
    <div style={{ minWidth: 0 }}>
      <div style={{ fontWeight: 600, overflowWrap: 'anywhere', color: negative ? 'var(--fg-c62828)' : undefined }}>{row.code} · {row.name}</div>
      {pool && <div style={{ ...label, overflowWrap: 'anywhere' }}>{pool}</div>}
      {sub && <div style={label}>{sub}</div>}
      {negative && <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--fg-c62828)' }}>{negative}</div>}
    </div>
  )
}

/** Chi tiết khi bấm dòng: lệnh dùng vật tư + dòng thời gian cung / cầu. */
function Detail({ row }: { row: MaterialShortageRow }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14, fontSize: 12 }}>
      <div>
        <div style={{ ...label, marginBottom: 4, fontWeight: 600 }}>Lệnh dùng vật tư này</div>
        {row.lenhs.length === 0 ? <div style={{ color: 'var(--text3)' }}>Không có lệnh nào.</div> : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', minWidth: 320, borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ textAlign: 'left', color: 'var(--text3)' }}>
                  <th style={{ padding: '4px 8px', fontWeight: 600 }}>Lệnh</th>
                  <th style={{ padding: '4px 8px', fontWeight: 600 }}>Ngày cần</th>
                  <th style={{ padding: '4px 8px', fontWeight: 600, textAlign: 'right' }}>Cần</th>
                  <th style={{ padding: '4px 8px', fontWeight: 600, textAlign: 'right' }}>Thiếu</th>
                </tr>
              </thead>
              <tbody>
                {row.lenhs.map((l) => (
                  <tr key={`${l.piId}-${l.lenhCode}-${l.needDay}`} style={{ borderTop: '1px solid var(--border)' }}>
                    <td style={{ padding: '4px 8px', fontWeight: 600 }}>{l.lenhCode}</td>
                    <td style={{ padding: '4px 8px', whiteSpace: 'nowrap' }}>{fmtDayMonth(l.needDay)}</td>
                    <td style={{ padding: '4px 8px', textAlign: 'right' }}>{fmtQty(l.needQty)}</td>
                    <td style={{ padding: '4px 8px', textAlign: 'right', fontWeight: l.shortQty > 0 ? 700 : 400, color: l.shortQty > 0 ? 'var(--fg-c62828)' : 'var(--text3)' }}>
                      {l.shortQty > 0 ? fmtQty(l.shortQty) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <div>
        {overdueText(row) && (
          <div style={{ color: 'var(--fg-c62828)', fontWeight: 600, marginBottom: 10 }}>
            Đã đặt chưa về {qtyWithUnit(row.incomingOrdered, row.unit)}, trong đó {overdueText(row)} (không tính là sẽ về).
          </div>
        )}
        <div style={{ ...label, marginBottom: 4, fontWeight: 600 }}>Theo ngày ({row.unit})</div>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', minWidth: 320, borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ textAlign: 'left', color: 'var(--text3)' }}>
                <th style={{ padding: '4px 8px', fontWeight: 600 }}>Ngày</th>
                <th style={{ padding: '4px 8px', fontWeight: 600, textAlign: 'right' }}>Cần</th>
                <th style={{ padding: '4px 8px', fontWeight: 600, textAlign: 'right' }}>Có</th>
                <th style={{ padding: '4px 8px', fontWeight: 600, textAlign: 'right' }}>Còn lại</th>
              </tr>
            </thead>
            <tbody>
              {row.timeline.map((p) => (
                <tr key={p.day} style={{ borderTop: '1px solid var(--border)' }}>
                  <td style={{ padding: '4px 8px', whiteSpace: 'nowrap' }}>{fmtDayMonth(p.day)}</td>
                  <td style={{ padding: '4px 8px', textAlign: 'right' }}>{fmtQty(p.demand)}</td>
                  <td style={{ padding: '4px 8px', textAlign: 'right' }}>{fmtQty(p.supply)}</td>
                  <td style={{ padding: '4px 8px', textAlign: 'right', fontWeight: p.balance < 0 ? 700 : 400, color: p.balance < 0 ? 'var(--fg-c62828)' : 'var(--text)' }}>
                    {fmtQty(p.balance)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

function ShortageCard({ row, today, open, onToggle, horizonDays }: { row: MaterialShortageRow; today: string; open: boolean; onToggle: () => void; horizonDays: number }) {
  const tone = shortTone(row.firstShortDay, today)
  const red = tone === 'urgent' || !!row.negativeStock
  return (
    <div style={{
      background: 'var(--surface)', border: `1px solid ${red ? 'rgba(198, 40, 40, 0.45)' : 'var(--border)'}`,
      borderLeft: red ? '4px solid var(--bg-c62828)' : undefined, borderRadius: 12, padding: '12px 14px',
      display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0,
    }}>
      <button onClick={onToggle} aria-expanded={open} style={{ all: 'unset', cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }}>
        <MaterialName row={row} />
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'baseline' }}>
          <div>
            <div style={label}>Thiếu từ ngày</div>
            <div style={{ fontSize: 14 }}><ShortDay row={row} today={today} /></div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={label}>Thiếu</div>
            <div style={{ fontSize: 16 }}><ShortQty row={row} today={today} /></div>
          </div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px 12px', fontSize: 12 }}>
          <div><span style={label}>Tồn </span>{fmtQty(row.onHand)}</div>
          <div><span style={label}>Đã đặt chưa về </span>{fmtQty(row.incomingOrdered)}<OverdueNote row={row} /></div>
          <div><span style={label}>Chưa đặt mua </span>{fmtQty(row.incomingNotOrdered)}</div>
          <div><span style={label}>Cần trong {horizonDays} ngày </span>{fmtQty(row.demandInHorizon)}</div>
        </div>
      </button>
      {open && <div style={{ borderTop: '1px solid var(--border)', paddingTop: 10 }}><Detail row={row} /></div>}
    </div>
  )
}

export default function ThieuVatTuView({ tabs }: { tabs?: React.ReactNode } = {}) {
  const isCompact = useIsCompact()
  const [horizonDays, setHorizonDays] = useState<number>(DEFAULT_HORIZON)
  const [onlyShort, setOnlyShort] = useState(true)
  const [search, setSearch] = useState('')
  const [openKey, setOpenKey] = useState<string | null>(null)

  const { data, isLoading, error, refetch } = useFetch(() => getMaterialsShortage(horizonDays), [horizonDays])
  // useFetch giữ data cũ khi đổi lựa chọn: chỉ hiện số khi data đúng số ngày đang chọn.
  const fresh = isFreshFor(data, horizonDays) ? data : null
  const rows = fresh ? filterRows(fresh.rows, onlyShort, search) : []
  const today = fresh?.today ?? ''

  const controls = (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 12 }}>
      <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, color: 'var(--text2)', whiteSpace: 'nowrap' }}>
        Nhìn trước
        <select
          value={horizonDays}
          onChange={(e) => { setHorizonDays(Number(e.target.value)); setOpenKey(null) }}
          style={{ height: 36, padding: '0 8px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text)', fontSize: 13 }}
        >
          {HORIZON_OPTIONS.map((d) => <option key={d} value={d}>{d} ngày</option>)}
        </select>
      </label>
      <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, color: 'var(--text2)', cursor: 'pointer', minHeight: 36, whiteSpace: 'nowrap' }}>
        <input type="checkbox" style={{ width: 18, height: 18, flexShrink: 0 }} checked={onlyShort} onChange={(e) => setOnlyShort(e.target.checked)} />
        Chỉ vật tư thiếu
      </label>
      <input
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Tìm mã / tên vật tư"
        aria-label="Tìm mã hoặc tên vật tư"
        style={{ height: 36, padding: '0 10px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text)', fontSize: 13, flex: '1 1 180px', minWidth: 0, maxWidth: 280 }}
      />
      <RefreshButton onRefresh={refetch} loading={isLoading} style={{ minHeight: 36 }} />
    </div>
  )

  let body: React.ReactNode
  if (error && !fresh) body = <LoadErrorState error={error} onRetry={refetch} />
  else if (!fresh) body = <LoadingState />
  else if (rows.length === 0) {
    body = <EmptyState icon={<PackageCheck size={32} style={{ opacity: 0.4, marginBottom: 8 }} />} message={onlyShort && !search.trim() ? `Không có vật tư nào thiếu trong ${horizonDays} ngày tới.` : 'Không có vật tư nào khớp.'} />
  } else if (isCompact) {
    body = (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {rows.map((r) => <ShortageCard key={r.key} row={r} today={today} horizonDays={horizonDays} open={openKey === r.key} onToggle={() => setOpenKey(openKey === r.key ? null : r.key)} />)}
      </div>
    )
  } else {
    body = (
      <div style={tableWrap}>
        <table style={{ width: '100%', minWidth: 980, borderCollapse: 'collapse', fontSize: 13 }}>
          <thead>
            <tr style={{ background: 'var(--surface2)', textAlign: 'left' }}>
              <th style={th}>Vật tư</th>
              <th style={{ ...th, textAlign: 'right' }}>Tồn</th>
              <th style={{ ...th, textAlign: 'right' }}>Đã đặt chưa về</th>
              <th style={{ ...th, textAlign: 'right' }}>Chưa đặt mua</th>
              <th style={{ ...th, textAlign: 'right' }}>Cần trong {horizonDays} ngày</th>
              <th style={th}>Thiếu từ ngày</th>
              <th style={{ ...th, textAlign: 'right' }}>Thiếu</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const open = openKey === r.key
              const tone = shortTone(r.firstShortDay, today)
              return [
                <tr
                  key={r.key}
                  onClick={() => setOpenKey(open ? null : r.key)}
                  style={{ borderTop: '1px solid var(--border)', cursor: 'pointer', verticalAlign: 'top', boxShadow: tone === 'urgent' || r.negativeStock ? 'inset 3px 0 0 var(--bg-c62828)' : undefined }}
                >
                  <td style={td}><MaterialName row={r} /></td>
                  <td style={{ ...td, textAlign: 'right' }}>{fmtQty(r.onHand)}</td>
                  <td style={{ ...td, textAlign: 'right' }}>{fmtQty(r.incomingOrdered)}<OverdueNote row={r} /></td>
                  <td style={{ ...td, textAlign: 'right' }}>{fmtQty(r.incomingNotOrdered)}</td>
                  <td style={{ ...td, textAlign: 'right' }}>{fmtQty(r.demandInHorizon)}</td>
                  <td style={td}><ShortDay row={r} today={today} /></td>
                  <td style={{ ...td, textAlign: 'right' }}><ShortQty row={r} today={today} /></td>
                </tr>,
                open && (
                  <tr key={`${r.key}-detail`} style={{ background: 'var(--surface2)' }}>
                    <td colSpan={7} style={{ padding: '12px 14px' }}><Detail row={r} /></td>
                  </tr>
                ),
              ]
            })}
          </tbody>
        </table>
      </div>
    )
  }

  return (
    <div>
      <div style={{ marginBottom: 12 }}>
        <div style={pageTitle}>Thiếu vật tư theo ngày</div>
        <div style={pageSubtitle}>Vật tư nào sẽ thiếu cho cả xưởng trong những ngày tới · chỉ xem</div>
      </div>
      {tabs}
      {controls}
      {fresh && <div style={{ fontSize: 13, fontWeight: 600, color: fresh.rows.some((r) => r.firstShortDay) ? 'var(--fg-c62828)' : 'var(--text2)', marginBottom: 12 }}>{summaryText(fresh.rows, horizonDays)}</div>}
      {body}
      {fresh && fresh.notes.length > 0 && (
        <ul style={{ margin: '14px 0 0', paddingLeft: 18, fontSize: 12, color: 'var(--text3)', lineHeight: 1.5 }}>
          {fresh.notes.map((n) => <li key={n}>{n}</li>)}
        </ul>
      )}
    </div>
  )
}
