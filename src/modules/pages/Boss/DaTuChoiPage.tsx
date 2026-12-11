'use client'
// "Đã từ chối" của Giám đốc (10/12/2026, spec việc 7): xem lại mã hàng mới và lệnh sản xuất Giám đốc đã từ chối - ngày giờ, lý do, người bấm.
// Chỉ đọc, mới nhất trước, 50 dòng / trang. Lọc theo loại + khoảng ngày. Điện thoại: mỗi dòng là 1 thẻ.
import { useState, type CSSProperties } from 'react'
import { Ban } from 'lucide-react'
import { useIsMobile } from '../../../hooks/useMediaQuery'
import { useFetch } from '../../../hooks/useFetch'
import { getBossRejections, type BossRejectionKind, type BossRejectionRow } from '../../../services/boss-api'
import { errMsg } from '../../../utils/errors'
import EmptyState from '../../../components/EmptyState'
import LoadErrorState from '../../../components/LoadErrorState'
import LoadingState from '../../../components/LoadingState'
import RefreshButton from '../../../components/RefreshButton'
import { th, td } from '../../../styles/table'
import { BossPageHeader, Chip, Panel, Segmented, num, wrapText, mutedText as muted } from './bossUi'
import { fmtDateTimeVN } from './duyetDoiMoc'
import {
  buildRejectionQuery,
  mergeRejectionPages,
  rejectionEmptyText,
  rejectionLenhText,
  rejectionRangeError,
  rejectionReasonText,
  rejectionSkuMeta,
  rejectionSkuTitle,
  rejectionSourceLabel,
} from './bossModel'

const dateInput: CSSProperties = { height: 40, padding: '0 8px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text)', fontSize: 13, minWidth: 0 }

/** Phần "đối tượng" của 1 dòng: mã lệnh (nếu là lệnh) + từng SKU kèm số lượng / PO / khách. */
function SubjectCell({ r }: { r: BossRejectionRow }) {
  const src = rejectionSourceLabel(r)
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4, ...wrapText }}>
      {r.kind === 'LENH' && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', fontWeight: 700, ...wrapText }}>
          {r.lenhDisplayCode?.trim() ? <span>Lệnh {rejectionLenhText(r)}</span> : <Chip>Lệnh {rejectionLenhText(r)}</Chip>}
          {src && <Chip>({src})</Chip>}
        </div>
      )}
      {r.kind === 'SKU' && src && <div><Chip>({src})</Chip></div>}
      {r.skus.map((s, i) => {
        const meta = rejectionSkuMeta(s)
        return (
          <div key={`${s.skuCode}-${i}`} style={wrapText}>
            <div style={{ fontWeight: r.kind === 'SKU' ? 700 : 500 }}>{rejectionSkuTitle(s)}</div>
            {meta && <div style={muted}>{meta}</div>}
          </div>
        )
      })}
    </div>
  )
}

function RejectionCard({ r }: { r: BossRejectionRow }) {
  return (
    <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }}>
      <div style={{ fontSize: 12, color: 'var(--text2)', ...num }}>{fmtDateTimeVN(r.rejectedAt)}</div>
      <SubjectCell r={r} />
      <div style={{ fontSize: 13, ...wrapText }}><span style={muted}>Lý do: </span>{rejectionReasonText(r.reason)}</div>
      <div style={{ fontSize: 12, color: 'var(--text2)' }}>Người từ chối: {r.rejectedByName}</div>
    </div>
  )
}

export default function DaTuChoiPage() {
  const isMobile = useIsMobile()
  const [kind, setKind] = useState<BossRejectionKind>('SKU')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const rangeProblem = rejectionRangeError(from, to)
  // Trang đầu: tải lại khi đổi loại / khoảng ngày. Kết quả gắn `key` để không hiện nhầm dữ liệu của loại trước.
  const key = `${kind}|${from}|${to}`
  const { data: first, isLoading, error, refetch } = useFetch(
    async () => (rangeProblem ? null : { key, page: await getBossRejections(buildRejectionQuery(kind, from, to)) }),
    [kind, from, to],
  )
  const firstFresh = first && first.key === key ? first.page : null
  // Các trang "Xem thêm": gắn `key`, đổi bộ lọc thì tự bỏ.
  const [more, setMore] = useState<{ key: string; rows: BossRejectionRow[]; cursor: string | null } | null>(null)
  const [loadingMore, setLoadingMore] = useState(false)
  const [moreError, setMoreError] = useState<string | null>(null)
  const moreFresh = more && more.key === key ? more : null
  const rows = firstFresh ? mergeRejectionPages(firstFresh.rows, moreFresh?.rows ?? []) : []
  const nextCursor = moreFresh ? moreFresh.cursor : (firstFresh?.nextCursor ?? null)
  const loading = !rangeProblem && !firstFresh && !error

  const reload = () => { setMore(null); setMoreError(null); refetch() }

  const loadMore = async () => {
    if (!nextCursor) return
    setLoadingMore(true); setMoreError(null)
    try {
      const page = await getBossRejections(buildRejectionQuery(kind, from, to, nextCursor))
      setMore({ key, rows: [...(moreFresh?.rows ?? []), ...page.rows], cursor: page.nextCursor })
    } catch (e) {
      setMoreError(errMsg(e, 'Không tải được trang tiếp'))
    } finally {
      setLoadingMore(false)
    }
  }

  const filtered = !!(from || to)

  let body: React.ReactNode
  if (rangeProblem) body = <div style={{ fontSize: 13, color: 'var(--fg-c62828)' }}>{rangeProblem}</div>
  else if (loading) body = <LoadingState />
  else if (error && !firstFresh) body = <LoadErrorState error={error} onRetry={reload} />
  else if (rows.length === 0) body = <EmptyState icon={<Ban size={32} style={{ opacity: 0.4, marginBottom: 8 }} />} message={rejectionEmptyText(kind, filtered)} />
  else if (isMobile) body = <Panel title="Lịch sử từ chối" count={`${rows.length} dòng`}><div className="boss-row-list">{rows.map(r => <RejectionCard key={r.id} r={r} />)}</div></Panel>
  else {
    body = (
      <Panel title={kind === 'SKU' ? 'Mã hàng mới đã từ chối' : 'Lệnh sản xuất đã từ chối'} count={`${rows.length} dòng`}>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', minWidth: 720, borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ background: 'var(--surface2)', textAlign: 'left' }}>
                <th style={{ ...th, padding: '10px 16px' }}>Ngày từ chối</th>
                <th style={{ ...th, padding: '10px 16px' }}>{kind === 'SKU' ? 'Mã hàng' : 'Lệnh sản xuất'}</th>
                <th style={{ ...th, padding: '10px 16px' }}>Lý do</th>
                <th style={{ ...th, padding: '10px 16px' }}>Người từ chối</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(r => (
                <tr key={r.id} style={{ borderTop: '1px solid var(--border)', verticalAlign: 'top', minHeight: 44 }}>
                  <td style={{ ...td, padding: '12px 16px', whiteSpace: 'nowrap', ...num }}>{fmtDateTimeVN(r.rejectedAt)}</td>
                  <td style={{ ...td, padding: '12px 16px' }}><SubjectCell r={r} /></td>
                  <td style={{ ...td, padding: '12px 16px', ...wrapText }}>{rejectionReasonText(r.reason)}</td>
                  <td style={{ ...td, padding: '12px 16px', color: 'var(--text2)' }}>{r.rejectedByName}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    )
  }

  return (
    <div>
      <BossPageHeader title="Đã từ chối" subtitle="Mã hàng mới và lệnh sản xuất Giám đốc đã từ chối · chỉ xem · mới nhất trước" />

      <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 16 }}>
        <Segmented<BossRejectionKind> ariaLabel="Loại" value={kind} onChange={setKind} items={[{ key: 'SKU', label: 'Mã hàng mới' }, { key: 'LENH', label: 'Lệnh SX' }]} />
        <span style={{ flex: 1 }} />
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, color: 'var(--text2)', whiteSpace: 'nowrap' }}>
          Từ ngày
          <input type="date" value={from} max={to || undefined} onChange={e => setFrom(e.target.value)} style={dateInput} aria-label="Từ ngày" />
        </label>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, color: 'var(--text2)', whiteSpace: 'nowrap' }}>
          Đến ngày
          <input type="date" value={to} min={from || undefined} onChange={e => setTo(e.target.value)} style={dateInput} aria-label="Đến ngày" />
        </label>
        {filtered && (
          <button type="button" onClick={() => { setFrom(''); setTo('') }} style={{ minHeight: 40, padding: '0 14px', fontSize: 13, background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8, color: 'var(--text2)', cursor: 'pointer' }}>
            Bỏ lọc ngày
          </button>
        )}
        <RefreshButton onRefresh={reload} loading={isLoading} style={{ minHeight: 40 }} />
      </div>

      {body}

      {!rangeProblem && !error && nextCursor && (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, marginTop: 14 }}>
          <button type="button" onClick={() => void loadMore()} disabled={loadingMore} style={{ minHeight: 40, padding: '0 20px', fontSize: 13, fontWeight: 600, background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8, color: 'var(--text)', cursor: loadingMore ? 'not-allowed' : 'pointer', opacity: loadingMore ? 0.6 : 1 }}>
            {loadingMore ? 'Đang tải...' : 'Xem thêm'}
          </button>
          {moreError && <div style={{ fontSize: 12, color: 'var(--fg-c62828)' }}>{moreError}</div>}
        </div>
      )}
    </div>
  )
}
