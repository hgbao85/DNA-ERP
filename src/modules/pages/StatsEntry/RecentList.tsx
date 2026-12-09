'use client'

/** "Lần nhập gần đây" của xưởng + tổ đang chọn: ai làm, ở đâu, nhập gì, ai nhập thay. */

import { useState } from 'react'
import type { BeEntryRecent } from '../../../services/floor-entry-api'
import { card, column, divider, hint, rowBetween, rowButton } from '../Floor/scan/scanUi'
import { nextRecentCount, RECENT_FIRST, RECENT_MORE, sliceRecent } from './entryFlowModel'
import { summarizeRecent } from './statsEntryModel'

export default function RecentList({ rows, loading, error }: { rows: BeEntryRecent[] | null; loading: boolean; error: string | null }) {
  const [count, setCount] = useState(RECENT_FIRST)
  const all = summarizeRecent(rows)
  const { shown: list, hidden } = sliceRecent(all, count)
  return (
    <section aria-label="Lần nhập gần đây" style={column(8)}>
      <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0 }}>Lần nhập gần đây</h3>
      {error && <div role="alert" style={{ ...hint, color: 'var(--red)' }}>{error}</div>}
      {loading && !rows && <div style={hint}>Đang tải…</div>}
      {rows && list.length === 0 && <div style={hint}>Chưa có lần nhập nào.</div>}
      {list.length > 0 && (
        <div style={{ ...card, padding: 0 }}>
          {list.map((r, i) => (
            <div key={r.key} style={{ padding: '10px 14px', ...divider(i) }}>
              <div style={rowBetween}>
                <span style={{ fontWeight: 600, minWidth: 0, overflowWrap: 'anywhere' }}>{r.worker}</span>
                <span style={{ ...hint, whiteSpace: 'nowrap' }}>{r.time}</span>
              </div>
              <div style={{ ...hint, overflowWrap: 'anywhere' }}>{r.where}</div>
              <div style={{ fontSize: 15, overflowWrap: 'anywhere' }}>{r.what}</div>
              <div style={{ ...hint, fontSize: 13 }}>{r.enteredBy}</div>
            </div>
          ))}
        </div>
      )}
      {hidden > 0 && (
        <button type="button" style={{ ...rowButton(false), width: '100%' }} onClick={() => setCount(nextRecentCount(count))}>
          Xem thêm {Math.min(hidden, RECENT_MORE)} lần
        </button>
      )}
    </section>
  )
}
