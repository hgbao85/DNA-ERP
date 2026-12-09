'use client'

/**
 * Màn "Nhập sản lượng" (Gói 2, 08/12/2026): thống kê nhập sản lượng THAY công nhân ở xưởng đã bật công tắc.
 * Thứ tự: xưởng -> tổ -> máy / điểm -> công nhân -> lệnh -> sản phẩm -> số -> bảng xác nhận -> "Đúng, lưu".
 * Lưu xong giữ xưởng, tổ, máy, công nhân, lệnh, sản phẩm; chỉ ô số về trống để nhập tiếp ngay (AC35).
 * Tab "Nhập tay" (chỉ tổ Phôi): pat theo lệnh, chân nhôm, chốt - pat tồn chung.
 */

import { useEffect, useMemo, useRef, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { useAuth } from '../../../context/AuthContext'
import { useUrlParamValue } from '../../../hooks/useUrlState'
import {
  getEntryByToken, getEntryScope, listEntryRecent, listEntryWorkers, listEntryWorkstations, type BeEntryWorker,
} from '../../../services/floor-entry-api'
import { describeError } from '../Floor/floorUi'
import { Banner } from '../Floor/scan/ScanParts'
import { card, chip, chipRow, column, fieldInput, hint, hintFaint, loadingText, pickChip, rowButton } from '../Floor/scan/scanUi'
import MachineEntry from './MachineEntry'
import ManualEntryTab from './ManualEntryTab'
import RecentList from './RecentList'
import SteelReceiveTab from './SteelReceiveTab'
import { canReceiveSteel } from './steelReceiveModel'
import {
  changeSelection, defaultWorkshopId, EMPTY_SELECTION, ENTRY_STAGE_NAME, filterWorkers, machineKindText, noWorkshopText,
  stageChoices, tagTarget, urlWithoutParam, workshopChoices, type EntrySelection, type EntryTabId, type SelectionField,
} from './statsEntryModel'
import { useEntryLoad } from './useEntryLoad'

// Thanh nút "Lưu" của form (dùng lại từ màn quét) dính đáy cả màn hình; ở màn rộng nó đè lên menu bên trái (rộng 210 px) nên đẩy sang phải.
const BAR_FIX = `@media (min-width: 900px) { .stats-entry-root .scan-sticky-bar { left: 210px !important; } }`

type Tab = EntryTabId

// Đổi "Kho đang làm" ở thanh bên tải lại cả trang: nhớ lựa chọn trong phiên trình duyệt để không phải chọn lại từ đầu.
const SEL_KEY = 'statsEntry.selection'
function readSaved(): EntrySelection {
  try {
    const raw = JSON.parse(window.sessionStorage.getItem(SEL_KEY) ?? 'null') as Partial<EntrySelection> | null
    if (!raw || typeof raw !== 'object') return EMPTY_SELECTION
    const pick = (k: keyof EntrySelection) => (typeof raw[k] === 'string' ? (raw[k] as string) : null)
    const stage = pick('stage')
    return {
      workshopId: pick('workshopId'), stage: stage === 'PHOI' || stage === 'HAN' || stage === 'SON' ? stage : null,
      workstationId: pick('workstationId'), workerId: pick('workerId'),
      productionInvoiceId: pick('productionInvoiceId'), productionOrderId: pick('productionOrderId'),
    }
  } catch { return EMPTY_SELECTION }
}
function writeSaved(sel: EntrySelection) {
  try { window.sessionStorage.setItem(SEL_KEY, JSON.stringify(sel)) } catch { /* trình duyệt chặn: bỏ qua */ }
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <section style={{ ...card, ...column(10) }}>
      <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0 }}>{n}. {title}</h3>
      {children}
    </section>
  )
}

function WorkerPicker({ workers, selected, onPick, onClear }: {
  workers: BeEntryWorker[]; selected: BeEntryWorker | null; onPick: (id: string) => void; onClear: () => void
}) {
  const [query, setQuery] = useState('')
  const shown = useMemo(() => filterWorkers(workers, query), [workers, query])
  if (selected) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <span style={{ fontSize: 18, fontWeight: 700, overflowWrap: 'anywhere' }}><span aria-hidden>✓ </span>{selected.fullName}</span>
        <button type="button" style={{ ...rowButton(false), padding: '0 16px' }} onClick={() => { setQuery(''); onClear() }}>Đổi người</button>
      </div>
    )
  }
  if (workers.length === 0) return <div style={hintFaint}>Tổ này ở xưởng này chưa có công nhân nào.</div>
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

function MachineTab({ stages, onUserChange }: { stages: ReturnType<typeof stageChoices>; onUserChange: () => void }) {
  const scope = useEntryLoad('scope', () => getEntryScope())
  const [picked, setPicked] = useState<EntrySelection>(readSaved)

  const choices = useMemo(() => workshopChoices(scope.data?.workshops), [scope.data])
  // Chỉ 1 xưởng bật / 1 tổ / 1 máy thì chọn sẵn (tính lúc vẽ, người dùng chọn khác thì theo người dùng).
  const workshopId = picked.workshopId ?? defaultWorkshopId(choices)
  const stage = picked.stage ?? (stages.length === 1 ? stages[0] : null)
  const listKey = workshopId && stage ? `${workshopId}|${stage}` : null

  const machines = useEntryLoad(listKey && `machines|${listKey}`, () => listEntryWorkstations(workshopId as string, stage!))
  const workers = useEntryLoad(listKey && `workers|${listKey}`, () => listEntryWorkers(workshopId as string, stage!))
  const recent = useEntryLoad(listKey && `recent|${listKey}`, () => listEntryRecent(workshopId as string, stage!, 20))

  const machineList = machines.data
  const workstationId = picked.workstationId ?? (machineList && machineList.length === 1 ? machineList[0].id : null)
  const sel: EntrySelection = { ...picked, workshopId, stage, workstationId }
  const set = (field: SelectionField, value: string | null) => {
    const next = changeSelection(sel, field, value)
    writeSaved(next)
    setPicked(next)
    onUserChange()
  }

  const machine = machineList?.find((m) => m.id === workstationId) ?? null
  const worker = workers.data?.find((w) => w.id === sel.workerId) ?? null

  if (scope.error) return <Banner tone="err">{scope.error}</Banner>
  if (scope.loading || !scope.data) return <div style={loadingText}>Đang tải…</div>
  const blockText = noWorkshopText(choices)

  return (
    <div style={column(16)}>
      {blockText && <Banner tone="warn">{blockText}</Banner>}

      <Step n={1} title="Xưởng">
        <div style={chipRow}>
          {choices.map((c) => (
            <button key={c.id} type="button" disabled={!c.enabled} aria-pressed={workshopId === c.id}
              style={{ ...chip(workshopId === c.id), opacity: c.enabled ? 1 : 0.5, cursor: c.enabled ? 'pointer' : 'not-allowed' }}
              title={c.enabled ? undefined : 'Xưởng này chưa bật nhập thay công nhân'}
              onClick={() => set('workshopId', c.id)}>
              {c.name}{c.note && <span style={{ fontWeight: 400 }}> · {c.note}</span>}
            </button>
          ))}
        </div>
      </Step>

      {workshopId && (
        <Step n={2} title="Tổ">
          <div style={chipRow}>
            {stages.map((s) => (
              <button key={s} type="button" aria-pressed={stage === s} style={chip(stage === s)} onClick={() => set('stage', s)}>
                {ENTRY_STAGE_NAME[s]}
              </button>
            ))}
          </div>
        </Step>
      )}

      {listKey && (
        <Step n={3} title="Máy / điểm làm việc">
          {machines.error && <Banner tone="err">{machines.error}</Banner>}
          {machines.loading && <div style={loadingText}>Đang tải…</div>}
          {machineList && machineList.length === 0 && <div style={hintFaint}>Tổ này chưa có máy / điểm nào đang bật ở xưởng này.</div>}
          <div style={chipRow}>
            {(machineList ?? []).map((m) => (
              <button key={m.id} type="button" aria-pressed={workstationId === m.id} style={pickChip(workstationId === m.id)} onClick={() => set('workstationId', m.id)}>
                <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}>
                  <span>{m.name}</span>
                  <span style={{ fontSize: 12, fontWeight: 400, opacity: 0.85 }}>{machineKindText(m)}</span>
                </span>
              </button>
            ))}
          </div>
        </Step>
      )}

      {listKey && workstationId && (
        <Step n={4} title="Công nhân đã làm">
          {workers.error && <Banner tone="err">{workers.error}</Banner>}
          {workers.loading && <div style={loadingText}>Đang tải…</div>}
          {workers.data && (
            <WorkerPicker workers={workers.data} selected={worker} onPick={(id) => set('workerId', id)} onClear={() => set('workerId', null)} />
          )}
        </Step>
      )}

      {machine && worker && (
        <Step n={5} title="Lệnh, sản phẩm và số lượng">
          <MachineEntry key={`${machine.id}|${worker.id}`} workstation={machine} worker={worker} sel={sel}
            onPickPi={(id) => set('productionInvoiceId', id)} onPickOrder={(id) => set('productionOrderId', id)}
            onSaved={() => { onUserChange(); void recent.reload() }} />
        </Step>
      )}

      {listKey && <RecentList rows={recent.data} loading={recent.loading} error={recent.error} />}
    </div>
  )
}

export default function StatsEntryPage() {
  const { user } = useAuth()
  const stages = stageChoices(user?.statsStages)
  const [tab, setTab] = useState<Tab>('machine')
  const hasManual = stages.includes('PHOI')
  const hasSteel = canReceiveSteel(user)
  const hasMachine = stages.length > 0
  const available: Tab[] = [...(hasMachine ? (['machine'] as Tab[]) : []), ...(hasManual ? (['manual'] as Tab[]) : []), ...(hasSteel ? (['steel'] as Tab[]) : [])]
  const active: Tab = available.includes(tab) ? tab : (available[0] ?? 'machine')

  // Quét tem QR bằng camera điện thoại: link `/?m=..&p=nhap-san-luong&ws=<mã tem>` -> tra tem, chọn sẵn xưởng / tổ / máy (hoặc xưởng nhận sắt).
  const router = useRouter()
  const pathname = usePathname()
  const wsParam = useUrlParamValue('ws')
  const [handledWs, setHandledWs] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [tagError, setTagError] = useState<string | null>(null)
  const [steelWorkshopId, setSteelWorkshopId] = useState<string | null>(null)
  const startedWs = useRef<string | null>(null)
  const availableRef = useRef(available)
  useEffect(() => { availableRef.current = available })
  const pendingTag = !!wsParam && handledWs !== wsParam

  useEffect(() => {
    if (!wsParam || startedWs.current === wsParam) return
    startedWs.current = wsParam
    getEntryByToken(wsParam)
      .then((tag) => {
        const t = tagTarget(tag, availableRef.current)
        if (t.tab === null) { setTagError(t.error); return }
        setTagError(null)
        setNotice(t.notice)
        if (t.tab === 'machine') { writeSaved(t.selection); setSteelWorkshopId(null) } else setSteelWorkshopId(t.workshopId)
        setTab(t.tab)
      })
      .catch((e) => setTagError(describeError(e).text))
      .finally(() => {
        setHandledWs(wsParam)
        // Bỏ mã tem khỏi địa chỉ để tải lại trang không áp lại.
        router.replace(urlWithoutParam(pathname, window.location.search, 'ws'), { scroll: false })
      })
  }, [wsParam, pathname, router])
  const clearNotice = () => setNotice(null)

  return (
    <div className="stats-entry-root floor-root" style={{ maxWidth: 720, margin: '0 auto', paddingBottom: 160 }}>
      <style>{BAR_FIX}</style>
      <h2 style={{ fontSize: 22, fontWeight: 700, margin: '0 0 4px' }}>Nhập sản lượng</h2>
      <div style={{ ...hint, marginBottom: 16 }}>
        Nhập số thay công nhân. Chọn đúng công nhân đã làm trước khi lưu.
      </div>

      {tagError && <div style={{ marginBottom: 16 }}><Banner tone="err">{tagError}</Banner></div>}
      {notice && !pendingTag && <div style={{ marginBottom: 16 }}><Banner tone="info">{notice}</Banner></div>}

      {pendingTag ? <div style={loadingText}>Đang mở theo tem…</div> : (<>
      {available.length > 1 && (
        <div style={{ ...chipRow, marginBottom: 16 }} role="tablist">
          {hasMachine && (
            <button type="button" role="tab" aria-selected={active === 'machine'} style={chip(active === 'machine')} onClick={() => { setTab('machine'); clearNotice() }}>
              Nhập theo máy
            </button>
          )}
          {hasManual && (
            <button type="button" role="tab" aria-selected={active === 'manual'} style={chip(active === 'manual')} onClick={() => { setTab('manual'); clearNotice() }}>
              Nhập tay (pat, chân nhôm, tồn chung)
            </button>
          )}
          {hasSteel && (
            <button type="button" role="tab" aria-selected={active === 'steel'} style={chip(active === 'steel')} onClick={() => { setTab('steel'); clearNotice() }}>
              Nhận sắt
            </button>
          )}
        </div>
      )}

      {available.length === 0
        ? <Banner tone="warn">Tài khoản này chưa được giao tổ nào để nhập thay. Báo quản trị viên.</Banner>
        : active === 'machine' ? <MachineTab stages={stages} onUserChange={clearNotice} />
          : active === 'manual' ? <ManualEntryTab />
            : <SteelReceiveTab initialWorkshopId={steelWorkshopId} onUserPick={clearNotice} />}
      </>)}
    </div>
  )
}
