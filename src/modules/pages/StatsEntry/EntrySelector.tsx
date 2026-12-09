'use client'

/**
 * Các bước chọn Xưởng / Tổ / Máy / Công nhân của màn Nhập sản lượng, dùng chung cho 3 tab.
 * Bước đã chọn gập thành 1 dòng tóm tắt ("Xưởng A · Tổ Phôi · laser · Nguyễn Văn An") có nút "Đổi" từng phần; chỉ bước chưa
 * chọn (hoặc bước đang bấm "Đổi") mở ra. Chọn đủ thì chỉ còn dòng tóm tắt, ô nhập số lên gần đầu trang.
 * Tab Nhập tay và Nhận sắt chỉ có bước Xưởng.
 */

import { useMemo, useState, type ReactNode } from 'react'
import type { FloorStage } from '../../../services/floor-api'
import {
  getEntryUnassignedCount, type BeEntryWorker, type BeEntryWorkstation,
} from '../../../services/floor-entry-api'
import { Banner } from '../Floor/scan/ScanParts'
import { card, chip, chipRow, column, fieldInput, hint, hintFaint, loadingText, pickChip, rowButton } from '../Floor/scan/scanUi'
import { noWorkersText, openStep, summaryParts, type SummaryField } from './entryFlowModel'
import {
  ENTRY_STAGE_NAME, filterWorkers, machineKindText, type EntrySelection, type SelectionField, type WorkshopChoice,
} from './statsEntryModel'
import { useEntryLoad } from './useEntryLoad'

export interface ListState<T> { list: T[] | null; loading: boolean; error: string | null }

function NoWorkers({ stage }: { stage: FloorStage | null }) {
  // Danh sách trống: hỏi BE có bao nhiêu công nhân của tổ chưa gắn xưởng. Route lỗi thì giữ câu cũ.
  const q = useEntryLoad(stage && `unassigned|${stage}`, () => getEntryUnassignedCount(stage as FloorStage))
  return <div style={hintFaint}>{noWorkersText(stage, q.data?.count)}</div>
}

function WorkerList({ workers, stage, onPick }: { workers: BeEntryWorker[]; stage: FloorStage | null; onPick: (id: string) => void }) {
  const [query, setQuery] = useState('')
  const shown = useMemo(() => filterWorkers(workers, query), [workers, query])
  if (workers.length === 0) return <NoWorkers stage={stage} />
  return (
    <>
      <input type="search" aria-label="Tìm công nhân theo tên" placeholder="Gõ tên để tìm (không cần dấu)" value={query}
        onChange={(e) => setQuery(e.target.value)} style={fieldInput} />
      <div style={hint}>{shown.length === workers.length ? `${workers.length} công nhân` : `${shown.length} / ${workers.length} công nhân`}</div>
      <div style={{ maxHeight: 280, overflowY: 'auto', ...column(6) }}>
        {shown.map((w) => (
          <button key={w.id} type="button" style={{ ...pickChip(false), width: '100%', justifyContent: 'flex-start', flexShrink: 0 }}
            onClick={() => { setQuery(''); onPick(w.id) }}>
            <span style={{ overflowWrap: 'anywhere' }}>{w.fullName}</span>
          </button>
        ))}
        {shown.length === 0 && <div style={hintFaint}>Không thấy công nhân nào tên như vậy.</div>}
      </div>
    </>
  )
}

const STEP_TITLE: Record<SummaryField, string> = {
  workshopId: 'Chọn xưởng', stage: 'Chọn tổ', workstationId: 'Chọn máy / điểm làm việc', workerId: 'Chọn công nhân đã làm',
}

export default function EntrySelector({ mode, choices, allowDisabledWorkshop, stages, sel, machines, workers, onSet }: {
  /** `machine` = đủ 4 bước; `workshop` = chỉ xưởng (Nhập tay, Nhận sắt). */
  mode: 'machine' | 'workshop'
  choices: WorkshopChoice[]
  /** Nhận sắt chọn được cả xưởng chưa bật nhập thay (như trước). */
  allowDisabledWorkshop: boolean
  stages: FloorStage[]
  sel: EntrySelection
  machines: ListState<BeEntryWorkstation>
  workers: ListState<BeEntryWorker>
  onSet: (field: SelectionField, value: string | null) => void
}) {
  const [editing, setEditing] = useState<SummaryField | null>(null)
  const order: SummaryField[] = mode === 'machine' ? ['workshopId', 'stage', 'workstationId', 'workerId'] : ['workshopId']
  const machine = machines.list?.find((m) => m.id === sel.workstationId) ?? null
  const worker = workers.list?.find((w) => w.id === sel.workerId) ?? null
  const workshop = choices.find((c) => c.id === sel.workshopId) ?? null
  const chosen: Record<SummaryField, boolean> = {
    workshopId: !!workshop, stage: !!sel.stage, workstationId: !!machine, workerId: !!worker,
  }
  const open = openStep(chosen, order, editing)
  const parts = summaryParts({
    workshopName: workshop?.name ?? null, stage: sel.stage, machineName: machine?.name ?? null, workerName: worker?.fullName ?? null,
    showStage: mode === 'machine', showMachine: mode === 'machine', showWorker: mode === 'machine',
  })
  // Chỉ có 1 lựa chọn thì không cần nút "Đổi".
  const changeable: Record<SummaryField, boolean> = {
    workshopId: choices.filter((c) => c.enabled || allowDisabledWorkshop).length > 1,
    stage: stages.length > 1,
    workstationId: (machines.list?.length ?? 0) > 1,
    workerId: true,
  }
  const pick = (field: SelectionField, value: string | null) => { setEditing(null); onSet(field, value) }

  let body: ReactNode = null
  if (open === 'workshopId') {
    body = (
      <div style={chipRow}>
        {choices.map((c) => {
          const can = c.enabled || allowDisabledWorkshop
          return (
            <button key={c.id} type="button" disabled={!can} aria-pressed={sel.workshopId === c.id}
              style={{ ...chip(sel.workshopId === c.id), opacity: can ? 1 : 0.5, cursor: can ? 'pointer' : 'not-allowed' }}
              title={can ? undefined : 'Xưởng này chưa bật nhập thay công nhân'}
              onClick={() => pick('workshopId', c.id)}>
              {c.name}{c.note && !allowDisabledWorkshop && <span style={{ fontWeight: 400 }}> · {c.note}</span>}
            </button>
          )
        })}
      </div>
    )
  } else if (open === 'stage') {
    body = (
      <div style={chipRow}>
        {stages.map((s) => (
          <button key={s} type="button" aria-pressed={sel.stage === s} style={chip(sel.stage === s)} onClick={() => pick('stage', s)}>
            {ENTRY_STAGE_NAME[s]}
          </button>
        ))}
      </div>
    )
  } else if (open === 'workstationId') {
    body = (
      <>
        {machines.error && <Banner tone="err">{machines.error}</Banner>}
        {machines.loading && <div style={loadingText}>Đang tải…</div>}
        {machines.list && machines.list.length === 0 && <div style={hintFaint}>Tổ này chưa có máy / điểm nào đang bật ở xưởng này.</div>}
        <div style={chipRow}>
          {(machines.list ?? []).map((m) => (
            <button key={m.id} type="button" aria-pressed={sel.workstationId === m.id} style={pickChip(sel.workstationId === m.id)}
              onClick={() => pick('workstationId', m.id)}>
              <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}>
                <span>{m.name}</span>
                <span style={{ fontSize: 12, fontWeight: 400, opacity: 0.85 }}>{machineKindText(m)}</span>
              </span>
            </button>
          ))}
        </div>
      </>
    )
  } else if (open === 'workerId') {
    body = (
      <>
        {workers.error && <Banner tone="err">{workers.error}</Banner>}
        {workers.loading && <div style={loadingText}>Đang tải…</div>}
        {workers.list && <WorkerList workers={workers.list} stage={sel.stage} onPick={(id) => pick('workerId', id)} />}
      </>
    )
  }

  return (
    <section aria-label="Đang nhập cho" style={{ ...card, padding: 12, ...column(10) }}>
      {parts.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {parts.map((p) => (
            <span key={p.field} style={{
              display: 'inline-flex', alignItems: 'center', gap: 4, maxWidth: '100%', minHeight: 44, paddingLeft: 12,
              borderRadius: 999, border: '1px solid var(--border2)', background: 'var(--surface2)', fontSize: 15, fontWeight: 600,
            }}>
              <span style={{ overflowWrap: 'anywhere', minWidth: 0 }}>{p.text}</span>
              {changeable[p.field] && (
                <button type="button" aria-label={`Đổi ${STEP_TITLE[p.field].replace('Chọn ', '')}`} aria-expanded={open === p.field}
                  onClick={() => setEditing(open === p.field ? null : p.field)}
                  style={{ ...rowButton(open === p.field), minHeight: 44, padding: '0 12px', borderRadius: 999, border: 'none', background: 'transparent', color: 'var(--blue-text)' }}>
                  Đổi
                </button>
              )}
              {!changeable[p.field] && <span style={{ width: 8 }} />}
            </span>
          ))}
        </div>
      )}
      {open && (
        <div style={column(10)}>
          <div style={{ fontSize: 16, fontWeight: 700 }}>{STEP_TITLE[open]}</div>
          {body}
          {editing === open && chosen[open] && (
            <button type="button" style={{ ...rowButton(false), alignSelf: 'flex-start', padding: '0 16px' }} onClick={() => setEditing(null)}>
              Giữ như cũ
            </button>
          )}
        </div>
      )}
    </section>
  )
}
