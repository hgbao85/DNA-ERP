'use client'

/**
 * Khung hàn (Hàn) — mục sidebar dưới "Danh sách định mức mảnh", READ-ONLY.
 *
 * Kho chứa các mảnh/khung Tổ Hàn đã hàn xong & đã được KCS duyệt đạt (chờ chuyển
 * sang Sơn). Tương tự "Kho phôi" bên Tổ Phôi.
 *
 * Đã nối BE thật (M3, đợt 2): không cần endpoint tổng hợp riêng — gộp production-batches trạng
 * thái QC_DONE theo mảnh, tái dùng đúng GET /production-batches?stage= (Phase 1, KcsStagePage),
 * chỉ đổi trục nhóm (mảnh thay vì PO). reportedQty của batch QC_DONE đã là passed-qty (BE ghi đè
 * sau khi KCS duyệt), không phải qty gốc đã báo.
 *
 * 2026-09-10: đổi từ bảng PHẲNG liệt kê thẳng từng mảnh sang 2 TẦNG SKU → mảnh (theo yêu cầu người
 * dùng: "nên thể hiện ở trang tổng là sku của sản phẩm chứa mảnh đó trước, nhấn vào rồi mới thể
 * hiện các mảnh còn tồn") - 1 SKU thường gồm nhiều mảnh khác nhau, bảng phẳng cũ rã hết ra thành
 * N dòng rời rạc không biết dòng nào thuộc sản phẩm nào. `ProductionBatch` chỉ có `productionOrderId`/
 * `pieceId`, không có thẳng tên sản phẩm - tra qua `getProductionBatchPlanBatch()` (CÙNG endpoint
 * `fetchHanSonRows()` ở core.tsx đang dùng cho "Lệnh sản xuất" của CHÍNH vai Hàn). KHÔNG dùng
 * `getSkuOptions()`/`/products` như bản đầu tay - đã thử và bị BE chặn 403 "Missing required
 * permission(s): PRODUCT:VIEW" (HAN_STAFF/SON_STAFF chỉ có PRODUCTION_BATCH:VIEW, không có quyền
 * đọc danh mục sản phẩm chung - cùng giới hạn của mọi trang tổ Hàn / Sơn).
 */

import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useFetch } from '../../../hooks/useFetch'
import * as api from '../../../services/api'
import type { BeProductionBatch } from '../../../services/production-batches-api'
import { backBtn } from '../../../styles/buttons'
import LoadingState from '../../../components/LoadingState'
import LoadErrorState from '../../../components/LoadErrorState'
import { BossPageHeader } from '../Boss/bossUi'
import { useRealtimeRefetch } from '../../../realtime/hooks'
import StageOutputBlock from '../Floor/StageOutputBlock'
import { useLenhCodeLookup } from '../../../components/LenhCode'
import { chiLoQcDone, groupQcDoneBatches, khoFrameSubtitle, lenhPoText } from './khoKhungModel'

const th: React.CSSProperties = { padding: '10px 14px', fontSize: 12, fontWeight: 600, color: 'var(--text2)', textAlign: 'left', whiteSpace: 'nowrap' }
const thR: React.CSSProperties = { ...th, textAlign: 'right' }
const td: React.CSSProperties = { padding: '11px 14px', fontSize: 13 }
const tdR: React.CSSProperties = { ...td, textAlign: 'right' }
// overflowX (không cắt): bảng 2-3 cột vừa điện thoại, khung chỉ cuộn nếu nội dung thật sự dài.
const card: React.CSSProperties = { background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, overflowX: 'auto' }

export default function KhungHanPage({ embedded = false }: {
  /** Nhúng trong "Xem các tổ" (đã có tiêu đề trang): không vẽ tiêu đề trang. */
  embedded?: boolean
} = {}) {
  const { data: batches, isLoading: batchesLoading, error: batchesError, refetch: refetchBatches } = useFetch<BeProductionBatch[]>(() => api.getProductionBatchesByStage('HAN'), [])
  useRealtimeRefetch(['production-batches'], refetchBatches)
  const qcDone = useMemo(() => chiLoQcDone(batches), [batches])
  const orderIds = useMemo(() => Array.from(new Set(qcDone.map(b => b.productionOrderId))).sort(), [qcDone])
  const { data: plans, isLoading: plansLoading, error: plansError, refetch: refetchPlans } = useFetch(
    () => api.getProductionBatchPlanBatch(orderIds, 'HAN'),
    [orderIds.join(',')],
  )
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null)

  const groups = useMemo(() => groupQcDoneBatches(qcDone, plans), [qcDone, plans])
  // 01/12/2026: mã PI -> số lệnh (hook đặt trước các return sớm).
  const lenhOf = useLenhCodeLookup(groups.map(g => g.piCode))

  const tongTatCa = useMemo(() => groups.reduce((s, g) => s + g.tong, 0), [groups])
  const selected = groups.find(g => g.productionOrderId === selectedOrderId) ?? null

  if (batchesLoading || plansLoading) return <LoadingState />
  if (batchesError || plansError) return <LoadErrorState error={batchesError ?? plansError ?? 'Không rõ nguyên nhân'} onRetry={() => { refetchBatches(); refetchPlans() }} />

  // ── Chi tiết 1 SKU: các mảnh còn tồn ─────────────────────────────────────────
  if (selected) {
    return (
      <div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
          <button onClick={() => setSelectedOrderId(null)} style={backBtn}>
            <ChevronLeft size={15} /> Quay lại
          </button>
          <div style={{ minWidth: 0 }}>
            <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>{selected.productName}</h2>
            <div style={{ fontSize: 12, color: 'var(--text3)', marginTop: 2 }}>{lenhPoText(selected, lenhOf)}</div>
          </div>
        </div>

        <div style={card}>
          <table style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed' }}>
            <colgroup><col /><col style={{ width: 110 }} /><col style={{ width: 80 }} /></colgroup>
            <thead>
              <tr style={{ background: 'var(--surface2)' }}>
                <th style={th}>Tên mảnh</th>
                <th style={thR}>Số lượng</th>
                <th style={th}>ĐVT</th>
              </tr>
            </thead>
            <tbody>
              {selected.manhs.map(m => (
                <tr key={m.pieceId} style={{ borderTop: '1px solid var(--border)' }}>
                  <td style={{ ...td, fontWeight: 600 }}>{m.tenVatLieu}</td>
                  <td style={{ ...tdR, fontWeight: 700, color: 'var(--text)', fontVariantNumeric: 'tabular-nums' }}>{m.soLuong.toLocaleString('vi-VN')}</td>
                  <td style={{ ...td, color: 'var(--text3)' }}>cái</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr style={{ borderTop: '2px solid var(--border)', background: 'var(--surface2)' }}>
                <td style={{ ...td, fontWeight: 700 }}>Tổng</td>
                <td style={{ ...tdR, fontWeight: 700, color: 'var(--text)', fontVariantNumeric: 'tabular-nums' }}>{selected.tong.toLocaleString('vi-VN')}</td>
                <td style={{ ...td, color: 'var(--text3)' }}>cái</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    )
  }

  // ── Trang tổng: danh sách SKU ─────────────────────────────────────────────────
  return (
    <div>
      {!embedded && <BossPageHeader title="Khung hàn" />}
      {/* 23/11/2026: sản lượng theo lệnh của tổ (thay cho hàng đợi xưởng), kho cũ giữ bên dưới. */}
      <StageOutputBlock stage="HAN" />
      <h3 style={{ margin: '0 0 4px', fontSize: 15, fontWeight: 700 }}>Kho khung hàn</h3>
      <details style={{ marginBottom: 'var(--space-5)', fontSize: 13, color: 'var(--text2)' }}>
        <summary style={{ cursor: 'pointer', fontWeight: 600, fontSize: 12, color: 'var(--text2)' }}>Cách làm</summary>
        <div style={{ maxWidth: 720, fontSize: 13, lineHeight: 1.5 }}>
          Kho chứa các mảnh/khung Tổ Hàn đã hàn & KCS duyệt đạt — chờ chuyển sang Sơn. Bấm vào 1 sản phẩm để xem các mảnh còn tồn. Cùng một sản phẩm có thể hiện nhiều dòng, mỗi dòng là một lệnh (hoặc một đơn PO) khác nhau.
        </div>
      </details>

      <div style={card}>
        <table style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed' }}>
          <colgroup><col /><col style={{ width: 110 }} /><col style={{ width: 32 }} /></colgroup>
          <thead>
            <tr style={{ background: 'var(--surface2)' }}>
              <th style={th}>SKU / Sản phẩm</th>
              <th style={thR}>Số lượng</th>
              <th style={th} />
            </tr>
          </thead>
          <tbody>
            {groups.map(g => (
              <tr key={g.productionOrderId} onClick={() => setSelectedOrderId(g.productionOrderId)}
                style={{ borderTop: '1px solid var(--border)', cursor: 'pointer' }}
                onMouseEnter={e => { e.currentTarget.style.background = 'var(--surface2)' }}
                onMouseLeave={e => { e.currentTarget.style.background = 'transparent' }}>
                <td style={td}>
                  <span style={{ fontWeight: 700 }}>{g.productName}</span>
                  <div style={{ fontSize: 11, color: 'var(--text3)', marginTop: 2 }}>{khoFrameSubtitle(g, lenhOf)}</div>
                </td>
                <td style={{ ...tdR, fontWeight: 700, color: 'var(--text)', fontVariantNumeric: 'tabular-nums' }}>{g.tong.toLocaleString('vi-VN')}</td>
                <td style={{ ...td, textAlign: 'center', color: 'var(--text3)' }}><ChevronRight size={16} /></td>
              </tr>
            ))}
            {groups.length === 0 && (
              <tr><td colSpan={3} style={{ padding: 32, textAlign: 'center', color: 'var(--text3)' }}><div className="table-empty-msg">Chưa có khung hàn nào được KCS duyệt</div></td></tr>
            )}
          </tbody>
          <tfoot>
            <tr style={{ borderTop: '2px solid var(--border)', background: 'var(--surface2)' }}>
              <td style={{ ...td, fontWeight: 700 }}>Tổng</td>
              <td style={{ ...tdR, fontWeight: 700, color: 'var(--text)', fontVariantNumeric: 'tabular-nums' }}>{tongTatCa.toLocaleString('vi-VN')}</td>
              <td style={td} />
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  )
}
