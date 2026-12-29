'use client'

/** Tab "Đã nhập": 30 bảng gần nhất, trạng thái, lý do trả lại, xem lại cách cắt, xoá bảng chưa lên lệnh. */
import { useState } from 'react'
import Button from '../../../components/ui/Button'
import ConfirmModal from '../../../components/ConfirmModal'
import EmptyState from '../../../components/EmptyState'
import LoadingState from '../../../components/LoadingState'
import LoadErrorState from '../../../components/LoadErrorState'
import { deleteCutImport, getCutImport, listCutImports, type CutImportHistoryRow } from '../../../services/cut-import-api'
import { fmtDateTime } from '../../../utils/dateFormat'
import { errMsg } from '../../../utils/errors'
import { fmtNum } from '../../../utils/numberFormat'
import ImportedPlanView from '../ProductionPlan/ImportedPlanView'
import { useEntryLoad } from '../StatsEntry/useEntryLoad'
import { HISTORY_STATUS, historyNote, pct } from './cutImportModel'
import { CUT_IMPORT_CHANGED } from './useCutImportStatus'
import { num, panel } from './ui'

const TONE = {
  amber: { color: 'var(--amber)', background: 'var(--amber-bg)' },
  green: { color: 'var(--green)', background: 'var(--green-bg)' },
  red: { color: 'var(--red)', background: 'var(--red-bg)' },
  gray: { color: 'var(--text2)', background: 'var(--surface2)' },
}

export default function HistoryTab() {
  const list = useEntryLoad('cut-imports', () => listCutImports())
  const [removing, setRemoving] = useState<CutImportHistoryRow | null>(null)
  const [openId, setOpenId] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const close = () => { setRemoving(null); setError(null) }
  const remove = async () => {
    if (!removing || busy) return
    setBusy(true)
    setError(null)
    try {
      await deleteCutImport(removing.id)
      window.dispatchEvent(new Event(CUT_IMPORT_CHANGED))
      await list.reload()
      close()
    } catch (e) {
      setError(errMsg(e, 'Không xoá được bảng cắt'))
    } finally {
      setBusy(false)
    }
  }

  if (list.error) return <LoadErrorState error={list.error} onRetry={() => void list.reload()} />
  if (list.loading || !list.data) return <LoadingState />
  if (!list.data.length) return <EmptyState message="Chưa nhập bảng cắt nào." />

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {list.data.map((r) => {
        const status = HISTORY_STATUS[r.status]
        const note = historyNote(r)
        return (
          <div key={r.id} style={{ ...panel, padding: '14px 16px', overflowWrap: 'anywhere' }}>
            <div style={{ display: 'flex', gap: '8px 20px', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ flex: '1 1 240px', minWidth: 0 }}>
                <b style={{ fontSize: 14 }}>{r.items.map((i) => `${i.skuName ?? i.skuCode} ${fmtNum(i.quantity)} bộ`).join(' + ')}</b>
                <div style={{ fontSize: 12, color: 'var(--text2)' }}>{r.invoiceCode && <><b>Lệnh {r.invoiceCode}</b> · </>}{r.workshopName} · {r.createdByName} nhập {fmtDateTime(r.createdAt)}</div>
                <div style={{ fontSize: 12, color: 'var(--text2)' }}>{r.fileNames.join(', ')}</div>
              </div>
              <div style={{ ...num, fontSize: 13, color: 'var(--text2)' }}>
                {fmtNum(r.totalBars)} cây · hao hụt {pct(r.wastePct)}
                {!!r.extraSegments && <> · <b style={{ color: 'var(--amber)' }}>thừa {fmtNum(r.extraSegments)} đoạn</b></>}
              </div>
              <span style={{ fontSize: 12, fontWeight: 650, padding: '3px 10px', borderRadius: 999, ...TONE[status?.tone ?? 'gray'] }}>
                {status?.label ?? 'Không rõ trạng thái'}
              </span>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {r.canDelete && <Button variant="danger" onClick={() => setRemoving(r)}>Xoá bảng cắt</Button>}
                <Button aria-expanded={openId === r.id} onClick={() => setOpenId(openId === r.id ? null : r.id)}>{openId === r.id ? 'Đóng bảng cắt' : 'Xem bảng cắt'}</Button>
              </div>
            </div>
            {openId === r.id && <div style={{ marginTop: 12 }}><ImportedPlanView id={r.id} load={getCutImport} /></div>}
            {note && <div style={{ fontSize: 13, color: 'var(--red)', paddingTop: 8, marginTop: 8, borderTop: '1px solid var(--border)' }}>{note}</div>}
          </div>
        )
      })}
      <ConfirmModal open={!!removing} danger busy={busy} error={error} title="Xoá bảng cắt?" confirmLabel="Xoá bảng cắt" cancelLabel="Giữ lại"
        message={removing ? `${removing.items.map((i) => `${i.skuName ?? i.skuCode} ${fmtNum(i.quantity)} bộ`).join(' + ')}. ${removing.status === 'NOT_APPLIED' ? 'Lệnh vẫn cần nhập lại bảng cắt.' : 'KHSX sẽ không tạo lệnh từ bảng này được nữa.'}` : ''}
        onConfirm={() => void remove()} onCancel={() => { if (!busy) close() }} />
    </div>
  )
}
