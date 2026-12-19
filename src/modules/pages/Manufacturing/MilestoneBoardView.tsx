import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { RefreshCw, Search, X } from 'lucide-react'
import { useFetch } from '../../../hooks/useFetch'
import { useIsMobile } from '../../../hooks/useMediaQuery'
import { useRealtimeRefetch } from '../../../realtime/hooks'
import { focusAttr } from '../../../utils/notificationLink'
import LoadingState from '../../../components/LoadingState'
import LoadErrorState from '../../../components/LoadErrorState'
import { BossPageHeader, NoteList } from '../Boss/bossUi'
import { buttonStyle } from '../../../components/ui/Button'
import FilterPills from '../../../components/FilterPills'
import { tableWrap, tableScrollBox, stickyHeaderRow, emptyBox } from '../../../styles/table'
import {
  getMilestoneBoard,
  type MilestoneBoard,
  type MilestoneCell,
  type MilestoneKey,
  type MilestoneRow,
  type MilestoneStatus,
} from '../../../services/milestone-board-api'

// "Bảng mốc" (2026-10-29, changelog BE 2026-09-25 mục 32.24): mỗi dòng SKU đang chạy × 9 mốc, tô màu theo trạng thái BE tính
// so với hạn ĐÃ LƯU. Ở trong trang "Tổng hợp lệnh SX" (?view=moc - link tin sáng/cảnh báo hạn giao mở thẳng vào đây).

// `border`: 2 trạng thái không có nền màu - "Chưa biết" (nguồn tiến độ lỗi) viền vàng đứt cho khỏi lẫn với "Chưa đặt hạn".
const STATUS_META: Record<MilestoneStatus, { label: string; color: string; bg: string; border?: string }> = {
  LATE: { label: 'Trễ', color: 'var(--red)', bg: 'var(--red-bg)' },
  DUE_SOON: { label: 'Sắp tới hạn', color: 'var(--amber)', bg: 'var(--amber-bg)' },
  ON_TRACK: { label: 'Đúng hạn', color: 'var(--blue)', bg: 'var(--blue-bg)' },
  DONE: { label: 'Xong', color: 'var(--green)', bg: 'var(--green-bg)' },
  NO_DEADLINE: { label: 'Chưa đặt hạn', color: 'var(--text3)', bg: 'var(--surface2)' },
  UNKNOWN: { label: 'Chưa biết', color: 'var(--text2)', bg: 'transparent', border: '1px dashed var(--amber)' },
  NA: { label: 'Không cần', color: 'var(--text3)', bg: 'transparent' },
}
const LEGEND: MilestoneStatus[] = ['LATE', 'DUE_SOON', 'ON_TRACK', 'DONE', 'NO_DEADLINE', 'UNKNOWN', 'NA']
const ATTENTION = new Set<MilestoneStatus>(['LATE', 'DUE_SOON'])

const ddmm = (day: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}`
const ddmmyyyy = (day: string) => `${ddmm(day)}/${day.slice(0, 4)}`

// "N SKU · a đang chạy · b chưa bắt đầu · c tạm dừng" (19/12/2026): bảng gồm cả SKU chưa bắt đầu / tạm dừng nên không ghi chung "đang chạy".
function skuSummaryText(rows: MilestoneRow[]): string {
  const active = rows.filter(r => r.floorStage === 'ACTIVE').length
  const pending = rows.filter(r => r.floorStage === 'PENDING').length
  const paused = rows.filter(r => r.floorStage === 'PAUSED').length
  const parts = [`${rows.length} SKU`]
  if (active > 0) parts.push(`${active} đang chạy`)
  if (pending > 0) parts.push(`${pending} chưa bắt đầu`)
  if (paused > 0) parts.push(`${paused} tạm dừng`)
  return parts.join(' · ')
}

function cellText(c: MilestoneCell): string {
  switch (c.status) {
    case 'LATE': return `Trễ ${-(c.daysLeft ?? 0)} ngày`
    case 'DUE_SOON': return c.daysLeft === 0 ? 'Hôm nay' : `Còn ${c.daysLeft} ngày`
    case 'ON_TRACK': return `Còn ${c.daysLeft} ngày`
    // Hạn giao "xong" chỉ nghĩa là đã đóng gói đủ - app chưa theo dõi việc giao.
    case 'DONE': return c.key === 'HAN_GIAO' ? 'Đã đóng đủ' : 'Xong'
    case 'NO_DEADLINE': return 'Chưa đặt hạn'
    case 'UNKNOWN': return 'Chưa biết'
    case 'NA': return '—'
  }
}

/** Động từ cho % của từng mốc: mua hàng là hàng đã về, Đan là đã nhận về (Q2, 32.27), đóng gói là đã đóng. */
function percentVerb(c: MilestoneCell): string {
  if (c.key === 'MUA_VT_KHUNG' || c.key === 'MUA_VT_CON_LAI') return 'đã về'
  if (c.key === 'DAN') return 'đã nhận về'
  if (c.key === 'DONG_GOI' || c.key === 'HAN_GIAO') return 'đã đóng'
  return 'đã làm'
}

/** Tóm tắt 1 ô (cho trình đọc màn hình): trạng thái, hạn, % và lý do (vật tư chưa về đủ / số đã làm). Lý do đã có % thì không lặp lại. */
function cellTitle(c: MilestoneCell): string {
  const parts = [`${c.label}: ${c.status === 'DONE' ? cellText(c) : STATUS_META[c.status].label}`]
  if (c.deadline && c.status !== 'NA') parts.push(`hạn ${ddmmyyyy(c.deadline)}`)
  if (c.status !== 'DONE' && c.status !== 'NA' && c.percent > 0 && !c.reason?.includes(`${c.percent}%`)) {
    parts.push(`${percentVerb(c)} ${c.percent}%`)
  }
  return parts.join(' · ') + (c.reason ? `\n${c.reason}` : '')
}

/** Phần A – Đợt 3: ô Phôi / Đóng gói ghi thêm ngày BẮT ĐẦU đã lưu (chữ nhỏ mờ), chỉ khi có. */
function startOf(row: MilestoneRow, key: MilestoneKey): string | null {
  if (key === 'PHOI') return row.phoiStart ?? null
  if (key === 'DONG_GOI') return row.packagingStart ?? null
  return null
}

// Ô mốc cùng 1 cỡ (2026-11-12): cột rộng đều (bảng tableLayout fixed) và ô cao cố định đủ 3 dòng (chữ · ngày/% · Bắt đầu) -
// trước đây cột co giãn theo chữ và ô có dòng "Bắt đầu" cao hơn nên bảng nhìn lởm chởm.
// 02/12/2026: 104 -> 100 và cột đầu 170 -> 150 để đủ 10 mốc trong màn 1440 px (trước tràn 38 px, cột Hạn giao bị đẩy ra
// ngoài khung); màn hẹp hơn vẫn cuộn ngang nhưng cột Hạn giao ghim bên phải (STICKY_KEY).
const CELL_COL_W = 100
const FIRST_COL_W = 150
const CELL_H = 58
/** Mốc luôn nhìn thấy khi bảng phải cuộn ngang - Giám đốc cần nhất (BE milestone-board.rules.ts MILESTONES). */
const STICKY_KEY = 'HAN_GIAO'
const stickyRight = (bg: string): CSSProperties => ({ position: 'sticky', right: 0, zIndex: 1, background: bg, boxShadow: '-6px 0 6px -6px rgba(0,0,0,.25)' })

/** Ô mốc là NÚT (2026-11-12): bấm mở khung chi tiết (CellDetail) thay cho chú thích khi rê chuột - con trỏ dấu "?" khó hiểu,
 *  và màn cảm ứng không rê chuột được nên trước đây không xem được lý do. */
function StatusCell({ cell, start, active, onOpen }: { cell: MilestoneCell; start?: string | null; active: boolean; onOpen: (rect: DOMRect) => void }) {
  const meta = STATUS_META[cell.status]
  const showPct = cell.status !== 'DONE' && cell.status !== 'NA' && cell.status !== 'UNKNOWN' && cell.percent > 0
  // Mốc "Không cần" có ngày lưu sẵn cũng không hiện - ngày đó không có ý nghĩa gì.
  const showDate = !!cell.deadline && cell.status !== 'NA'
  return (
    <button
      type="button"
      data-milestone-cell
      aria-label={cellTitle(cell)}
      aria-haspopup="dialog"
      aria-expanded={active}
      onClick={(e) => onOpen(e.currentTarget.getBoundingClientRect())}
      style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 1, width: '100%', height: CELL_H, overflow: 'hidden', font: 'inherit', background: meta.bg, color: meta.color, border: meta.border ?? 'none', borderRadius: 6, padding: '4px 6px', textAlign: 'center', lineHeight: 1.25, cursor: 'pointer', outline: active ? '2px solid var(--fg-1d4ed8)' : undefined, outlineOffset: 1 }}
    >
      <div style={{ fontSize: 13, fontWeight: ATTENTION.has(cell.status) ? 700 : 600, whiteSpace: 'nowrap' }}>{cellText(cell)}</div>
      {(showDate || showPct) && (
        <div style={{ fontSize: 12, opacity: 0.85, whiteSpace: 'nowrap' }}>
          {showDate ? ddmm(cell.deadline!) : ''}{showDate && showPct ? ' · ' : ''}{showPct ? `${cell.percent}%` : ''}
        </div>
      )}
      {start && <div style={{ fontSize: 11, opacity: 0.7, whiteSpace: 'nowrap' }}>Bắt đầu {ddmm(start)}</div>}
    </button>
  )
}

type OpenDetail = { row: MilestoneRow; cell: MilestoneCell; rect: DOMRect }

const DETAIL_W = 300

/** Khung chi tiết 1 ô mốc, neo cạnh ô vừa bấm (position fixed để khung cuộn của bảng không cắt mất). Đóng khi bấm ra ngoài,
 *  bấm lại đúng ô đó, nhấn Esc, cuộn hoặc đổi cỡ cửa sổ (ô đã dời chỗ thì khung neo sai). */
function CellDetail({ detail, onClose }: { detail: OpenDetail; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      const t = e.target as Element | null
      // Bấm vào một ô mốc: để onClick của ô tự mở / đóng (bấm lại đúng ô đang mở = đóng).
      if (ref.current?.contains(t) || t?.closest?.('[data-milestone-cell]')) return
      onClose()
    }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    window.addEventListener('scroll', onClose, true)
    window.addEventListener('resize', onClose)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
      window.removeEventListener('scroll', onClose, true)
      window.removeEventListener('resize', onClose)
    }
  }, [onClose])

  const { row, cell, rect } = detail
  const start = startOf(row, cell.key)
  const showPct = cell.status !== 'DONE' && cell.status !== 'NA' && cell.status !== 'UNKNOWN' && cell.percent > 0
  const left = Math.max(8, Math.min(rect.left + rect.width / 2 - DETAIL_W / 2, window.innerWidth - DETAIL_W - 8))
  // Ô nằm nửa dưới màn hình thì mở khung lên trên cho khỏi tràn đáy.
  const below = rect.bottom < window.innerHeight * 0.6
  const pos: CSSProperties = below ? { top: rect.bottom + 6 } : { bottom: window.innerHeight - rect.top + 6 }
  const line = (k: string, v: ReactNode) => (
    <div style={{ display: 'flex', gap: 8, fontSize: 13, lineHeight: 1.45 }}>
      <span style={{ color: 'var(--text3)', minWidth: 64 }}>{k}</span>
      <span style={{ fontWeight: 600, whiteSpace: 'pre-wrap', wordBreak: 'break-word', minWidth: 0 }}>{v}</span>
    </div>
  )
  return (
    <div
      ref={ref}
      role="dialog"
      aria-label={`${cell.label} · ${row.skuCode}`}
      style={{ position: 'fixed', left, width: DETAIL_W, zIndex: 50, ...pos, background: 'var(--surface)', color: 'var(--text)', border: '1px solid var(--border)', borderRadius: 10, boxShadow: '0 8px 24px rgba(0,0,0,.18)', padding: '10px 12px' }}
    >
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 11.5, color: 'var(--text3)', wordBreak: 'break-word' }}>{row.lsxCode ?? row.piCode} · {row.skuCode}</div>
          <div style={{ fontWeight: 700, fontSize: 14 }}>{cell.label}</div>
        </div>
        <button type="button" onClick={onClose} aria-label="Đóng" style={{ border: 'none', background: 'transparent', color: 'var(--text3)', cursor: 'pointer', padding: 2, display: 'flex' }}><X size={16} /></button>
      </div>
      <div style={{ margin: '8px 0' }}><Chip status={cell.status}>{cellText(cell)}</Chip></div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        {cell.status === 'NA'
          ? line('Ghi chú', 'Mốc này không cần cho SKU này.')
          : line('Hạn', cell.deadline ? ddmmyyyy(cell.deadline) : 'Chưa đặt hạn')}
        {start && line('Bắt đầu', ddmmyyyy(start))}
        {showPct && line('Tiến độ', `${percentVerb(cell)} ${cell.percent}%`)}
        {cell.reason && line('Lý do', cell.reason)}
      </div>
    </div>
  )
}

function Chip({ status, children }: { status: MilestoneStatus; children: ReactNode }) {
  const meta = STATUS_META[status]
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11.5, fontWeight: 600, padding: '2px 8px', borderRadius: 20, background: meta.bg, color: meta.color, border: meta.border ?? 'none', whiteSpace: 'nowrap' }}>
      {children}
    </span>
  )
}

export default function MilestoneBoardView({ viewSwitch }: { viewSwitch: ReactNode }) {
  const isMobile = useIsMobile()
  // useFetch chỉ báo isLoading ở lần đầu - "Tải lại" tự giữ cờ, tắt khi chính lần gọi đó xong (thành công hay lỗi). Cách so bảng /
  // lỗi cũ trước đây kẹt "Đang tải…" khi 2 lần lỗi liền ra cùng 1 câu lỗi (review 32.27).
  const [reloading, setReloading] = useState(false)
  const { data, isLoading, error, refetch } = useFetch<MilestoneBoard>(
    () => getMilestoneBoard().finally(() => setReloading(false)),
    [],
  )
  // Tiến độ đổi ở nhiều phòng (mua hàng, xưởng, KCS, kho đan) - tải lại ngầm, gom 5 giây 1 lần vì mỗi lần BE tính lại cả bảng.
  // Bảng chỉ để xem, không có ô nhập nào bị đè khi tải lại.
  // 'floor' = công nhân báo sản lượng bằng QR tại máy (không đi qua 'production-batches'). Đóng gói không phát realtime - bấm Tải lại.
  useRealtimeRefetch(
    ['production-orders', 'production-invoices', 'purchase-proposals', 'steel-issues', 'production-batches', 'qc-reviews', 'weaving-issues', 'floor'],
    () => { void refetch() },
    { debounceMs: 5000 },
  )
  const [onlyAttention, setOnlyAttention] = useState(false)
  // Ô mốc đang mở khung chi tiết (bấm vào ô) - null = không mở.
  const [detail, setDetail] = useState<OpenDetail | null>(null)
  const closeDetail = useMemo(() => () => setDetail(null), [])
  const [search, setSearch] = useState('')
  const reload = () => {
    setReloading(true)
    void refetch()
  }

  const rows = useMemo(() => data?.rows ?? [], [data])
  const counts = useMemo(() => {
    const cells = rows.flatMap(r => r.milestones)
    return {
      late: cells.filter(c => c.status === 'LATE').length,
      dueSoon: cells.filter(c => c.status === 'DUE_SOON').length,
      attentionRows: rows.filter(r => ATTENTION.has(r.worst)).length,
    }
  }, [rows])
  const shown = useMemo(() => {
    const q = search.trim().toLowerCase()
    return rows.filter(r =>
      (!onlyAttention || ATTENTION.has(r.worst)) &&
      (!q || `${r.piCode} ${r.lsxCode ?? ''} ${r.displayCode ?? ''} ${r.skuCode} ${r.skuName ?? ''}`.toLowerCase().includes(q)))
  }, [rows, onlyAttention, search])
  const columns = rows[0]?.milestones.map(m => ({ key: m.key, label: m.label })) ?? []

  const refreshBtn = data ? (
          <button type="button" onClick={reload} disabled={reloading} title="Tải lại" aria-label="Tải lại" style={{ ...buttonStyle('secondary', 'md'), cursor: reloading ? 'wait' : 'pointer', opacity: reloading ? 0.7 : 1 }}>
            <RefreshCw size={13} />{reloading ? 'Đang tải…' : 'Tải lại'}
          </button>
  ) : null
  const subtitleNode = (<>
        {/* Chưa có bảng (đang tải / tải lỗi) thì chưa biết số SKU - không ghi "0 SKU" (test thật 32.27). */}
        {data ? skuSummaryText(rows) : isLoading ? 'Đang tải bảng mốc…' : 'Chưa tải được bảng mốc'}
        {counts.late > 0 && <span style={{ color: 'var(--red)', fontWeight: 700 }}> · {counts.late} mốc trễ</span>}
        {counts.dueSoon > 0 && <span style={{ color: 'var(--amber)', fontWeight: 700 }}> · {counts.dueSoon} mốc sắp tới hạn</span>}
        {data && <> · cập nhật lúc {new Date(data.generatedAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}</>}
</>)
  const header = (
    <>
    <BossPageHeader
      title="Tổng hợp lệnh SX"
      actions={isMobile ? undefined : refreshBtn}
      subtitle={isMobile ? undefined : subtitleNode}
    />
    {isMobile && (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 12 }}>
        <div style={{ flex: 1, minWidth: 0, fontSize: 13, color: 'var(--text2)' }}>{subtitleNode}</div>
        <div style={{ flexShrink: 0 }}>{refreshBtn}</div>
      </div>
    )}
    {viewSwitch}
    </>
  )

  if (isLoading && !data) return <div>{header}<LoadingState /></div>
  if (error && !data) return <div>{header}<LoadErrorState error={error} onRetry={refetch} /></div>

  return (
    <div>
      {header}
      {error && (
        // Đã có bảng từ lần trước mà lần tải lại lỗi: báo rõ đang xem số cũ, không im lặng (review 32.26).
        <div style={{ marginBottom: 12, padding: '8px 12px', borderRadius: 8, background: 'var(--red-bg)', color: 'var(--red)', fontSize: 12.5 }}>
          Không tải lại được bảng - đang hiện số lúc {new Date(data!.generatedAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}. Bấm Tải lại để thử lại.
        </div>
      )}
      {data && data.failedSources.length > 0 && (
        <div style={{ marginBottom: 12, padding: '8px 12px', borderRadius: 8, background: 'var(--amber-bg)', color: 'var(--amber)', fontSize: 12.5 }}>
          Không tải được một phần tiến độ ({data.failedSources.join(', ')}) - các mốc liên quan hiện &quot;Chưa biết&quot;. Bấm Tải lại để thử lại.
        </div>
      )}

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 10, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', maxWidth: '100%' }}>
          <FilterPills<'all' | 'attention'>
            options={[{ key: 'all', label: 'Tất cả' }, { key: 'attention', label: 'Cần chú ý' }]}
            active={onlyAttention ? 'attention' : 'all'}
            onChange={k => setOnlyAttention(k === 'attention')}
            countFor={k => (k === 'all' ? rows.length : counts.attentionRows)}
          />
        </div>
        <div style={{ position: 'relative', width: isMobile ? '100%' : 260 }}>
          <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text3)', pointerEvents: 'none' }} />
          <input type="text" value={search} onChange={e => setSearch(e.target.value)} placeholder="Tìm mã lệnh, LSX, SKU..."
            style={{ width: '100%', paddingLeft: 32, paddingRight: 10, paddingTop: 6, paddingBottom: 6, fontSize: 13, border: '1px solid var(--border)', borderRadius: 8, background: 'var(--surface)', color: 'var(--text)', boxSizing: 'border-box', outline: 'none' }} />
        </div>
      </div>

      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', marginBottom: 12, fontSize: 12, color: 'var(--text3)' }}>
        {LEGEND.map(s => (
          <span key={s} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12, color: 'var(--text2)', whiteSpace: 'nowrap' }}>
            <span aria-hidden style={{ width: 8, height: 8, borderRadius: '50%', flexShrink: 0, background: STATUS_META[s].bg === 'transparent' || STATUS_META[s].border ? 'transparent' : STATUS_META[s].color, border: `1.5px ${STATUS_META[s].border ? 'dashed' : 'solid'} ${STATUS_META[s].color}`, boxSizing: 'border-box' }} />
            {STATUS_META[s].label}
          </span>
        ))}
      </div>
      <div style={{ marginBottom: 12, fontSize: 12, color: 'var(--text3)' }}>
        <NoteList items={[
          <><b>Sắp tới hạn</b>: còn ≤ 2 ngày.</>,
          <><b>Hạn</b>: theo ngày đã lưu (&quot;Sửa thời hạn&quot;).</>,
          '2 mốc mua vật tư chưa lưu thì theo hạn Khung / Đóng gói rồi hạn PI.',
          'Hạn giao chưa lưu thì theo hạn PI.',
          ...(isMobile ? [] : ['Bấm vào ô để xem chi tiết.']),
        ]} />
      </div>

      {rows.length === 0 ? (
        <div style={emptyBox}>Chưa có SKU nào đang chạy (đã Sếp duyệt, chưa Kết thúc).</div>
      ) : shown.length === 0 ? (
        <div style={emptyBox}>Không có SKU nào khớp bộ lọc.</div>
      ) : isMobile ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {shown.map(r => <MobileCard key={r.itemId} row={r} />)}
        </div>
      ) : (
        <div style={{ ...tableWrap, ...tableScrollBox }}>
          <table style={{ width: '100%', minWidth: FIRST_COL_W + columns.length * CELL_COL_W, tableLayout: 'fixed', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              {/* zIndex 3 > ô Hạn giao ghim phải (zIndex 1): cùng mức thì thân bảng đứng sau trong DOM sẽ vẽ đè lên tiêu đề khi cuộn dọc (QA 03/12). */}
              <tr style={{ ...stickyHeaderRow, zIndex: 3 }}>
                <th style={{ padding: '9px 12px', textAlign: 'left', fontSize: 12, fontWeight: 600, color: 'var(--text2)', width: FIRST_COL_W }}>Mã lệnh · SKU</th>
                {columns.map(c => (
                  <th key={c.key} style={{ padding: '9px 4px', textAlign: 'center', fontSize: 12, fontWeight: 600, color: 'var(--text2)', ...(c.key === STICKY_KEY ? stickyRight('var(--surface2)') : null) }}>{c.label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shown.map(r => (
                // Cảnh báo "nguy cơ trễ hạn giao" (entity PRODUCTION_INVOICE_ITEM) mở vào đây thì nháy đúng dòng SKU.
                <tr key={r.itemId} {...focusAttr('PRODUCTION_INVOICE_ITEM', r.itemId)} style={{ borderTop: '1px solid var(--border)' }}>
                  <td style={{ padding: '8px 12px', verticalAlign: 'middle' }}>
                    <div style={{ fontWeight: 600, color: 'var(--fg-1d4ed8)' }}>{r.lsxCode ?? r.piCode}</div>
                    <div style={{ fontWeight: 600 }}>{r.skuCode}</div>
                    <div style={{ fontSize: 11.5, color: 'var(--text3)' }}>
                      ×{r.quantity.toLocaleString('vi-VN')}{r.floorStage === 'PENDING' ? ' · chưa bắt đầu' : r.floorStage === 'PAUSED' ? ' · tạm dừng' : ''}
                    </div>
                    {r.pendingDeadlineChange && <PendingChangeTag />}
                  </td>
                  {r.milestones.map(c => (
                    <td key={c.key} style={{ padding: '6px 4px', verticalAlign: 'middle', ...(c.key === STICKY_KEY ? stickyRight('var(--surface)') : null) }}>
                      <StatusCell
                        cell={c}
                        start={startOf(r, c.key)}
                        active={detail?.row.itemId === r.itemId && detail.cell.key === c.key}
                        onOpen={(rect) => setDetail(cur => (cur?.row.itemId === r.itemId && cur.cell.key === c.key ? null : { row: r, cell: c, rect }))}
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {detail && <CellDetail detail={detail} onClose={closeDetail} />}
    </div>
  )
}

// Phần A – Đợt 9 (YC2): nhãn vàng trên dòng SKU có yêu cầu đổi mốc đang chờ Sếp duyệt.
function PendingChangeTag() {
  return (
    <span style={{ display: 'inline-block', marginTop: 3, fontSize: 11, fontWeight: 600, padding: '2px 8px', borderRadius: 20, background: 'var(--amber-bg)', color: 'var(--amber)', whiteSpace: 'nowrap' }}>
      Chờ Sếp duyệt đổi mốc
    </span>
  )
}

// Điện thoại: 9 cột không vừa - mỗi SKU 1 thẻ, chỉ liệt kê mốc còn việc có hạn. Mốc xong/không cần và mốc chưa đặt hạn gộp
// thành 1 dòng mỗi loại (test thật 32.27: liệt kê cả mốc chưa đặt hạn kèm lý do làm thẻ rất cao).
function MobileCard({ row }: { row: MilestoneRow }) {
  const open = row.milestones.filter(m => m.status !== 'DONE' && m.status !== 'NA' && m.status !== 'NO_DEADLINE')
  const noDeadline = row.milestones.filter(m => m.status === 'NO_DEADLINE')
  const doneCount = row.milestones.filter(m => m.status === 'DONE').length
  const floorNote = row.floorStage === 'PENDING' ? 'chưa bắt đầu' : row.floorStage === 'PAUSED' ? 'tạm dừng' : null
  return (
    <div {...focusAttr('PRODUCTION_INVOICE_ITEM', row.itemId)} style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, padding: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'flex-start' }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontWeight: 600, color: 'var(--fg-1d4ed8)' }}>{row.lsxCode ?? row.piCode}</div>
          <div style={{ fontWeight: 600, wordBreak: 'break-word' }}>
            {row.skuCode} <span style={{ color: 'var(--text3)', fontWeight: 400 }}>×{row.quantity.toLocaleString('vi-VN')}{floorNote ? ` · ${floorNote}` : ''}</span>
          </div>
        </div>
        <Chip status={row.worst}>{STATUS_META[row.worst].label}</Chip>
      </div>
      {row.pendingDeadlineChange && <PendingChangeTag />}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 10 }}>
        {open.map(c => (
          <div key={c.key} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center', fontSize: 13 }}>
            <span style={{ minWidth: 0 }}>
              {c.label}
              {c.reason && <span style={{ display: 'block', fontSize: 11.5, color: 'var(--text3)', wordBreak: 'break-word' }}>{c.reason}</span>}
            </span>
            <span style={{ textAlign: 'right' }}>
              <Chip status={c.status}>{cellText(c)}{c.deadline ? ` · ${ddmm(c.deadline)}` : ''}</Chip>
              {startOf(row, c.key) && <span style={{ display: 'block', fontSize: 11, color: 'var(--text3)' }}>Bắt đầu {ddmm(startOf(row, c.key)!)}</span>}
            </span>
          </div>
        ))}
        {noDeadline.length > 0 && (
          <div style={{ fontSize: 12, color: 'var(--text3)' }}>Chưa đặt hạn: {noDeadline.map(m => m.label).join(', ')}.</div>
        )}
        {doneCount > 0 && <div style={{ fontSize: 12, color: 'var(--text3)' }}>{doneCount} mốc đã xong{open.length + noDeadline.length === 0 ? ', còn lại không cần' : ''}.</div>}
      </div>
    </div>
  )
}
