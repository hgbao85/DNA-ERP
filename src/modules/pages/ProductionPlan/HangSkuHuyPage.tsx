'use client'
// Huỷ lệnh đợt 2 - Q5 / Q6 (nghiệp vụ 24/11/2026): KHSX chuyển hàng đã làm của SKU đã huỷ sang 1 dòng SKU đang chạy.
//  - Q5 hàng đã đóng gói: được giao cho đơn khách khác, điều kiện cùng sản phẩm + màu dây + vải nệm. Dòng nhận coi như đã đóng gói
//    thêm số đó (booking giao được).
//  - Q6 khung đã đan (nghiệp vụ trả lời lại 26/11/2026, câu 1b/2a/3a): KHÔNG chuyển tay nữa - khung đã nhận về (kể cả phần điểm đan
//    trả sau khi huỷ) thành tồn khung đan ở kho thành phẩm của lệnh bị huỷ, theo mảnh + màu dây; lệnh đang chạy cần đúng loại tự lấy
//    tồn trước, chỉ xuất đan phần còn thiếu. Ở đây chỉ hiện để biết.
import { useState } from 'react'
import { PackageOpen } from 'lucide-react'
import { useFetch } from '../../../hooks/useFetch'
import { useRealtimeRefetch } from '../../../realtime/hooks'
import { useAuth } from '../../../context/AuthContext'
import {
  cancelPackedTransfer,
  getCancelledGoods,
  getPackedTransfer,
  transferCancelledGoods,
  type CancelledGoodsRow,
  type CancelledGoodsKind,
} from '../../../services/order-cancellations-api'
import EmptyState from '../../../components/EmptyState'
import LoadErrorState from '../../../components/LoadErrorState'
import LoadingState from '../../../components/LoadingState'
import Modal from '../../../components/Modal'
import ReasonModal from '../../../components/ReasonModal'
import RefreshButton from '../../../components/RefreshButton'
import { buttonStyle } from '../../../components/ui/Button'
import { BossPageHeader } from '../Boss/bossUi'
import { compactTh as th, compactTd as td, tableWrap } from '../../../styles/table'
import { errMsg } from '../../../utils/errors'
import { canWritePlanning } from '../../../utils/writeAccess'
import { fmtDateTimeVN } from '../Boss/duyetDoiMoc'
import { printPackedSlip } from '../InboundWarehouse/printPackedSlip'

const btn: React.CSSProperties = buttonStyle('secondary', 'sm')

type Target = { row: CancelledGoodsRow; kind: CancelledGoodsKind; available: number; label: string }

export default function HangSkuHuyPage() {
  // 26/11/2026: Sếp được XEM màn này (BE cho BOSS đọc GET goods) nhưng KHÔNG chuyển hàng - nút "Chuyển" chỉ hiện với KHSX / Admin.
  // Tài khoản vừa Sếp vừa KHSX vẫn chuyển được (BE cho vai KHSX).
  // 01/12/2026: dùng chung luật canWritePlanning (Sếp thuần chỉ xem; Sếp kiêm KHSX và Admin vẫn chuyển được).
  const { user } = useAuth()
  const viewOnly = !canWritePlanning(user)
  const { data, isLoading, error, refetch } = useFetch(() => getCancelledGoods(), [])
  useRealtimeRefetch(['production-orders'], refetch)
  const [target, setTarget] = useState<Target | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [cancelling, setCancelling] = useState<{ id: string; slipCode: string } | null>(null)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [cancelError, setCancelError] = useState<string | null>(null)
  const rows = data ?? []

  const printSlip = async (id: string) => {
    // Mở cửa sổ ngay lúc bấm: mở sau khi tải xong thì trình duyệt chặn.
    const win = window.open('', '_blank')
    setActionError(null)
    try {
      printPackedSlip(await getPackedTransfer(id), win)
    } catch (e) {
      win?.close()
      setActionError(errMsg(e))
    }
  }

  const doCancel = async () => {
    if (!cancelling) return
    setBusy(true)
    setCancelError(null)
    try {
      await cancelPackedTransfer(cancelling.id, reason.trim())
      setNotice(`Đã huỷ phiếu ${cancelling.slipCode} - hàng tính lại ở kho giao.`)
      setCancelling(null)
      refetch()
    } catch (e) {
      setCancelError(errMsg(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <BossPageHeader title="Hàng của SKU đã huỷ" actions={<RefreshButton onRefresh={refetch} loading={isLoading} />} />
      <details style={{ marginTop: -8, marginBottom: 16, fontSize: 13, color: 'var(--text2)' }}>
        <summary style={{ cursor: 'pointer', fontWeight: 600 }}>Cách làm</summary>
        <p style={{ margin: '6px 0 0' }}>
          Hàng đã đóng gói chuyển sang dòng SKU khác cùng sản phẩm, màu dây và vải nệm. Dòng nhận ở kho thành phẩm khác thì phần mềm lập
          phiếu chuyển kho; thủ kho nơi nhận xác nhận xong mới tính cho dòng nhận. Khung đã đan nằm ở tồn khung đan kho thành phẩm
          (theo mảnh + màu dây), lệnh sau cần đúng loại tự lấy trước - không cần chuyển tay.
        </p>
      </details>
      {notice && <div style={{ margin: '10px 0', padding: '10px 14px', borderRadius: 8, background: 'var(--bg-e8f5e9)', color: 'var(--fg-2e7d32)', fontSize: 13 }}>{notice}</div>}
      {actionError && <div style={{ margin: '10px 0', fontSize: 13, color: 'var(--fg-c62828)' }}>{actionError}</div>}
      {error && !data ? (
        <LoadErrorState error={error} onRetry={refetch} />
      ) : isLoading && !data ? (
        <LoadingState />
      ) : rows.length === 0 ? (
        <EmptyState icon={<PackageOpen size={32} />} message="Không có SKU đã huỷ nào còn hàng đã đóng gói hoặc khung đã đan." />
      ) : (
        <div style={{ display: 'grid', gap: 12, marginTop: 12 }}>
          {rows.map(r => (
            <div key={r.requestId} className="card" style={{ padding: 16 }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', marginBottom: 8 }}>
                <strong>Lệnh {r.lenhCode}</strong>
                <span>· SKU {r.factoryCode}</span>
                {r.wireName && <span style={{ fontSize: 12, color: 'var(--text2)' }}>· {r.wireName}</span>}
                {r.cushionName && <span style={{ fontSize: 12, color: 'var(--text2)' }}>· {r.cushionName}</span>}
              </div>
              <div style={tableWrap}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                  <thead>
                    <tr>
                      <th style={th}>Hàng</th>
                      <th style={{ ...th, textAlign: 'right' }}>Còn</th>
                      <th style={th}></th>
                    </tr>
                  </thead>
                  <tbody>
                    {r.packedAvailable > 0 && (
                      <tr>
                        <td style={td}>Đã đóng gói</td>
                        <td style={{ ...td, textAlign: 'right' }}>{r.packedAvailable} bộ</td>
                        <td style={td}>
                          {viewOnly
                            ? <span style={{ fontSize: 12, color: 'var(--text2)' }}>Chỉ KHSX chuyển</span>
                            : <button style={btn} onClick={() => setTarget({ row: r, kind: 'PACKED', available: r.packedAvailable, label: 'hàng đã đóng gói' })}>Chuyển</button>}
                        </td>
                      </tr>
                    )}
                    {r.woven.map(w => (
                      <tr key={w.pieceId}>
                        <td style={td}>Khung đã đan · {w.pieceCode} {w.pieceName}</td>
                        <td style={{ ...td, textAlign: 'right' }}>{w.available}</td>
                        <td style={{ ...td, fontSize: 12, color: 'var(--text2)' }}>Tồn ở {r.warehouseName} - lệnh sau cùng mảnh + màu dây (xưởng nào cũng được) tự lấy; khác kho thì chuyển giữa 2 xưởng</td>
                      </tr>
                    ))}
                    {r.packedAvailable === 0 && r.woven.length === 0 && (
                      <tr><td style={td} colSpan={3}>Đã chuyển hết.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
              {r.transfers.filter(t => t.slipCode).map(t => (
                <div key={t.id} style={{ marginTop: 8, display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', fontSize: 12.5 }}>
                  <span>
                    Phiếu <b>{t.slipCode}</b>: {t.sentQty ?? t.qty} bộ → lệnh {t.targetLenhCode} · {slipStatusText(t)}
                  </span>
                  <button style={btn} onClick={() => void printSlip(t.id)}>In phiếu</button>
                  {t.receiveStatus === 'PENDING' && !viewOnly && (
                    <button style={{ ...btn, color: 'var(--fg-c62828)' }} onClick={() => { setCancelling({ id: t.id, slipCode: t.slipCode ?? '' }); setReason(''); setCancelError(null) }}>Huỷ phiếu</button>
                  )}
                </div>
              ))}
              {r.transfers.some(t => !t.slipCode) && (
                <div style={{ marginTop: 8, fontSize: 12, color: 'var(--text2)' }}>
                  Đã chuyển / đã lấy tồn: {r.transfers.filter(t => !t.slipCode).map(t => `${t.qty} ${t.kind === 'PACKED' ? 'bộ' : `khung ${t.pieceName ?? ''}`} → lệnh ${t.targetLenhCode} (${fmtDateTimeVN(t.createdAt)})`).join('; ')}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
      <ReasonModal
        open={!!cancelling}
        title={`Huỷ phiếu chuyển - ${cancelling?.slipCode ?? ''}`}
        description="Chỉ huỷ khi hàng chưa rời kho giao hoặc đã chở về lại. Hàng tính lại ở kho giao, dòng nhận không được cộng."
        reason={reason}
        onReasonChange={setReason}
        placeholder="VD: đổi sang giao cho đơn khác"
        onCancel={() => setCancelling(null)}
        onConfirm={() => void doCancel()}
        confirmLabel="Huỷ phiếu"
        busy={busy}
        confirmDisabled={!reason.trim()}
        confirmColor="var(--fg-c62828)"
        error={cancelError}
      />
      {target && (
        <TransferModal
          t={target}
          onClose={() => setTarget(null)}
          onDone={(msg) => { setTarget(null); setNotice(msg); refetch() }}
        />
      )}
    </div>
  )
}

function slipStatusText(t: CancelledGoodsRow['transfers'][number]): string {
  const why = t.closeReason ? ` (${t.closeReason})` : ''
  if (t.receiveStatus === 'PENDING') return 'chờ kho nhận xác nhận'
  if (t.receiveStatus === 'CANCELLED') return `đã huỷ, hàng về lại kho giao${why}`
  return t.sentQty != null && t.qty < t.sentQty ? `kho nhận ${t.qty} bộ, ${t.sentQty - t.qty} bộ về lại kho giao${why}` : 'đã nhận đủ'
}

function TransferModal({ t, onClose, onDone }: { t: Target; onClose: () => void; onDone: (msg: string) => void }) {
  const eligible = t.row.targets.filter(x => x.sameWire && x.sameCushion)
  const [targetId, setTargetId] = useState(eligible[0]?.itemId ?? '')
  const [qty, setQty] = useState(String(t.available))
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const n = Math.round(Number(qty))
  // Câu 4 (Quản lý 21/12/2026): dòng tạm dừng / chưa Bắt đầu vẫn nhận được; khác kho thành phẩm thì phần mềm lập phiếu chuyển kho (22/12).
  const dest = eligible.find(x => x.itemId === targetId)
  const otherWarehouse = dest?.sameWarehouse === false
  const ok = !!targetId && n > 0 && n <= t.available

  const save = async () => {
    setBusy(true)
    setError(null)
    try {
      const after = await transferCancelledGoods(t.row.requestId, { kind: t.kind, targetItemId: targetId, qty: n, note: note.trim() || undefined })
      // Phiếu mới nhất của SKU này = phiếu vừa lập (BE xếp theo thứ tự tạo).
      const slip = otherWarehouse ? after.transfers.filter(x => x.slipCode).at(-1)?.slipCode : null
      if (slip) onDone(`Đã lập phiếu ${slip}: ${n} bộ sang ${dest?.warehouseName ?? 'kho nhận'} cho lệnh ${dest?.lenhCode ?? ''}. Tính cho dòng nhận khi kho đó xác nhận.`)
      else onDone(`Đã chuyển ${n} ${t.kind === 'PACKED' ? 'bộ' : 'khung'} ${t.label} sang lệnh ${dest?.lenhCode ?? ''}.`)
    } catch (e) {
      setError(errMsg(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal open onClose={busy ? undefined : onClose} maxWidth={640}>
      <h3 style={{ margin: '0 0 6px', fontSize: 16, fontWeight: 700 }}>Chuyển {t.label} - lệnh {t.row.lenhCode} · {t.row.factoryCode}</h3>
      <p style={{ margin: '0 0 10px', fontSize: 12.5, color: 'var(--text2)' }}>
        Còn chuyển được {t.available}. Chỉ hiện dòng SKU chưa Kết thúc cùng sản phẩm, cùng màu dây và vải nệm; dòng tạm dừng hoặc chưa Bắt đầu vẫn nhận được.
      </p>
      {eligible.length === 0 ? (
        <div style={{ fontSize: 13, color: 'var(--text3)' }}>Không có dòng SKU nào đủ điều kiện nhận.</div>
      ) : (
        <div style={tableWrap}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr>
                <th style={th}></th>
                <th style={th}>Lệnh</th>
                <th style={th}>Đơn / khách</th>
                <th style={th}>Kho</th>
                <th style={{ ...th, textAlign: 'right' }}>SL</th>
                <th style={{ ...th, textAlign: 'right' }}>Đã đóng gói</th>
              </tr>
            </thead>
            <tbody>
              {eligible.map(x => (
                <tr key={x.itemId} onClick={() => setTargetId(x.itemId)} style={{ cursor: 'pointer' }}>
                  <td style={td}><input type="radio" checked={targetId === x.itemId} onChange={() => setTargetId(x.itemId)} /></td>
                  <td style={td}>{x.lenhCode}{x.floorStage === 'PAUSED' ? ' (tạm dừng)' : x.floorStage === 'PENDING' ? ' (chưa Bắt đầu)' : ''}</td>
                  <td style={td}>{x.orderCode ?? '—'}{x.customerName ? ` · ${x.customerName}` : ''}</td>
                  <td style={td}>{x.warehouseName ?? '—'}{x.sameWarehouse === false && <span style={{ color: 'var(--fg-e65100)' }}> (khác kho)</span>}</td>
                  <td style={{ ...td, textAlign: 'right' }}>{x.quantity}</td>
                  <td style={{ ...td, textAlign: 'right' }}>{x.packedQty}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 12, flexWrap: 'wrap' }}>
        <label style={{ fontSize: 12.5 }}>Số lượng</label>
        <input type="number" min={1} max={t.available} value={qty} onChange={e => setQty(e.target.value)} style={{ width: 100, padding: 6 }} />
        <input value={note} onChange={e => setNote(e.target.value)} maxLength={1000} placeholder="Ghi chú (không bắt buộc)" style={{ flex: 1, minWidth: 180, padding: 6 }} />
      </div>
      {otherWarehouse && (
        <div style={{ marginTop: 10, padding: '10px 12px', borderRadius: 8, background: 'var(--bg-fff3e0)', fontSize: 13 }}>
          Hàng đang ở {t.row.warehouseName}, dòng nhận ở {dest?.warehouseName}. Phần mềm sẽ lập phiếu chuyển kho và báo 2 thủ kho; dòng nhận
          được cộng khi kho đó xác nhận đã nhận.
        </div>
      )}
      {error && <div style={{ marginTop: 10, color: 'var(--fg-c62828)', fontSize: 12.5 }}>{error}</div>}
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 16 }}>
        <button onClick={onClose} disabled={busy} style={btn}>Hủy</button>
        <button className="primary" onClick={() => void save()} disabled={busy || !ok} style={!ok || busy ? { opacity: 0.5, cursor: 'not-allowed' } : undefined}>
          {busy ? 'Đang lưu...' : otherWarehouse ? 'Lập phiếu chuyển' : 'Chuyển'}
        </button>
      </div>
    </Modal>
  )
}
