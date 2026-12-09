'use client'

/**
 * "Việc của máy" của máy cắt, bản gọn cho màn Nhập sản lượng: mỗi dòng QLSX chia cho máy là 1 dòng (lệnh · loại sắt · cây đã cắt /
 * tổng). Chỉ dòng đang chọn mở chi tiết (cây, kiểu cắt, dư, chi tiết ra). Bấm 1 dòng = chọn lệnh + loại sắt đó.
 */

import { useState, useSyncExternalStore } from 'react'
import { useLenhCodeLookup } from '../../../components/LenhCode'
import type { BeScanContext } from '../../../services/floor-api'
import {
  barsLeftText, barsPercent, BARS_EST_TITLE, cutPatternText, IDLE_NOTICE, isRowDone, openRowsFirst, pieceNamesOf, rowBarsText,
  rowStepLabels, sortMachineRows, wastePerBarText,
} from '../Floor/cutAllocationModel'
import { fmtMm, fmtQty, MACHINE_WORK_PREVIEW, showMoreToggle } from '../Floor/scan/scanModel'
import { card, divider, hint, label, nowrap, pill, rowButton } from '../Floor/scan/scanUi'
import {
  isPiPaused, NARROW_PX, NO_PAUSED, PAUSED_LABEL, pausedLast, selectedWorkRowId, workRowsToShow, type PausedSet,
} from './entryFlowModel'

const QUERY = `(max-width: ${NARROW_PX - 1}px)`
function useNarrow(): boolean {
  return useSyncExternalStore(
    (cb) => { const m = window.matchMedia(QUERY); m.addEventListener('change', cb); return () => m.removeEventListener('change', cb) },
    () => window.matchMedia(QUERY).matches,
    () => false,
  )
}

type Work = NonNullable<BeScanContext['machineWork']>

export default function EntryMachineWork({ work, selectedPiId, pickedMaterialId, paused = NO_PAUSED, onPick }: {
  paused?: PausedSet
  work: Work; selectedPiId: string | null; pickedMaterialId: string | null
  onPick: (piId: string, materialId: string) => void
}) {
  const sorted = pausedLast(openRowsFirst(sortMachineRows(work.rows)), paused)
  const lenhOf = useLenhCodeLookup(sorted.map((r) => r.piCode))
  const [showAll, setShowAll] = useState(false)
  const narrow = useNarrow()
  const [expanded, setExpanded] = useState(false)
  const pickedId = selectedWorkRowId(sorted, selectedPiId, pickedMaterialId)
  // Dòng đang chọn luôn nằm trong phần hiện, dù nằm ngoài vài dòng đầu.
  const narrowView = workRowsToShow(sorted, pickedId, narrow, expanded)
  const visible = narrowView.collapsed ? narrowView.rows : showAll ? sorted : sorted.filter((r, i) => i < MACHINE_WORK_PREVIEW || r.id === pickedId)
  const hidden = narrowView.collapsed ? 0 : sorted.length - visible.length
  const pct = barsPercent(work.barsDoneEst, work.barsDoneEst + work.barsLeftEst)

  return (
    <section style={{ ...card, padding: 12 }} aria-label="Việc của máy">
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
        <span style={{ ...label, marginBottom: 4 }}>Việc của máy</span>
        {sorted.length > 0 && <span style={{ fontSize: 15, fontWeight: 700 }} title={BARS_EST_TITLE}>{barsLeftText(work.barsLeftEst)}</span>}
      </div>
      {sorted.length === 0 ? (
        <div style={{ fontSize: 15, color: 'var(--text2)' }}>Máy chưa được chia việc - hỏi QLSX.</div>
      ) : (
        <>
          <div role="progressbar" aria-label="Tiến độ cắt của máy" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}
            style={{ height: 6, borderRadius: 999, background: 'var(--surface2)', overflow: 'hidden', marginBottom: 4 }}>
            <div style={{ width: `${pct}%`, height: '100%', background: 'var(--green)' }} />
          </div>
          {work.status === 'IDLE' && <div style={{ fontSize: 15, fontWeight: 600, color: 'var(--red)' }}>{IDLE_NOTICE}</div>}
          <ol style={{ listStyle: 'none', margin: 0, padding: 0 }}>
            {visible.map((r, i) => {
              const done = isRowDone(r)
              const stopped = isPiPaused(paused, r.productionInvoiceId, r.piCode)
              const on = r.id === pickedId
              const steps = rowStepLabels(r)
              const names = pieceNamesOf(r.segments)
              const waste = wastePerBarText(r.wastePerBarMm)
              return (
                <li key={r.id} style={{ ...divider(i), opacity: done || stopped ? 0.6 : 1 }}>
                  <button type="button" aria-pressed={on} aria-expanded={on} disabled={done}
                    onClick={() => onPick(r.productionInvoiceId, r.materialId)}
                    style={{
                      display: 'flex', width: '100%', textAlign: 'left', gap: 8, alignItems: 'baseline', flexWrap: 'wrap',
                      minHeight: 44, padding: '8px 6px', border: 'none', borderRadius: 8, fontSize: 15, color: 'var(--text)',
                      background: on ? 'var(--blue-bg)' : 'transparent', cursor: done ? 'default' : 'pointer',
                    }}>
                    <b style={{ fontSize: 16 }}>{done && <span aria-label="Đã cắt xong">✓ </span>}{lenhOf(r.piCode)}</b>
                    <span style={{ overflowWrap: 'anywhere' }}>{r.materialLabel}</span>
                    <span style={{ ...nowrap, color: 'var(--text2)' }} title={BARS_EST_TITLE}>{rowBarsText(r)}</span>
                    {stopped && <span style={pill('var(--amber-bg)', 'var(--amber)', 700)}>{PAUSED_LABEL}</span>}
                    {r.isBundle && <span style={pill('var(--surface2)', 'var(--text2)', 600)}>Cắt theo bó</span>}
                  </button>
                  {on && (
                    <div style={{ padding: '0 6px 10px', display: 'flex', flexDirection: 'column', gap: 3, fontSize: 15, overflowWrap: 'anywhere' }}>
                      <div>
                        Cây <b style={nowrap}>{r.barLengthMm != null ? `${fmtMm(r.barLengthMm)} mm` : '—'}</b>
                        {' · '}<b style={nowrap}>{fmtQty(r.barCount)} cây</b>
                      </div>
                      <div>Cắt: <b>{cutPatternText(r.segments)}</b></div>
                      {steps.length > 0 && (
                        <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                          {steps.map((b) => <span key={b} style={pill('var(--amber-bg)', 'var(--amber)', 600)}>{b}</span>)}
                        </div>
                      )}
                      {names.length > 0 && <div style={hint}>Chi tiết ra: {names.join(', ')}</div>}
                      {waste && <div style={hint}>Dư mỗi cây: <span style={nowrap}>{waste}</span></div>}
                    </div>
                  )}
                </li>
              )
            })}
          </ol>
        </>
      )}
      {narrowView.collapsed && sorted.length > 1 && (
        <button type="button" onClick={() => setExpanded(true)} style={{ ...rowButton(false), marginTop: 6, width: '100%' }}>
          Xem việc của máy ({sorted.length})
        </button>
      )}
      {narrow && expanded && pickedId && (
        <button type="button" onClick={() => setExpanded(false)} style={{ ...rowButton(false), marginTop: 6, width: '100%' }}>
          Chỉ xem dòng đang chọn
        </button>
      )}
      {!narrowView.collapsed && showMoreToggle(sorted.length, hidden, showAll) && (
        <button type="button" onClick={() => setShowAll((v) => !v)} style={{ ...rowButton(false), marginTop: 6, width: '100%' }}>
          {showAll ? 'Thu gọn' : `Xem thêm ${hidden} dòng`}
        </button>
      )}
    </section>
  )
}
