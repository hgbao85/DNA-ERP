'use client'
// Phần A – Đợt 9 (YC2): màn Sếp duyệt đổi mốc lệnh SX. KHSX sửa mốc lệnh đã duyệt (sửa tay / Excel) -> 1 lô chờ Sếp;
// xưởng vẫn chạy theo mốc cũ tới khi Sếp duyệt. Sếp duyệt -> mốc mới có hiệu lực + báo Mua hàng, QLSX, Kho; từ chối -> giữ mốc cũ,
// KHSX nhận lý do. FE chỉ trình bày + gửi quyết định; BE tính hết (cảnh báo, kiểm mốc đã đổi từ lúc gửi...). Không hiện mã PI.
import { useMemo, useState } from 'react'
import { CalendarClock } from 'lucide-react'
import { useFetch } from '../../../hooks/useFetch'
import { useWorkQueue } from '../../../context/WorkQueueContext'
import { useIsMobile } from '../../../hooks/useMediaQuery'
import {
  DEADLINE_PARTIAL_APPROVAL,
  decideDeadlineChangeBatch,
  getDeadlineChangeBatches,
  type DeadlineChangeBatchDto,
  type DeadlineChangeRequestDto,
} from '../../../services/deadline-changes-api'
import ConfirmModal from '../../../components/ConfirmModal'
import LoadErrorState from '../../../components/LoadErrorState'
import LoadingState from '../../../components/LoadingState'
import ReasonModal from '../../../components/ReasonModal'
import RefreshButton from '../../../components/RefreshButton'
import { th, td } from '../../../styles/table'
import { Chip, InfoNote, Panel, Segmented, TONE, num, wrapText, type Tone } from './bossUi'
import { errMsg } from '../../../utils/errors'
import {
  approvablePending, canApproveAny, changeText, confirmApproveText, defaultSelection, fmtDateTimeVN, isBlocked, pendingRequests, planApprove,
  planRejectAll, reasonDescription, reasonValid, resultMessage, skuCount, sortOldestFirst, sourceLabel, statusText, type DecisionPlan,
} from './duyetDoiMoc'

type View = 'PENDING' | 'DECIDED'

const BTN_MIN = 40
const OK_BTN: React.CSSProperties = { minHeight: BTN_MIN, padding: '0 20px', background: 'var(--bg-2e7d32)', border: 'none', borderRadius: 8, fontSize: 13, fontWeight: 600, color: '#fff' }
const NO_BTN: React.CSSProperties = { minHeight: BTN_MIN, padding: '0 20px', background: 'transparent', border: '1px solid var(--fg-c62828)', borderRadius: 8, fontSize: 13, fontWeight: 600, color: 'var(--fg-c62828)' }
const disabledLook = (off: boolean): React.CSSProperties => ({ cursor: off ? 'not-allowed' : 'pointer', opacity: off ? 0.5 : 1 })

// Đợt 9 phần 2 (Q9-1): 1 yêu cầu có thể có nhiều dòng mốc (mốc sau tự dời theo) -> điện thoại cho xuống dòng, không tràn ngang.
function ChangesCell({ r, wrap }: { r: DeadlineChangeRequestDto; wrap?: boolean }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
      {r.changes.map(c => <div key={c.key} style={{ fontSize: 13, whiteSpace: wrap ? 'normal' : 'nowrap', overflowWrap: 'anywhere', ...num }}>{changeText(c)}</div>)}
    </div>
  )
}

function WarningsCell({ r }: { r: DeadlineChangeRequestDto }) {
  const blocked = isBlocked(r)
  if (r.warnings.length === 0 && !blocked) return <span style={{ color: 'var(--text3)' }}>-</span>
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      {/* Đợt 9 phần 2 (Q9-3): yêu cầu bị chặn chỉ từ chối được -> nói rõ ngay trong thẻ. */}
      {blocked && <span style={{ fontSize: 12, fontWeight: 600, color: TONE.danger.fg, background: TONE.danger.bg, borderRadius: 8, padding: '3px 8px', overflowWrap: 'anywhere' }}>{r.blockedReason}</span>}
      {r.warnings.map((w, i) => <span key={i} style={{ background: TONE.warn.bg, color: TONE.warn.fg, borderRadius: 8, padding: '3px 8px', fontSize: 12, fontWeight: 600, overflowWrap: 'anywhere' }}>{w}</span>)}
    </div>
  )
}

function SkuCell({ r }: { r: DeadlineChangeRequestDto }) {
  return (
    <div>
      <div style={{ fontWeight: 600 }}>{r.skuCode}</div>
      {r.skuName && <div style={{ fontSize: 12, color: 'var(--text3)' }}>{r.skuName}</div>}
    </div>
  )
}

/** Mô tả quyết định của yêu cầu đã chốt (chế độ chỉ xem). */
function DecidedCell({ r, batch }: { r: DeadlineChangeRequestDto; batch: DeadlineChangeBatchDto }) {
  const tone: Tone = r.status === 'APPROVED' ? 'ok' : r.status === 'REJECTED' ? 'danger' : 'neutral'
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'flex-start' }}>
      <Chip tone={tone}>{statusText(r.status)}</Chip>
      {r.status === 'REJECTED' && r.rejectReason && <div style={{ fontSize: 12, color: 'var(--text2)', ...wrapText }}>Lý do: {r.rejectReason}</div>}
      {batch.decidedBy && r.status !== 'CANCELLED' && (
        <div style={{ fontSize: 12, color: 'var(--text3)', ...num }}>{batch.decidedBy.name} · {fmtDateTimeVN(batch.decidedAt)}</div>
      )}
    </div>
  )
}

function BatchBlock({ batch, readOnly, onDone }: { batch: DeadlineChangeBatchDto; readOnly: boolean; onDone: (msg: string) => void }) {
  const isMobile = useIsMobile()
  const pending = useMemo(() => pendingRequests(batch), [batch])
  const [selected, setSelected] = useState<Set<string>>(() => defaultSelection(batch))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [plan, setPlan] = useState<DecisionPlan | null>(null)
  const [reason, setReason] = useState('')

  const toggle = (id: string) => setSelected(prev => {
    const next = new Set(prev)
    if (next.has(id)) next.delete(id); else next.add(id)
    return next
  })
  // Chọn hết chỉ tính yêu cầu duyệt được (bỏ qua yêu cầu bị chặn).
  const selectable = useMemo(() => approvablePending(batch), [batch])
  const blockedCount = pending.length - selectable.length
  const allChosen = selectable.length > 0 && selectable.every(r => selected.has(r.id))
  const toggleAll = () => setSelected(allChosen ? new Set() : defaultSelection(batch))

  const approvePlan = planApprove(batch, selected, DEADLINE_PARTIAL_APPROVAL)
  const canApprove = approvePlan.approveCount > 0 && pending.length > 0
  const approveHint = canApprove ? undefined
    : !canApproveAny(batch) && pending.length > 0 ? 'Lệnh đã bắt đầu cắt phôi (hoặc đã kết thúc) nên không duyệt đổi mốc được nữa, chỉ từ chối được'
    : 'Chọn ít nhất 1 yêu cầu để duyệt'
  // Mở hộp quyết định: điền sẵn lý do khi mọi yêu cầu bị từ chối đều là yêu cầu bị chặn (không ghi đè chữ Sếp đã gõ).
  const openPlan = (p: DecisionPlan) => { if (!reason.trim() && p.suggestedReason) setReason(p.suggestedReason); setPlan(p) }

  const close = () => { if (!busy) { setPlan(null); setReason(''); setError(null) } }
  const submit = async () => {
    if (!plan) return
    setBusy(true)
    setError(null)
    try {
      await decideDeadlineChangeBatch(batch.id, { approveRequestIds: plan.approveRequestIds, ...(plan.needsReason ? { rejectReason: reason.trim() } : {}) })
      const msg = resultMessage(plan)
      setPlan(null)
      setReason('')
      onDone(msg)
    } catch (e) {
      // 409 (mốc đã đổi từ lúc gửi) và mọi lỗi BE khác: hiện nguyên câu BE, hộp vẫn mở.
      setError(errMsg(e, 'Không quyết được lô này'))
    } finally {
      setBusy(false)
    }
  }

  const showCheck = !readOnly && DEADLINE_PARTIAL_APPROVAL
  const colSpanHeads = ['Lệnh', 'SKU', 'SL', 'Mốc đổi', readOnly ? 'Kết quả' : 'Cảnh báo']

  return (
    <>
    <Panel title={<span style={{ display: 'inline-flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}><Chip>{sourceLabel(batch.source)}</Chip><span style={{ fontWeight: 400, fontSize: 13 }}>{skuCount(batch)} SKU</span></span>}>
      <div style={{ padding: '12px 16px', display: 'flex', flexWrap: 'wrap', gap: '6px 16px', alignItems: 'center', borderBottom: '1px solid var(--border)' }}>
        <span style={{ fontSize: 13 }}>Người gửi: <b>{batch.requestedBy.name}</b></span>
        <span style={{ fontSize: 13, color: 'var(--text2)', ...num }}>Lúc gửi: {fmtDateTimeVN(batch.requestedAt)}</span>
        {batch.note && <span style={{ fontSize: 12, color: 'var(--text3)', flexBasis: '100%', ...wrapText }}>Ghi chú: {batch.note}</span>}
        {readOnly && batch.decisionNote && <span style={{ fontSize: 12, color: 'var(--text2)', flexBasis: '100%' }}>Lý do Sếp ghi: {batch.decisionNote}</span>}
      </div>

      {isMobile ? (
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          {batch.requests.map(r => (
            <div key={r.id} style={{ padding: '12px 16px', borderTop: '1px solid var(--border)', display: 'flex', gap: 10, alignItems: 'flex-start' }}>
              {showCheck && r.status === 'PENDING' && (
                <input type="checkbox" checked={!isBlocked(r) && selected.has(r.id)} disabled={isBlocked(r)} onChange={() => toggle(r.id)} aria-label={`Chọn ${r.lenhCode} ${r.skuCode}`} style={{ marginTop: 4, width: 18, height: 18 }} />
              )}
              <div style={{ minWidth: 0, flex: 1, display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div style={{ fontFamily: 'monospace', fontWeight: 700, color: 'var(--fg-1d4ed8)' }}>{r.lenhCode}</div>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                  <SkuCell r={r} />
                  <span style={{ fontSize: 12, color: 'var(--text3)', ...num }}>×{r.quantity.toLocaleString('vi-VN')}</span>
                </div>
                <ChangesCell r={r} wrap />
                {readOnly ? <DecidedCell r={r} batch={batch} /> : (r.warnings.length > 0 || isBlocked(r)) && <WarningsCell r={r} />}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', minWidth: 640, borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ background: 'var(--surface2)', textAlign: 'left' }}>
                {showCheck && (
                  <th style={{ ...th, width: 36 }}>
                    <input type="checkbox" checked={allChosen} disabled={selectable.length === 0} onChange={toggleAll} aria-label="Chọn hết" />
                  </th>
                )}
                {colSpanHeads.map(h => <th key={h} style={{ ...th, textAlign: h === 'SL' ? 'right' : 'left' }}>{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {batch.requests.map(r => (
                <tr key={r.id} style={{ borderTop: '1px solid var(--border)', verticalAlign: 'top' }}>
                  {showCheck && (
                    <td style={td}>
                      {r.status === 'PENDING' && <input type="checkbox" checked={!isBlocked(r) && selected.has(r.id)} disabled={isBlocked(r)} onChange={() => toggle(r.id)} aria-label={`Chọn ${r.lenhCode} ${r.skuCode}`} />}
                    </td>
                  )}
                  <td style={{ ...td, fontFamily: 'monospace', fontWeight: 700, color: 'var(--fg-1d4ed8)', whiteSpace: 'nowrap' }}>{r.lenhCode}</td>
                  <td style={td}><SkuCell r={r} /></td>
                  <td style={{ ...td, textAlign: 'right', ...num }}>{r.quantity.toLocaleString('vi-VN')}</td>
                  <td style={td}><ChangesCell r={r} /></td>
                  <td style={td}>{readOnly ? <DecidedCell r={r} batch={batch} /> : <WarningsCell r={r} />}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {!readOnly && (
        <div style={{ padding: '12px 16px', display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', justifyContent: 'flex-end', borderTop: '1px solid var(--border)' }}>
          {DEADLINE_PARTIAL_APPROVAL && pending.length > 1 && (
            <span style={{ fontSize: 12, color: 'var(--text3)', marginRight: 'auto' }}>
              {selectable.length > 0
                ? `Đã chọn ${approvePlan.approveCount}/${selectable.length}. Yêu cầu bỏ chọn sẽ bị từ chối (phải ghi lý do).`
                : 'Không có yêu cầu nào duyệt được, chỉ từ chối được.'}
              {blockedCount > 0 && selectable.length > 0 && ` ${blockedCount} yêu cầu của lệnh đã bắt đầu cắt phôi không duyệt được, sẽ bị từ chối.`}
            </span>
          )}
          {pending.length === 1 && blockedCount === 1 && (
            <span style={{ fontSize: 12, color: 'var(--text3)', marginRight: 'auto' }}>Yêu cầu này không duyệt được, chỉ từ chối được.</span>
          )}
          <button
            onClick={() => openPlan(planRejectAll(batch))}
            disabled={busy || pending.length === 0}
            style={{ ...NO_BTN, ...disabledLook(busy || pending.length === 0) }}
          >
            Từ chối…
          </button>
          <button
            onClick={() => openPlan(approvePlan)}
            disabled={busy || !canApprove}
            title={approveHint}
            style={{ ...OK_BTN, ...disabledLook(busy || !canApprove) }}
          >
            Duyệt ({approvePlan.approveCount})
          </button>
        </div>
      )}
    </Panel>

      {/* Từ chối (cả lô) hoặc duyệt có bỏ chọn bớt: phải có lý do. */}
      <ReasonModal
        open={!!plan && plan.needsReason}
        title={plan && plan.approveCount > 0 ? `Duyệt ${plan.approveCount}, từ chối ${plan.rejectCount} yêu cầu` : 'Từ chối đổi mốc'}
        description={plan ? reasonDescription(plan) : ''}
        reason={reason}
        onReasonChange={setReason}
        placeholder="Lý do từ chối (bắt buộc)..."
        onCancel={close}
        onConfirm={submit}
        confirmLabel={plan && plan.approveCount > 0 ? 'Xác nhận' : 'Xác nhận từ chối'}
        confirmColor={plan && plan.approveCount > 0 ? 'var(--bg-2e7d32)' : 'var(--fg-c62828)'}
        confirmDisabled={!reasonValid(reason)}
        busy={busy}
        error={error}
      />
      {/* Duyệt hết: xác nhận ngắn. */}
      <ConfirmModal
        open={!!plan && !plan.needsReason}
        title="Duyệt đổi mốc"
        message={plan ? confirmApproveText(plan) : ''}
        confirmLabel="Duyệt"
        busy={busy}
        error={error}
        onConfirm={submit}
        onCancel={close}
      />
    </>
  )
}

export default function DuyetDoiMocPage() {
  const [view, setView] = useState<View>('PENDING')
  const [notice, setNotice] = useState<string | null>(null)
  const { data, isLoading, error, refetch } = useFetch(() => getDeadlineChangeBatches({ status: view }), [view])

  const batches = useMemo(() => {
    const list = data ?? []
    // Chờ duyệt: cũ nhất trước. Đã quyết: mới quyết trước.
    return view === 'PENDING' ? sortOldestFirst(list) : [...list].sort((a, b) => new Date(b.decidedAt ?? b.requestedAt).getTime() - new Date(a.decidedAt ?? a.requestedAt).getTime())
  }, [data, view])

  // Quyết xong: tải lại danh sách + số nhắc việc trên menu ngay (không chờ lượt poll).
  const { refresh: refreshWorkQueue } = useWorkQueue()
  const done = (msg: string) => { setNotice(msg); refetch(); void refreshWorkQueue() }

  return (
    <div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', marginBottom: 16 }}>
        <Segmented<View> ariaLabel="Lọc" value={view} onChange={v => { setView(v); setNotice(null) }} items={[{ key: 'PENDING', label: 'Chờ duyệt' }, { key: 'DECIDED', label: 'Đã quyết' }]} />
        <span style={{ flex: 1 }} />
        <RefreshButton onRefresh={refetch} loading={isLoading} style={{ minHeight: 40 }} />
      </div>
      {view === 'PENDING' && (
        <InfoNote>Lệnh đã duyệt mà Kế hoạch SX xin đổi mốc. Trong lúc chờ, xưởng vẫn chạy theo mốc cũ.</InfoNote>
      )}
      {notice && <InfoNote tone="ok">{notice}</InfoNote>}

      {error && !data ? (
        <LoadErrorState error={error} onRetry={refetch} />
      ) : isLoading && !data ? (
        <LoadingState />
      ) : batches.length === 0 ? (
        <Panel title="Lô đổi mốc">
          <div style={{ padding: '36px 24px', textAlign: 'center', color: 'var(--text3)', fontSize: 13 }}>
            <CalendarClock size={28} style={{ opacity: 0.4, marginBottom: 8 }} />
            <div>{view === 'PENDING' ? 'Không có lô đổi mốc nào chờ duyệt.' : 'Chưa có lô đổi mốc nào đã quyết.'}</div>
          </div>
        </Panel>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {error && <LoadErrorState error={error} onRetry={refetch} />}
          {batches.map(b => <BatchBlock key={`${b.id}:${b.requests.map(r => r.id + r.status).join(',')}`} batch={b} readOnly={view === 'DECIDED'} onDone={done} />)}
        </div>
      )}
    </div>
  )
}
