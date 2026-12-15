'use client'

/** Tab "Sản lượng của tôi": số đã kiểm xong (KCS duyệt) và danh sách các lần mình đã báo, gom theo ngày. */

import { useEffect, useState } from 'react'
import LenhCode from '../../../../components/LenhCode'
import { useAuth } from '../../../../context/AuthContext'
import { getMyOutput, getMyStats, type BeMyOutputRow, type BeMyStats } from '../../../../services/floor-api'
import { fmtRate, OP_UNIT, opTitle, outputRangeDays, passRate, pendingText, totalsByOp } from '../floorStats'
import { outputTotals, RANGE_LABEL, rangeBounds, type OutputRange } from '../floorUi'
import {
  doneByKindLines, emptyOutputText, enteredByText, errText, fmtQty, groupByDay, kcsCardNote, kcsLabelRowIds, kcsRowLabel, MAX_OUTPUT_ROWS, opCaption,
  outputKindText, outputLineName, outputLineQtyText, outputPlaceText, totalableRows, STATE_LABEL, totalsText, workerPendingText,
} from './scanModel'
import { Banner } from './ScanParts'
import { card, cardFlush, chip, chipRow, divider, hint, label, loadingText, pill, rowBetween, tabColumn } from './scanUi'

type OutputResult = { range: OutputRange; rows: BeMyOutputRow[] | null; err: string | null }
type KcsResult = { range: OutputRange; data: BeMyStats | null }

/** Đổi khoảng thời gian thì tải lại; kết quả gắn với khoảng đã hỏi nên kết quả cũ (trả về muộn) không đè lên. */
function useMyOutput(range: OutputRange) {
  const [result, setResult] = useState<OutputResult | null>(null)
  const [kcs, setKcs] = useState<KcsResult | null>(null)
  useEffect(() => {
    let alive = true
    const { from, to } = rangeBounds(range)
    getMyOutput(from.toISOString(), to.toISOString())
      .then((rows) => { if (alive) setResult({ range, rows, err: null }) })
      .catch((e) => { if (alive) setResult({ range, rows: null, err: errText(e) }) })
    return () => { alive = false }
  }, [range])
  // Số ĐÃ KCS duyệt của chính mình (BE lấy id từ token). Lỗi tải thì chỉ ẩn thẻ này, danh sách "đã báo" vẫn dùng được.
  useEffect(() => {
    let alive = true
    const { from, to } = outputRangeDays(range)
    getMyStats({ from, to, groupBy: 'month' })
      .then((data) => { if (alive) setKcs({ range, data }) })
      .catch(() => { if (alive) setKcs({ range, data: null }) })
    return () => { alive = false }
  }, [range])
  return {
    cur: result && result.range === range ? result : null,
    kcsNow: kcs && kcs.range === range ? kcs : null,
  }
}

/** Gói 2: số ĐÃ LÀM (tính lương) của kỳ theo người làm - chỉ hiện ở xưởng thống kê nhập thay (BE trả 1 con số cho mọi loại việc). */
function DoneCard({ lines, periodLabel }: { lines: string[]; periodLabel: string }) {
  return (
    <section aria-label="Số đã làm" style={card}>
      <div style={label}>Số đã làm · {periodLabel}</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 2, fontSize: 18, fontWeight: 700 }}>
        {lines.map((l) => <div key={l}>{l}</div>)}
      </div>
      <div style={hint}>Số thống kê nhập cho bạn, dùng để tính lương. Lần nào thống kê hủy sẽ không tính.</div>
    </section>
  )
}

function KcsCard({ kcs, periodLabel, statsLocked }: { kcs: KcsResult | null; periodLabel: string; statsLocked: boolean }) {
  const totals = kcs?.data ? totalsByOp(kcs.data.rows) : []
  const wait = kcs?.data ? workerPendingText(pendingText(kcs.data.pending)) : ''
  // A-25 (14/12/2026): xưởng tính KCS theo tổ, chưa có số nào và không có hàng chờ kiểm -> không dựng thẻ số rỗng, chỉ một dòng ghi chú nhỏ.
  if (statsLocked && kcs?.data && totals.length === 0 && !wait) {
    return (
      <div role="note" aria-label="Số đã kiểm xong" style={{ ...hint, background: 'var(--surface2)', borderRadius: 10, padding: '10px 14px' }}>
        <b>Đã kiểm xong · {periodLabel}</b>: {kcsCardNote(statsLocked)}
      </div>
    )
  }
  return (
    <section aria-label="Số đã kiểm xong" style={card}>
      <div style={label}>Đã kiểm xong · {periodLabel}</div>
      <div style={{ ...hint, marginBottom: 8 }}>{kcsCardNote(statsLocked)}</div>
      {!kcs ? (
        <div style={loadingText}>Đang tải…</div>
      ) : !kcs.data ? (
        <div style={hint}>Chưa xem được số đã kiểm lúc này.</div>
      ) : totals.length === 0 ? (
        // Xưởng thống kê nhập thay: KCS tính cả tổ nên câu ở đầu thẻ đã đủ, không nói "chưa có số nào của bạn".
        statsLocked ? null : <div style={hint}>Trong {periodLabel} chưa có số nào của bạn được kiểm xong.</div>
      ) : (
        <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap' }}>
          {totals.map((t) => (
            <div key={t.op}>
              <div style={{ ...hint, fontWeight: 600 }}>{opTitle(t.op)} đạt</div>
              <div style={{ fontSize: 28, fontWeight: 700 }}>{fmtQty(t.passed)}</div>
              <div style={hint}>Lỗi {fmtQty(t.failed)} {OP_UNIT[t.op]} · đạt {fmtRate(passRate(t))}</div>
            </div>
          ))}
        </div>
      )}
      {wait && (
        <div style={{ marginTop: 10 }}>
          <div style={{ ...hint, fontWeight: 600 }}>Chưa kiểm xong</div>
          <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--text)' }}>{wait}</div>
        </div>
      )}
    </section>
  )
}

function OutputItem({ r, index, showKcs, selfName, selfId }: { r: BeMyOutputRow; index: number; showKcs: boolean; selfName: string | null; selfId: string | number | null }) {
  const st = STATE_LABEL[r.state]
  const kcsText = r.reversed || !showKcs ? null : kcsRowLabel(r.kcs, r.isTeam)
  const enteredBy = enteredByText(r, selfName, selfId)
  const lineStyle = {
    display: 'flex', justifyContent: 'space-between', gap: 12, fontSize: 16, fontWeight: 600,
    textDecoration: r.reversed ? 'line-through' : 'none', color: r.reversed ? 'var(--floor-hint)' : 'var(--text)',
  } as const
  return (
    <div style={{ padding: '12px 16px', ...divider(index) }}>
      {/* Khổ hẹp: nhãn trạng thái xuống hàng, không đè chữ của dòng. */}
      <div style={{ ...rowBetween, gap: 8, flexWrap: 'wrap' }}>
        <div style={{ ...hint, flex: '1 1 160px', minWidth: 0, overflowWrap: 'anywhere' }}>
          <b style={{ fontSize: 16, color: 'var(--text)' }}>
            {new Date(r.createdAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}
          </b>
          {r.piCode ? <> · <LenhCode piCode={r.piCode} /></> : null}
          {outputKindText(r)}
          {outputPlaceText(r)}
          {enteredBy ? ` · ${enteredBy}` : ''}
        </div>
        {!r.reversed && (
          <span style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'flex-end', alignItems: 'center', gap: 6, minWidth: 0 }}>
            {kcsText && <span style={{ ...hint, fontWeight: 600, textAlign: 'right' }}>{kcsText}</span>}
            <span style={pill(st[1], st[2], 600)}>{st[0]}</span>
          </span>
        )}
      </div>
      <div style={{ marginTop: 6, display: 'flex', flexDirection: 'column', gap: 2 }}>
        {r.lines.map((l, j) => (
          <div key={j} style={lineStyle}>
            <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>{outputLineName(l)}</span>
            <span style={{ fontVariantNumeric: 'tabular-nums', flexShrink: 0 }}>{outputLineQtyText(l)}</span>
          </div>
        ))}
      </div>
      {r.reversed && (
        <div style={{ marginTop: 6 }}>
          <Banner tone="warn">
            {r.reversed.byName ? `${r.reversed.byName} đã hủy lần này` : 'Quản lý đã hủy lần này'}.
            {' '}Lý do: {r.reversed.reason ?? 'không ghi'}
          </Banner>
        </div>
      )}
    </div>
  )
}

function DayGroup({ list, kcsIds, selfName, selfId }: { list: BeMyOutputRow[]; kcsIds: Set<string>; selfName: string | null; selfId: string | number | null }) {
  const totals = outputTotals(totalableRows(list))
  return (
    <div>
      <div style={{ ...rowBetween, gap: 8, marginBottom: 8 }}>
        <div style={{ ...label, marginBottom: 0 }}>
          {new Date(list[0].createdAt).toLocaleDateString('vi-VN', { weekday: 'short', day: '2-digit', month: '2-digit' })}
        </div>
        {totals.length > 0 && <div style={{ fontSize: 14, fontWeight: 600, textAlign: 'right' }}>{totalsText(totals)}</div>}
      </div>
      <div style={cardFlush}>{list.map((r, i) => <OutputItem key={r.id} r={r} index={i} showKcs={kcsIds.has(r.id)} selfName={selfName} selfId={selfId} />)}</div>
    </div>
  )
}

function ReportedList({ rows, periodLabel, selfName, selfId }: { rows: BeMyOutputRow[]; periodLabel: string; selfName: string | null; selfId: string | number | null }) {
  const totals = outputTotals(totalableRows(rows))
  const kcsIds = kcsLabelRowIds(rows)
  return (
    <>
      {totals.length > 0 && (
        <div style={{ ...card, display: 'flex', gap: 24, flexWrap: 'wrap' }}>
          {totals.map((t) => (
            <div key={t.op}>
              <div style={{ fontSize: 28, fontWeight: 700 }}>{fmtQty(t.qty)}</div>
              <div style={hint}>{opCaption(t)}</div>
            </div>
          ))}
          <div style={{ ...hint, flexBasis: '100%' }}>{rows.filter((r) => !r.reversed).length} lần báo trong {periodLabel}</div>
        </div>
      )}
      {groupByDay(rows).map(([k, list]) => <DayGroup key={k} list={list} kcsIds={kcsIds} selfName={selfName} selfId={selfId} />)}
      {rows.length >= MAX_OUTPUT_ROWS && <div style={hint}>Chỉ hiện {MAX_OUTPUT_ROWS} lần báo gần nhất trong khoảng này.</div>}
    </>
  )
}

export default function MyOutputTab({ statsLocked = false }: { statsLocked?: boolean }) {
  const { user } = useAuth()
  const [range, setRange] = useState<OutputRange>('7d')
  const { cur, kcsNow } = useMyOutput(range)
  const periodLabel = rangeBounds(range).label
  const doneLines = statsLocked ? doneByKindLines(kcsNow?.data?.doneByKind) : []

  let body: React.ReactNode
  if (!cur) body = <div style={loadingText}>Đang tải…</div>
  else if (cur.err) body = <Banner tone="err">{cur.err}</Banner>
  else if (!cur.rows?.length) body = <div style={{ padding: '28px 16px', textAlign: 'center', fontSize: 15, fontWeight: 600, color: 'var(--text)', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12 }}>{emptyOutputText(statsLocked, periodLabel)}</div>
  else body = <ReportedList rows={cur.rows} periodLabel={periodLabel} selfName={user?.name ?? null} selfId={user?.id ?? null} />

  return (
    <div style={tabColumn}>
      <div role="group" aria-label="Khoảng thời gian" style={chipRow}>
        {(Object.keys(RANGE_LABEL) as OutputRange[]).map((k) => (
          <button key={k} type="button" aria-pressed={range === k} style={chip(range === k)} onClick={() => setRange(k)}>
            {RANGE_LABEL[k]}
          </button>
        ))}
      </div>
      {doneLines.length > 0 && <DoneCard lines={doneLines} periodLabel={periodLabel} />}
      <KcsCard kcs={kcsNow} periodLabel={periodLabel} statsLocked={statsLocked} />
      <div style={hint}>
        {statsLocked
          ? <>Dưới đây là các lần thống kê <b>đã nhập cho bạn</b> trong {periodLabel}. Lần nào hủy sẽ có ghi lý do.</>
          : <>Dưới đây là số bạn <b>đã báo</b> trong {periodLabel}. Số được tính là số đã kiểm xong ở trên. Lần nào quản lý hủy sẽ có ghi lý do.</>}
      </div>
      {body}
    </div>
  )
}
