'use client'
// Huỷ lệnh theo SKU - đợt 1 (23/11/2026, nghiệp vụ trả lời 7 câu): Sếp duyệt / từ chối đề nghị huỷ 1 SKU của KHSX. Duyệt: lệnh SX của
// SKU dừng hẳn (xưởng hết thấy), KCS chấm nốt, đoạn đã cắt vào dư kho Phôi, hàng đóng gói / khung đan KHSX chuyển sang đơn khác, dòng đơn bán về "chưa lên lệnh" để lên lệnh lại, dòng mua
// chưa ký tự giảm, dòng đã ký: người mua liên hệ NCC. BE kiểm hết (đã giao hàng, còn nằm trong booking...). Không hiện mã PI.
import { useState } from 'react'
import { useFetch } from '../../../hooks/useFetch'
import { useWorkQueue } from '../../../context/WorkQueueContext'
import { useIsMobile } from '../../../hooks/useMediaQuery'
import { useRealtimeRefetch } from '../../../realtime/hooks'
import {
  decideOrderCancel,
  getOrderCancelRequests,
  type OrderCancelRequestDto,
  type OrderCancelStatus,
} from '../../../services/order-cancellations-api'
import Modal from '../../../components/Modal'
import CancelImpactPanel from './CancelImpactPanel'
import LoadErrorState from '../../../components/LoadErrorState'
import LoadingState from '../../../components/LoadingState'
import EmptyState from '../../../components/EmptyState'
import { buttonStyle } from '../../../components/ui/Button'
import ReasonModal from '../../../components/ReasonModal'
import RefreshButton from '../../../components/RefreshButton'
import { th, td } from '../../../styles/table'
import { AllClear, Chip, InfoNote, Panel, Segmented, num, wrapText, type Tone } from './bossUi'
import { errMsg } from '../../../utils/errors'
import { fmtDateTimeVN } from './duyetDoiMoc'

type View = 'PENDING' | 'DECIDED'

const STATUS_TEXT: Record<OrderCancelStatus, string> = {
  PENDING: 'Chờ duyệt',
  APPROVED: 'Đã duyệt huỷ',
  REJECTED: 'Từ chối',
  WITHDRAWN: 'KHSX đã rút lại',
}

const STATUS_TONE: Record<OrderCancelStatus, Tone> = { PENDING: 'warn', APPROVED: 'danger', REJECTED: 'neutral', WITHDRAWN: 'neutral' }

const lenhOf = (r: OrderCancelRequestDto) => r.lenhCode ?? r.lsxCode ?? r.poNumber

export default function DuyetHuyLenhPage() {
  const isMobile = useIsMobile()
  const [view, setView] = useState<View>('PENDING')
  const [notice, setNotice] = useState<string | null>(null)
  const { data, isLoading, error, refetch } = useFetch(
    async () => {
      if (view === 'PENDING') return getOrderCancelRequests({ status: 'PENDING' })
      const all = await getOrderCancelRequests()
      return all.filter(r => r.status !== 'PENDING')
    },
    [view],
  )
  useRealtimeRefetch(['production-orders'], refetch)
  const { refresh: refreshWorkQueue } = useWorkQueue()

  const [approveTarget, setApproveTarget] = useState<OrderCancelRequestDto | null>(null)
  const [rejectTarget, setRejectTarget] = useState<OrderCancelRequestDto | null>(null)
  // Câu 8: xem lại ảnh hưởng của đề nghị đã quyết (số chụp lúc duyệt).
  const [viewTarget, setViewTarget] = useState<OrderCancelRequestDto | null>(null)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)

  const closeModals = () => { setApproveTarget(null); setRejectTarget(null); setReason(''); setActionError(null) }
  const decide = async (r: OrderCancelRequestDto, approve: boolean) => {
    setBusy(true)
    setActionError(null)
    try {
      await decideOrderCancel(r.id, approve ? { approve: true } : { approve: false, note: reason.trim() })
      closeModals()
      setNotice(approve
        ? `Đã duyệt huỷ lệnh ${lenhOf(r)} (${r.factoryCode}). SKU đã về "chưa lên lệnh".`
        : `Đã từ chối huỷ lệnh ${lenhOf(r)} - lệnh chạy tiếp.`)
      refetch()
      void refreshWorkQueue()
    } catch (e) {
      setActionError(errMsg(e))
    } finally {
      setBusy(false)
    }
  }

  const rows = data ?? []

  // Ô thao tác (chờ duyệt) / kết quả (đã quyết): dùng chung cho bảng desktop và thẻ điện thoại.
  const renderAction = (r: OrderCancelRequestDto) => r.status === 'PENDING' ? (
    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
      <button
        onClick={() => { setActionError(null); setApproveTarget(r) }}
        style={{ ...buttonStyle('primary', 'md'), background: 'var(--bg-c62828)' }}
      >Duyệt huỷ</button>{/* nền đỏ: duyệt huỷ là dừng xưởng làm SKU - cùng màu nút xác nhận trong hộp thoại (QA V4, 11/12) */}
      <button
        onClick={() => { setActionError(null); setReason(''); setRejectTarget(r) }}
        style={buttonStyle('danger', 'md')}
      >Từ chối</button>
    </div>
  ) : (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'flex-start', ...wrapText }}>
      <Chip tone={STATUS_TONE[r.status]}>{STATUS_TEXT[r.status]}</Chip>
      {r.decisionNote && <div style={{ fontSize: 12, color: 'var(--text2)', ...wrapText }}>{r.status === 'REJECTED' ? 'Lý do: ' : ''}{r.decisionNote}</div>}
      {r.decidedByName && <div style={{ fontSize: 12, color: 'var(--text2)', ...num }}>{r.decidedByName} · {fmtDateTimeVN(r.decidedAt)}</div>}
      {r.status === 'APPROVED' && (
        <button onClick={() => setViewTarget(r)} style={{ minHeight: 36, padding: 0, border: 'none', background: 'none', color: 'var(--blue-text)', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>Xem sắt / mua / hàng</button>
      )}
    </div>
  )

  return (
    <div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', marginBottom: 16 }}>
        <Segmented<View> ariaLabel="Lọc" value={view} onChange={v => { setView(v); setNotice(null) }} items={[{ key: 'PENDING', label: 'Chờ duyệt' }, { key: 'DECIDED', label: 'Đã quyết' }]} />
        <span style={{ flex: 1 }} />
        <RefreshButton onRefresh={refetch} loading={isLoading} />
      </div>
      {view === 'PENDING' && (
        <InfoNote>
          <div>Kế hoạch SX xin huỷ SKU của lệnh đã duyệt.</div>
          {/* Đoạn giải thích hệ quả dài: gập lại, giữ nguyên chữ (rà giao diện 14/12/2026, A-13). */}
          <details style={{ marginTop: 4 }}>
            <summary style={{ cursor: 'pointer', fontWeight: 600 }}>Cách làm</summary>
            <div style={{ marginTop: 4 }}>
              Duyệt thì xưởng dừng làm SKU đó (KCS chấm nốt đợt đã báo), đoạn đã cắt vào dư kho
              Phôi, hàng đã đóng gói Kế hoạch SX chuyển sang đơn khác được, khung đã đan vào tồn kho Thành phẩm cho lệnh sau cùng mảnh + màu dây
              tự lấy, SKU về &quot;chưa lên lệnh&quot; để lên lệnh lại.
            </div>
          </details>
        </InfoNote>
      )}
      {notice && <InfoNote tone="ok">{notice}</InfoNote>}

      {error && !data ? (
        <LoadErrorState error={error} onRetry={refetch} />
      ) : isLoading && !data ? (
        <LoadingState />
      ) : rows.length === 0 ? (
        <Panel title="Đề nghị huỷ lệnh">
          {view === 'PENDING'
            ? <AllClear>Không có đề nghị huỷ lệnh nào chờ duyệt.</AllClear>
            : <EmptyState bare message="Chưa có đề nghị huỷ lệnh nào đã quyết." />}
        </Panel>
      ) : isMobile ? (
        <Panel title="Đề nghị huỷ lệnh" count={rows.length}>
          <div className="boss-row-list">
            {rows.map(r => (
              <div key={r.id} className="boss-row" style={{ padding: '12px 16px', borderBottom: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'baseline' }}>
                  <span style={{ fontWeight: 700, fontSize: 13, ...wrapText }}>{lenhOf(r)}</span>
                  <span style={{ fontSize: 12, color: 'var(--text2)', whiteSpace: 'nowrap', ...num }}>{r.factoryCode} × {r.quantity}</span>
                </div>
                <div style={{ fontSize: 13, whiteSpace: 'normal', ...wrapText }}>{r.reason}</div>
                <div style={{ fontSize: 12, color: 'var(--text2)', ...num }}>{r.requestedByName} · {fmtDateTimeVN(r.requestedAt)}</div>
                {renderAction(r)}
              </div>
            ))}
          </div>
        </Panel>
      ) : (
        <Panel title="Đề nghị huỷ lệnh" count={rows.length}>
         <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ background: 'var(--surface2)', textAlign: 'left' }}>
                <th style={th}>Lệnh</th>
                <th style={th}>SKU</th>
                <th style={{ ...th, textAlign: 'right' }}>SL</th>
                <th style={th}>Lý do</th>
                <th style={th}>Người đề nghị</th>
                <th style={th}>{view === 'PENDING' ? 'Thao tác' : 'Kết quả'}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(r => (
                <tr key={r.id} style={{ borderTop: '1px solid var(--border)', verticalAlign: 'top' }}>
                  <td style={{ ...td, fontWeight: 600 }}>{lenhOf(r)}</td>
                  <td style={td}>{r.factoryCode}</td>
                  <td style={{ ...td, textAlign: 'right', ...num }}>{r.quantity}</td>
                  <td style={{ ...td, maxWidth: 320, whiteSpace: 'normal', overflowWrap: 'anywhere' }}>{r.reason}</td>
                  <td style={td}>
                    <div>{r.requestedByName}</div>
                    <div style={{ fontSize: 12, color: 'var(--text2)', ...num }}>{fmtDateTimeVN(r.requestedAt)}</div>
                  </td>
                  <td style={td}>{renderAction(r)}</td>
                </tr>
              ))}
            </tbody>
          </table>
         </div>
        </Panel>
      )}

      <Modal open={approveTarget != null} onClose={busy ? undefined : closeModals} maxWidth={760}>
        {approveTarget && (
          <>
            <h3 style={{ margin: '0 0 6px', fontSize: 16, fontWeight: 700 }}>Duyệt huỷ lệnh {lenhOf(approveTarget)}</h3>
            <p style={{ margin: '0 0 4px', fontSize: 13, color: 'var(--text2)' }}>
              Huỷ SKU {approveTarget.factoryCode} ({approveTarget.quantity} cái)? Xưởng dừng làm SKU này, không hoàn tác được. SKU về
              &quot;chưa lên lệnh&quot; để Kế hoạch SX lên lệnh lại.
            </p>
            <CancelImpactPanel requestId={approveTarget.id} />
            {actionError && <div style={{ marginTop: 12, color: 'var(--fg-c62828)', fontSize: 12.5 }}>{actionError}</div>}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 18 }}>
              <button onClick={closeModals} disabled={busy} style={{ minHeight: 40, padding: '0 16px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text)', fontSize: 13, cursor: busy ? 'not-allowed' : 'pointer', opacity: busy ? 0.5 : 1 }}>Hủy</button>
              <button
                onClick={() => void decide(approveTarget, true)}
                disabled={busy}
                style={{ minHeight: 40, padding: '0 16px', borderRadius: 8, border: 'none', background: 'var(--bg-c62828)', color: '#fff', fontSize: 13, fontWeight: 600, cursor: busy ? 'not-allowed' : 'pointer', opacity: busy ? 0.5 : 1 }}
              >{busy ? 'Đang huỷ...' : 'Duyệt huỷ'}</button>
            </div>
          </>
        )}
      </Modal>
      <Modal open={viewTarget != null} onClose={() => setViewTarget(null)} maxWidth={760}>
        {viewTarget && (
          <>
            <h3 style={{ margin: '0 0 6px', fontSize: 16, fontWeight: 700 }}>Lệnh {lenhOf(viewTarget)} · {viewTarget.factoryCode}</h3>
            <CancelImpactPanel requestId={viewTarget.id} />
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 18 }}>
              <button onClick={() => setViewTarget(null)} style={{ minHeight: 40, padding: '0 16px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text)', fontSize: 13, cursor: 'pointer' }}>Đóng</button>
            </div>
          </>
        )}
      </Modal>
      <ReasonModal
        open={rejectTarget != null}
        title="Từ chối huỷ lệnh"
        description={rejectTarget ? `Lệnh ${lenhOf(rejectTarget)} (${rejectTarget.factoryCode}) chạy tiếp. Kế hoạch SX nhận lý do.` : undefined}
        reason={reason}
        onReasonChange={setReason}
        placeholder="Lý do từ chối"
        confirmLabel="Từ chối"
        busy={busy}
        confirmDisabled={reason.trim().length === 0}
        error={actionError}
        onConfirm={() => rejectTarget && void decide(rejectTarget, false)}
        onCancel={closeModals}
      />
    </div>
  )
}
