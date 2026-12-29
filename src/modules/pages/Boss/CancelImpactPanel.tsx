'use client'
// Câu 8 (nghiệp vụ 24/11/2026): hộp duyệt huỷ lệnh của Sếp hiện đã xuất bao nhiêu sắt, dòng mua đã ký (kèm tiền) và hàng đã làm ở
// từng công đoạn. Sắt + dòng mua đi theo CẢ lệnh (lệnh gộp gồm cả phần của SKU khác); hàng công đoạn là của riêng SKU xin huỷ.
import { useFetch } from '../../../hooks/useFetch'
import { getOrderCancelImpact, type CancelImpactDto } from '../../../services/order-cancellations-api'
import LoadErrorState from '../../../components/LoadErrorState'
import LoadingState from '../../../components/LoadingState'
import { th, td } from '../../../styles/table'
import { Chip, num, wrapText } from './bossUi'
import { fmtDateTimeVN } from './duyetDoiMoc'

const fmtNum = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 2 })
const fmtMoney = (n: number) => `${Math.round(n).toLocaleString('vi-VN')}đ`

const sectionTitle: React.CSSProperties = { fontSize: 14, fontWeight: 650, margin: '18px 0 8px', color: 'var(--text)', ...wrapText }
const tableBox: React.CSSProperties = { border: '1px solid var(--border)', borderRadius: 10, overflowX: 'auto' }
const headRow: React.CSSProperties = { background: 'var(--surface2)', textAlign: 'left' }
const bodyRow: React.CSSProperties = { borderTop: '1px solid var(--border)', verticalAlign: 'top' }
const muted: React.CSSProperties = { fontSize: 12, color: 'var(--text2)' }

export default function CancelImpactPanel({ requestId }: { requestId: string }) {
  const { data, isLoading, error, refetch } = useFetch(() => getOrderCancelImpact(requestId), [requestId])
  if (error && !data) return <LoadErrorState error={error} onRetry={refetch} />
  if (isLoading || !data) return <LoadingState />
  return <ImpactBody d={data} />
}

function ImpactBody({ d }: { d: CancelImpactDto }) {
  const scope = d.isMergedInvoice ? ' (cả lệnh gộp, gồm phần của SKU khác)' : ' (cả lệnh)'
  return (
    <div style={{ fontSize: 13 }}>
      <div style={{ ...muted, ...num }}>
        {d.fromSnapshot ? 'Số chụp lúc Sếp duyệt' : 'Số tính lúc mở'} · {fmtDateTimeVN(d.takenAt)}
      </div>

      <div style={sectionTitle}>Sắt đã xuất{scope}</div>
      {d.steelIssued.length === 0 ? (
        <div style={muted}>Chưa xuất sắt - huỷ thì phương án cắt phải làm lại cho phần còn lại (lệnh gộp).</div>
      ) : (
        <div style={tableBox}>
          <table style={{ width: '100%', minWidth: 520, borderCollapse: 'collapse' }}>
            <thead>
              <tr style={headRow}>
                <th style={th}>Sắt</th>
                <th style={{ ...th, textAlign: 'right' }}>Cây (mm)</th>
                <th style={{ ...th, textAlign: 'right' }}>Số cây xuất</th>
                <th style={{ ...th, textAlign: 'right' }}>Tổ cắt đã nhận</th>
              </tr>
            </thead>
            <tbody>
              {d.steelIssued.map((s, i) => (
                <tr key={i} style={bodyRow}>
                  <td style={td}>{s.materialCode}{s.materialName ? <span style={muted}> — {s.materialName}</span> : null}</td>
                  <td style={{ ...td, textAlign: 'right', ...num }}>{fmtNum(s.barLengthMm)}</td>
                  <td style={{ ...td, textAlign: 'right', ...num }}>{fmtNum(s.bars)}</td>
                  <td style={{ ...td, textAlign: 'right', ...num }}>{fmtNum(s.receivedBars)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div style={sectionTitle}>Dòng mua đã ký NCC (đang mua + đã mua xong){scope}</div>
      {d.signedPurchases.length === 0 ? (
        <div style={muted}>Không có dòng mua đã ký - dòng chưa ký tự giảm theo nhu cầu mới.</div>
      ) : (
        <>
          <div style={tableBox}>
            <table style={{ width: '100%', minWidth: 520, borderCollapse: 'collapse' }}>
              <thead>
                <tr style={headRow}>
                  <th style={th}>Vật tư</th>
                  <th style={th}>NCC / đơn</th>
                  <th style={th}>Trạng thái</th>
                  <th style={{ ...th, textAlign: 'right' }}>Đã ký</th>
                  <th style={{ ...th, textAlign: 'right' }}>Đã nhận</th>
                  <th style={{ ...th, textAlign: 'right' }}>Thành tiền</th>
                </tr>
              </thead>
              <tbody>
                {d.signedPurchases.map(p => (
                  <tr key={p.itemId} style={bodyRow}>
                    <td style={td}>{p.materialCode}<div style={muted}>{p.materialName}</div></td>
                    <td style={td}>{p.supplierName ?? '—'}{p.supplierOrderCode && <div style={muted}>Số {p.supplierOrderCode}</div>}</td>
                    <td style={td}><Chip tone={p.purchased ? 'ok' : 'warn'}>{p.purchased ? 'Đã mua, đã nhập kho' : 'Đang mua'}</Chip></td>
                    <td style={{ ...td, textAlign: 'right', ...num }}>{fmtNum(p.signedQty)} {p.unit}</td>
                    <td style={{ ...td, textAlign: 'right', ...num }}>{fmtNum(p.receivedQty)}</td>
                    <td style={{ ...td, textAlign: 'right', ...num }}>{p.amount == null ? <span style={muted}>chưa có giá</span> : fmtMoney(p.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div style={{ marginTop: 10, fontWeight: 650, fontSize: 14, ...num }}>
            Tổng đã ký: {fmtMoney(d.signedAmountTotal)}
            {(d.purchasedAmountTotal ?? 0) > 0 && <span style={{ ...muted, fontWeight: 400 }}> - trong đó đã mua xong {fmtMoney(d.purchasedAmountTotal ?? 0)}</span>}
            {d.missingPriceCount > 0 && <span style={{ ...muted, fontWeight: 400 }}> (chưa tính {d.missingPriceCount} dòng chưa có giá)</span>}
          </div>
          <div style={{ ...muted, marginTop: 4 }}>Duyệt huỷ thì người mua liên hệ NCC: bớt được thì Đóng phần thiếu, không bớt được thì hàng về vào tồn chung.</div>
        </>
      )}

      <div style={sectionTitle}>Hàng SKU này đã làm ra</div>
      {d.stages.length === 0 ? (
        <div style={muted}>Chưa làm gì ở xưởng.</div>
      ) : (
        <div className="boss-row-list" style={{ border: '1px solid var(--border)', borderRadius: 10, overflow: 'hidden' }}>
          {d.stages.map(st => (
            <div key={st.stage} className="boss-row" style={{ padding: '10px 14px', borderBottom: '1px solid var(--border)' }}>
              <div style={{ fontWeight: 650, marginBottom: 2 }}>{st.label}</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '2px 14px', ...num }}>
                {st.rows.map(r => {
                  // 01/12/2026 (L-04): dòng lỗi / KCS ghi thiếu xuống dòng riêng, tô đỏ nhạt; dòng chờ KCS màu xám.
                  // BE cũ không có kind thì hiện như cũ.
                  const style: React.CSSProperties | undefined =
                    r.kind === 'FAILED'
                      ? { flexBasis: '100%', color: 'var(--danger, #b42318)', background: 'rgba(220, 38, 38, 0.08)', borderRadius: 4, padding: '1px 6px' }
                      : r.kind === 'PENDING'
                        ? { color: 'var(--text3)' }
                        : undefined
                  return (
                    <span key={`${r.name}|${r.kind ?? ''}`} style={style}>{r.name}: <strong>{fmtNum(r.qty)}</strong></span>
                  )
                })}
              </div>
            </div>
          ))}
          {d.stages.some(st => st.rows.some(r => r.kind === 'FAILED')) && (
            <div style={{ ...muted, padding: '8px 14px' }}>KCS đạt = số KCS đã chấm đạt; đoạn / mảnh lỗi ghi riêng, chưa tính vào số đạt.</div>
          )}
        </div>
      )}
    </div>
  )
}
