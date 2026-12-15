'use client'

/**
 * Khối "Lỗi KCS Phôi" (tab "Lỗi KCS Phôi" của KCS / Giám đốc và tab "Báo cáo" của QLSX).
 * Chỉ ĐO: số đã chấm / lỗi (gồm đoạn thiếu) của cả xưởng theo từng ngày KCS chấm, kèm lý do lỗi hay gặp.
 */

import { useState } from 'react'
import LoadErrorState from '../../../components/LoadErrorState'
import LoadingState from '../../../components/LoadingState'
import { useQueueWorkshop } from './queueWorkshop'
import { headLine, Notice, numTd, numTh, rowLine, sectionTitle, stack, TableScroll, td, th } from './qlsxUi'
import { defaultRange, rangeError, statsErrorText } from './cutMachineStats'
import StatsToolbar from './cutMachineStats/StatsToolbar'
import {
  EMPTY_TEXT, fmtDate, fmtPct, fmtQty, hasKcsData, isIdleDay, kcsAoa, kcsStatsFileName, KCS_NOTE, KCS_STATS_SHEET,
  pctColor, pctLevel, shortSubline,
} from './kcsPhoiStats/model'
import { useKcsPhoiStats } from './kcsPhoiStats/useKcsPhoiStats'
import type { BeKcsPhoiDaily } from '../../../services/floor-api'
import { useIsMobile } from '../../../hooks/useMediaQuery'
import { BossPageHeader, KpiGrid, KpiTile, ListRow, RowList, num, type Tone } from '../Boss/bossUi'

async function exportKcsXlsx(data: BeKcsPhoiDaily, from: string, to: string): Promise<void> {
  const XLSX = await import('xlsx')
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(kcsAoa(data)), KCS_STATS_SHEET)
  XLSX.writeFile(wb, kcsStatsFileName(data.workshop?.name, from, to))
}

function Summary({ totals }: { totals: BeKcsPhoiDaily['totals'] }) {
  const sub = shortSubline(totals.short)
  const r1 = (n: number) => Math.round(n * 10) / 10
  const lvl = pctLevel(totals.failPct)
  const pctTone: Tone = lvl === 'red' ? 'danger' : lvl === 'amber' ? 'warn' : 'neutral'
  const pctVal = totals.failPct === null || totals.failPct === undefined || !Number.isFinite(totals.failPct) ? null : r1(totals.failPct)
  const isMobile = useIsMobile()
  const pctTile = <KpiTile label="% lỗi" value={pctVal} unit="%" tone={pctTone} />
  return (
    <KpiGrid>
      <KpiTile label="Đã chấm" value={r1(totals.checked)} />
      <KpiTile label="Lỗi (gồm cả thiếu)" value={r1(totals.defect)} hint={sub || undefined} />
      {isMobile ? <div style={{ gridColumn: '1 / -1', display: 'flex', flexDirection: 'column' }}>{pctTile}</div> : pctTile}
    </KpiGrid>
  )
}

function DayTable({ data }: { data: BeKcsPhoiDaily }) {
  const t = data.totals
  const isMobile = useIsMobile()
  if (isMobile) {
    // Điện thoại: mỗi ngày 1 dòng, % lỗi (số quan trọng nhất) nằm bên phải - không phải vuốt ngang mới thấy.
    const pctCell = (pct: number | null | undefined) => (
      <span style={{ fontSize: 15, fontWeight: 700, color: pctColor(pct), ...num }}>{fmtPct(pct)}</span>
    )
    return (
      <div style={{ border: '1px solid var(--border)', borderRadius: 8, overflow: 'hidden' }}>
        <RowList>
          {data.days.map((d) => (
            <div key={d.date} style={{ opacity: isIdleDay(d) ? 0.5 : 1 }}>
              <ListRow
                primary={fmtDate(d.date)}
                secondary={`Đã chấm ${fmtQty(d.checked)} · Lỗi ${fmtQty(d.failed)} · Thiếu ${fmtQty(d.short)}`}
                tertiary={`Tổng lỗi ${fmtQty(d.defect)}`}
                trailing={pctCell(d.failPct)}
              />
            </div>
          ))}
          <div style={{ fontWeight: 700 }}>
            <ListRow
              primary="Tổng"
              secondary={`Đã chấm ${fmtQty(t.checked)} · Lỗi ${fmtQty(t.failed)} · Thiếu ${fmtQty(t.short)}`}
              tertiary={`Tổng lỗi ${fmtQty(t.defect)}`}
              trailing={pctCell(t.failPct)}
            />
          </div>
        </RowList>
      </div>
    )
  }
  return (
    <div style={{ border: '1px solid var(--border)', borderRadius: 12, overflow: 'hidden' }}>
    <TableScroll minWidth={460}>
      <thead>
        <tr style={headLine}>
          <th style={th}>Ngày</th><th style={numTh}>Đã chấm</th><th style={numTh}>Lỗi</th><th style={numTh}>Thiếu</th>
          <th style={numTh}>Tổng lỗi</th><th style={numTh}>% lỗi</th>
        </tr>
      </thead>
      <tbody>
        {data.days.map((d) => {
          const idle = isIdleDay(d)
          return (
            <tr key={d.date} style={{ ...rowLine, opacity: idle ? 0.5 : 1 }}>
              <td style={td}>{fmtDate(d.date)}</td>
              <td style={numTd}>{fmtQty(d.checked)}</td>
              <td style={numTd}>{fmtQty(d.failed)}</td>
              <td style={numTd}>{fmtQty(d.short)}</td>
              <td style={numTd}>{fmtQty(d.defect)}</td>
              <td style={{ ...numTd, fontWeight: 700, color: pctColor(d.failPct) }}>{fmtPct(d.failPct)}</td>
            </tr>
          )
        })}
        <tr style={{ ...rowLine, fontWeight: 700 }}>
          <td style={td}>Tổng</td>
          <td style={numTd}>{fmtQty(t.checked)}</td>
          <td style={numTd}>{fmtQty(t.failed)}</td>
          <td style={numTd}>{fmtQty(t.short)}</td>
          <td style={numTd}>{fmtQty(t.defect)}</td>
          <td style={{ ...numTd, color: pctColor(t.failPct) }}>{fmtPct(t.failPct)}</td>
        </tr>
      </tbody>
    </TableScroll>
    </div>
  )
}

function Reasons({ reasons }: { reasons: BeKcsPhoiDaily['topReasons'] }) {
  if (reasons.length === 0) return null
  return (
    <div style={{ ...stack(6), border: '1px solid var(--border)', borderRadius: 12, padding: 12 }}>
      <h3 style={{ ...sectionTitle, fontSize: 14 }}>Lý do lỗi hay gặp</h3>
      <TableScroll minWidth={320}>
        <thead>
          <tr style={headLine}><th style={th}>Lý do</th><th style={numTh}>Số đoạn</th><th style={numTh}>% trên tổng lỗi</th></tr>
        </thead>
        <tbody>
          {reasons.map((r) => (
            <tr key={r.reasonId ?? r.label} style={rowLine}>
              <td style={td}>{r.label}</td>
              <td style={numTd}>{fmtQty(r.qty)}</td>
              <td style={numTd}>{fmtPct(r.pctOfDefect)}</td>
            </tr>
          ))}
        </tbody>
      </TableScroll>
    </div>
  )
}

export default function QlsxKcsPhoiStats() {
  const ws = useQueueWorkshop()
  const [range, setRange] = useState(() => defaultRange())
  const [exportErr, setExportErr] = useState<string | null>(null)
  const rangeProblem = rangeError(range.from, range.to)
  const workshopId = ws.workshopId
  const stats = useKcsPhoiStats(workshopId, range.from, range.to, !rangeProblem && !!workshopId)
  const { data, error } = stats
  const shown = data && !error && hasKcsData(data) ? data : null

  const exportXlsx = async () => {
    if (!shown) return
    setExportErr(null)
    try { await exportKcsXlsx(shown, range.from, range.to) } catch (e) { setExportErr(statsErrorText(e, 'Không xuất được file Excel')) }
  }

  return (
    <section style={stack(14)} aria-label="Lỗi KCS Phôi">
      <BossPageHeader title="Lỗi KCS Phôi" subtitle="Số đoạn KCS đã chấm và bị lỗi của cả xưởng, theo từng ngày KCS chấm." />
      <StatsToolbar ws={ws} range={range} onRange={setRange} onRefresh={stats.reload} refreshing={stats.loading || stats.fetching}
        canExport={!!shown} onExport={() => void exportXlsx()} />
      {rangeProblem && <Notice tone="warn">{rangeProblem}</Notice>}
      {exportErr && <Notice tone="err">{exportErr}</Notice>}
      {ws.isLoading && <LoadingState />}
      {ws.error && <LoadErrorState error={ws.error} onRetry={ws.retry} />}
      {!ws.isLoading && !ws.error && !workshopId && (
        <div style={{ color: 'var(--text3)', textAlign: 'center', padding: 16, fontSize: 13 }}>Chọn xưởng để xem lỗi KCS Phôi.</div>
      )}
      {stats.loading && !ws.isLoading && !shown && <LoadingState />}
      {error && <LoadErrorState error={error} onRetry={stats.reload} />}
      {data && !error && !shown && (
        <div style={{ color: 'var(--text3)', textAlign: 'center', padding: 16, fontSize: 13 }}>{EMPTY_TEXT}</div>
      )}
      {shown && (
        <>
          <Summary totals={shown.totals} />
          <DayTable data={shown} />
          <Reasons reasons={shown.topReasons} />
          <div style={{ fontSize: 12, color: 'var(--text2)' }}>{KCS_NOTE}</div>
        </>
      )}
    </section>
  )
}
