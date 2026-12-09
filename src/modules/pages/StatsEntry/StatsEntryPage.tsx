'use client'

/**
 * Màn "Nhập sản lượng" (Gói 2, 08/12/2026): thống kê nhập sản lượng THAY công nhân ở xưởng đã bật công tắc.
 * Thứ tự: xưởng -> tổ -> máy / điểm -> công nhân -> lệnh -> sản phẩm -> số -> bảng xác nhận -> "Đúng, lưu".
 * Lưu xong giữ xưởng, tổ, máy, công nhân, lệnh, sản phẩm; chỉ ô số về trống để nhập tiếp ngay (AC35).
 * Tab "Nhập tay" (chỉ tổ Phôi): pat theo lệnh, chân nhôm, chốt - pat tồn chung.
 */

import { useEffect, useRef, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { useAuth } from '../../../context/AuthContext'
import { useUrlParamValue } from '../../../hooks/useUrlState'
import {
  getEntryByToken, getEntryScope, listEntryRecent, listEntryWorkers, listEntryWorkstations,
} from '../../../services/floor-entry-api'
import { describeError } from '../Floor/floorUi'
import { Banner } from '../Floor/scan/ScanParts'
import { chip, chipRow, column, hint, loadingText } from '../Floor/scan/scanUi'
import EntrySelector from './EntrySelector'
import { keepWorkshop, RECENT_FIRST, RECENT_MORE } from './entryFlowModel'
import MachineEntry from './MachineEntry'
import ManualEntryTab from './ManualEntryTab'
import RecentList from './RecentList'
import SteelReceiveTab from './SteelReceiveTab'
import { canReceiveSteel } from './steelReceiveModel'
import {
  changeSelection, defaultWorkshopId, EMPTY_SELECTION, noWorkshopText, tagTarget, urlWithoutParam, userStageChoices, workshopChoices,
  type EntrySelection, type EntryTabId, type SelectionField,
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

type Choices = ReturnType<typeof workshopChoices>

/** Tab "Nhập theo máy": đủ 4 bước chọn (Xưởng / Tổ / Máy / Công nhân) rồi lệnh, sản phẩm, số. */
function MachineTab({ stages, choices, sel, set, onReceiveNow, onUserChange }: {
  stages: ReturnType<typeof userStageChoices>; choices: Choices; sel: EntrySelection
  set: (field: SelectionField, value: string | null) => void
  onReceiveNow: (steelIssueId: string) => void; onUserChange: () => void
}) {
  const enabledWorkshop = choices.find((c) => c.id === sel.workshopId)?.enabled ? sel.workshopId : null
  const stage = sel.stage
  const listKey = enabledWorkshop && stage ? `${enabledWorkshop}|${stage}` : null
  const machines = useEntryLoad(listKey && `machines|${listKey}`, () => listEntryWorkstations(enabledWorkshop as string, stage!))
  const workers = useEntryLoad(listKey && `workers|${listKey}`, () => listEntryWorkers(enabledWorkshop as string, stage!))
  const recent = useEntryLoad(listKey && `recent|${listKey}`, () => listEntryRecent(enabledWorkshop as string, stage!, RECENT_FIRST + RECENT_MORE))

  const machineList = machines.data
  // Chỉ 1 máy / điểm thì chọn sẵn (tính lúc vẽ, người dùng chọn khác thì theo người dùng).
  const workstationId = sel.workstationId ?? (machineList && machineList.length === 1 ? machineList[0].id : null)
  const full: EntrySelection = { ...sel, workstationId }
  const machine = machineList?.find((m) => m.id === workstationId) ?? null
  const worker = workers.data?.find((w) => w.id === sel.workerId) ?? null
  const blockText = noWorkshopText(choices)
  const disabledPicked = !!sel.workshopId && !enabledWorkshop

  return (
    <div style={column(14)}>
      {blockText && <Banner tone="warn">{blockText}</Banner>}
      {disabledPicked && !blockText && <Banner tone="warn">Xưởng này chưa bật nhập sản lượng thay công nhân. Chọn xưởng khác hoặc báo quản trị viên.</Banner>}

      <EntrySelector mode="machine" choices={choices} allowDisabledWorkshop={false} stages={stages} sel={full}
        machines={{ list: machineList, loading: machines.loading, error: machines.error }}
        workers={{ list: workers.data, loading: workers.loading, error: workers.error }}
        onSet={(f, v) => { set(f, v); onUserChange() }} />

      {machine && worker && (
        <MachineEntry key={`${machine.id}|${worker.id}`} workstation={machine} worker={worker} sel={full}
          onPickPi={(id) => set('productionInvoiceId', id)} onPickOrder={(id) => set('productionOrderId', id)}
          onReceiveNow={onReceiveNow}
          onSaved={() => { onUserChange(); void recent.reload() }} />
      )}

      {listKey && <RecentList rows={recent.data} loading={recent.loading} error={recent.error} />}
    </div>
  )
}

export default function StatsEntryPage() {
  const { user } = useAuth()
  const stages = userStageChoices(user)
  const [tab, setTab] = useState<Tab>('machine')
  const hasManual = stages.includes('PHOI')
  const hasSteel = canReceiveSteel(user)
  const hasMachine = stages.length > 0
  const available: Tab[] = [...(hasMachine ? (['machine'] as Tab[]) : []), ...(hasManual ? (['manual'] as Tab[]) : []), ...(hasSteel ? (['steel'] as Tab[]) : [])]
  const active: Tab = available.includes(tab) ? tab : (available[0] ?? 'machine')

  // Lựa chọn xưởng + tổ (và máy, công nhân, lệnh, sản phẩm) dùng chung cho cả 3 tab; nhớ trong phiên trình duyệt.
  const scope = useEntryLoad('scope', () => getEntryScope())
  const [picked, setPicked] = useState<EntrySelection>(readSaved)
  const choices = workshopChoices(scope.data?.workshops)
  const soleWorkshop = choices.length === 1 ? choices[0].id : null
  const valid = keepWorkshop(picked, choices.map((c) => c.id))
  // Chỉ 1 xưởng bật (hoặc chỉ có 1 xưởng) / 1 tổ thì chọn sẵn (tính lúc vẽ, người dùng chọn khác thì theo người dùng).
  const sel: EntrySelection = {
    ...valid,
    workshopId: valid.workshopId ?? defaultWorkshopId(choices) ?? soleWorkshop,
    stage: valid.stage ?? (stages.length === 1 ? stages[0] : null),
  }
  const set = (field: SelectionField, value: string | null) => {
    const next = changeSelection(sel, field, value)
    writeSaved(next)
    setPicked(next)
  }

  // Quét tem QR bằng camera điện thoại: link `/?m=..&p=nhap-san-luong&ws=<mã tem>` -> tra tem, chọn sẵn xưởng / tổ / máy (hoặc xưởng nhận sắt).
  const router = useRouter()
  const pathname = usePathname()
  const wsParam = useUrlParamValue('ws')
  const [handledWs, setHandledWs] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [tagError, setTagError] = useState<string | null>(null)
  const [steelIssueId, setSteelIssueId] = useState<string | null>(null)
  const startedWs = useRef<string | null>(null)
  const availableRef = useRef(available)
  useEffect(() => { availableRef.current = available })
  const selRef = useRef(sel)
  useEffect(() => { selRef.current = sel })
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
        const next = t.tab === 'machine' ? t.selection : changeSelection(selRef.current, 'workshopId', t.workshopId)
        writeSaved(next)
        setPicked(next)
        setSteelIssueId(null)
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
  const goTab = (t: Tab) => { setTab(t); setSteelIssueId(null); clearNotice() }
  // "Nhận ngay" ở màn nhập theo máy: sang mục Nhận sắt của đúng xưởng đang chọn, lô đó chọn sẵn.
  const receiveNow = (issueId: string) => { setSteelIssueId(issueId); setTab('steel'); clearNotice() }

  return (
    <div className="stats-entry-root floor-root" style={{ maxWidth: 720, margin: '0 auto', paddingBottom: 160 }}>
      <style>{BAR_FIX}</style>
      <h2 style={{ fontSize: 22, fontWeight: 700, margin: '0 0 4px' }}>Nhập sản lượng</h2>
      <div style={{ ...hint, marginBottom: 12 }}>
        Nhập số thay công nhân. Chọn đúng công nhân đã làm trước khi lưu.
      </div>

      {tagError && <div style={{ marginBottom: 12 }}><Banner tone="err">{tagError}</Banner></div>}
      {notice && !pendingTag && <div style={{ marginBottom: 12 }}><Banner tone="info">{notice}</Banner></div>}

      {pendingTag ? <div style={loadingText}>Đang mở theo tem…</div> : (<>
      {available.length > 1 && (
        <div style={{ ...chipRow, marginBottom: 12 }} role="tablist">
          {hasMachine && (
            <button type="button" role="tab" aria-selected={active === 'machine'} style={chip(active === 'machine')} onClick={() => goTab('machine')}>
              Nhập theo máy
            </button>
          )}
          {hasManual && (
            <button type="button" role="tab" aria-selected={active === 'manual'} style={chip(active === 'manual')} onClick={() => goTab('manual')}
              title="Pat, mảnh vật tư thành phẩm, chân nhôm, chốt / pat tồn chung">
              Nhập tay
            </button>
          )}
          {hasSteel && (
            <button type="button" role="tab" aria-selected={active === 'steel'} style={chip(active === 'steel')} onClick={() => goTab('steel')}>
              Nhận sắt
            </button>
          )}
        </div>
      )}

      {available.length === 0 ? <Banner tone="warn">Tài khoản này chưa được giao tổ nào để nhập thay. Báo quản trị viên.</Banner>
        : scope.error ? <Banner tone="err">{scope.error}</Banner>
          : scope.loading || !scope.data ? <div style={loadingText}>Đang tải…</div>
            : active === 'machine' ? (
              <MachineTab stages={stages} choices={choices} sel={sel} set={set} onReceiveNow={receiveNow} onUserChange={clearNotice} />
            ) : (
              <div style={column(14)}>
                {choices.length === 0 && <Banner tone="warn">Tài khoản này chưa được gắn xưởng nào để nhập. Báo quản trị viên.</Banner>}
                <EntrySelector mode="workshop" choices={choices} allowDisabledWorkshop={active === 'steel'} stages={stages} sel={sel}
                  machines={{ list: null, loading: false, error: null }} workers={{ list: null, loading: false, error: null }}
                  onSet={(f, v) => { set(f, v); clearNotice() }} />
                {active === 'manual'
                  ? <ManualEntryTab workshopId={sel.workshopId} />
                  : <SteelReceiveTab workshopId={sel.workshopId} highlightIssueId={steelIssueId} />}
              </div>
            )}
      </>)}
    </div>
  )
}
