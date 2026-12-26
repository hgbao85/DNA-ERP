'use client'
import { useState } from 'react'
import { ChevronLeft, History } from 'lucide-react'
import { format } from 'date-fns'
import { useInspection, wasActuallyPurchased, type PurchaseProposal } from '../../../context/InspectionContext'
import { useAuth } from '../../../context/AuthContext'
import { useFetch } from '../../../hooks/useFetch'
import { getMaterials } from '../../../services/api'
import { useWarehouseName } from '../../../hooks/useWarehouseName'
import { useIsMobile } from '../../../hooks/useMediaQuery'
import { visibleProposalsFor, buildBuyerByMaterialId, splitItemsByOwner } from '../../../utils/purchasingRouting'
import { ApprovalFileCell } from './TheoDoiMuaHangPage'
import { ItemCard, ProposalCards } from './mobileCards'
import EmptyState from '../../../components/EmptyState'
import LoadingState from '../../../components/LoadingState'
import LoadErrorState from '../../../components/LoadErrorState'
import { BossPageHeader, Chip, num } from '../Boss/bossUi'

const th: React.CSSProperties = { padding: '9px 12px', fontWeight: 600, fontSize: 12, color: 'var(--text2)' }
const td: React.CSSProperties = { padding: '9px 12px' }

// 3 cột NCC / Đơn giá / Thành tiền đã gỡ 2026-08-27 cùng luồng báo giá - giá và NCC nay nằm trong
// file Excel Sếp ký (item.approvalFileUrl), phần mềm không lưu tách ra.
interface Row {
  key: string
  proposalId: string
  itemId?: string
  poNumber: string | null
  itemName: string
  buyQty: number
  // Số thật nhận về khi ít hơn số đã đặt (đóng phần thiếu), null = nhận đủ (25/12/2026).
  shortReceivedQty: number | null
  unit: string
  spec?: string | null
  stockLengthMm?: number | null
  khoLabel: string
  warehouseCode: string
  approvalFileUrl?: string
  inOrder: boolean
}

// Chỉ liệt kê đúng các dòng ĐÃ purchased VÀ thật sự có mua (2026-08-25, sửa 2026-09-23) - không
// phải toàn bộ p.items, cùng lý do với TheoDoiMuaHangPage.buildRows(). Loại dòng đóng hồ sơ
// vì tồn kho đã đủ, chưa từng có giao dịch mua nào khỏi lịch sử - xem
// wasActuallyPurchased().
function buildRows(p: PurchaseProposal): Row[] {
  return p.items.filter(wasActuallyPurchased).map(item => {
    // Key theo itemId (2026-08-26, L6) - KHÔNG phải materialId lẫn item.name, xem
    // purchasing-api.ts đầu file (1 vật tư đã PURCHASED phát sinh thiếu thêm tách DÒNG MỚI cùng
    // materialId).
    const key = item.itemId ?? String(item.materialId)
    return {
      key: `${p.id}-${key}`,
      proposalId: p.id,
      itemId: item.itemId,
      poNumber: p.salesOrderCode,
      itemName: item.name,
      // Số MUA (cần mua + mua dư đã chốt, 2026-11-04).
      buyQty: item.purchaseQty,
      shortReceivedQty: (item.receivedQty ?? 0) < item.purchaseQty - 0.001 ? (item.receivedQty ?? 0) : null,
      unit: item.unit,
      spec: item.spec,
      stockLengthMm: item.stockLengthMm,
      khoLabel: item.khoLabel,
      warehouseCode: item.warehouseCode,
      approvalFileUrl: item.approvalFileUrl,
      inOrder: !!item.supplierOrderId,
    }
  })
}

// Dòng nhận chưa đủ số đã đặt rồi đóng: ghi thêm số thật nhận về, không để hiểu là đã về đủ.
function shortNote(r: Row) {
  return r.shortReceivedQty == null ? null : (
    <div style={{ fontSize: 11, fontWeight: 400, color: 'var(--text2)', whiteSpace: 'nowrap' }}>đã nhận {r.shortReceivedQty}</div>
  )
}

// Các lệnh mua đã nhận đủ hàng (status 'purchased') — lưu lại làm lịch sử, không còn hiển thị
// ở "Theo dõi mua hàng" (đang chờ về) hay "Lệnh mua vật tư" (đang xử lý) nữa.
export default function LichSuMuaHangPage() {
  const { user } = useAuth()
  const { proposals: allProposals, proposalsReady, proposalsError, reloadProposals } = useInspection()
  const { data: materials, isLoading: materialsLoading, error: materialsError, refetch: refetchMaterials } = useFetch(getMaterials)
  const warehouseName = useWarehouseName()
  const isMobile = useIsMobile()
  const buyerByMaterialId = buildBuyerByMaterialId(materials ?? [])
  // materials chưa tải xong -> buyerByMaterialId RỖNG -> mọi đề xuất trông như "chưa gán ai" ->
  // hiện NHẦM cho mọi nhân viên mua hàng rồi biến mất khi tải xong (D.p7-buyer-filter-loading-
  // flash, 2026-08-22). Chặn ở đây - rỗng lúc đang tải thay vì lộ nhầm đề xuất của người khác.
  // Lọc theo ITEM (2026-08-25) - xem comment tương ứng ở TheoDoiMuaHangPage.
  // 26/12/2026: cùng cách xử lý đang tải / lỗi tải với TheoDoiMuaHangPage.
  const materialsFailed = !materials && materialsError
  const loadError = materialsFailed || (allProposals.length === 0 ? proposalsError : null)
  const retry = () => { if (materialsFailed) refetchMaterials(); if (proposalsError) reloadProposals() }
  const proposals = materialsLoading || materialsFailed
    ? []
    : visibleProposalsFor(user, allProposals, buyerByMaterialId)
        // K6 16/11: chỉ giữ dòng của chính người mua này (xem TheoDoiMuaHangPage).
        .map(p => ({ ...p, items: splitItemsByOwner(user, p.items, buyerByMaterialId).mine }))
        .filter(p => p.items.some(wasActuallyPurchased))

  const [selectedId, setSelectedId] = useState<string | null>(null)
  const selected = proposals.find(p => p.id === selectedId) ?? null

  // ── Detail view: danh sách vật tư đã mua của 1 PO ─────────────────────────────
  if (selected) {
    const rows = buildRows(selected)
    return (
      <div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 'var(--space-4)', flexWrap: 'wrap' }}>
          <button
            onClick={() => setSelectedId(null)}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '5px 12px', fontSize: 13, fontWeight: 600, border: '1px solid var(--border)', borderRadius: 8, background: 'var(--surface)', cursor: 'pointer', color: 'var(--text2)' }}
          >
            <ChevronLeft size={14} /> Danh sách
          </button>
          <span style={{ fontSize: 13, color: 'var(--text3)' }}>/</span>
          <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text)', ...num }}>{selected.salesOrderCode ?? '—'}</span>
          <span style={{ fontSize: 13, color: 'var(--text2)' }}>{selected.skuCode}{selected.skuName ? ` — ${selected.skuName}` : ''}</span>
          <span style={{ fontSize: 13, fontWeight: 600, ...num }}>Lệnh {selected.lenhCode}</span>
        </div>

        <div style={{ border: '1px solid var(--border)', borderRadius: 10, overflow: 'hidden', background: isMobile ? 'transparent' : 'var(--surface)' }}>
          {isMobile ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: 10 }}>
              {rows.map(r => (
                <ItemCard
                  key={r.key}
                  name={r.itemName}
                  spec={r.spec}
                  stockLengthMm={r.stockLengthMm}
                  fields={[
                    { label: 'Đã mua', value: <><b style={{ color: 'var(--fg-166534)' }}>{r.buyQty}</b> <span style={{ color: 'var(--text2)', fontSize: 11 }}>{r.unit}</span>{shortNote(r)}</> },
                    { label: 'Hàng về kho', value: warehouseName(r.warehouseCode, r.khoLabel) },
                  ]}
                  footer={<ApprovalFileCell proposalId={r.proposalId} itemId={r.itemId} approvalFileUrl={r.approvalFileUrl} inOrder={r.inOrder} />}
                />
              ))}
            </div>
          ) : (
          <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ background: 'var(--surface2)', textAlign: 'left' }}>
                <th style={th}>PO</th>
                <th style={th}>Tên vật tư</th>
                <th style={th}>Quy cách</th>
                <th style={{ ...th, textAlign: 'right' }}>Chiều dài</th>
                <th style={{ ...th, textAlign: 'right' }}>Đã mua</th>
                <th style={th}>ĐVT</th>
                <th style={th}>Hàng về kho</th>
                <th style={th}>Phiếu duyệt</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(r => (
                <tr key={r.key} style={{ borderTop: '1px solid var(--border)' }}>
                  <td style={{ ...td, fontWeight: 600, fontSize: 13, color: 'var(--text2)', ...num }}>{r.poNumber ?? '—'}</td>
                  <td style={{ ...td, fontWeight: 600 }}>{r.itemName}</td>
                  <td style={{ ...td, fontSize: 12, color: 'var(--text2)' }}>{r.spec || '—'}</td>
                  <td style={{ ...td, textAlign: 'right', fontSize: 12, fontWeight: r.stockLengthMm != null ? 700 : 400, color: r.stockLengthMm != null ? 'var(--fg-e65100)' : 'var(--text3)' }}>
                    {r.stockLengthMm != null ? `${r.stockLengthMm}mm` : '—'}
                  </td>
                  <td style={{ ...td, textAlign: 'right', fontWeight: 700, color: 'var(--fg-166534)' }}>{r.buyQty}{shortNote(r)}</td>
                  <td style={{ ...td, color: 'var(--text2)' }}>{r.unit}</td>
                  <td style={{ ...td, fontWeight: 600 }}>{warehouseName(r.warehouseCode, r.khoLabel)}</td>
                  {/* Giá + NCC nằm TRONG file này (2026-08-27) - phần mềm không lưu tách ra. */}
                  <td style={td}>
                    <ApprovalFileCell proposalId={r.proposalId} itemId={r.itemId} approvalFileUrl={r.approvalFileUrl} inOrder={r.inOrder} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
          )}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 14px', borderTop: '1px solid var(--fg-86efac)', background: 'var(--bg-dcfce7)', fontSize: 13, color: 'var(--fg-166534)' }}>
            {/* V22 07/12: đề xuất còn dòng chưa nhận đủ thì chưa có giờ hoàn tất. */}
            {selected.purchasedAt ? `Đã nhận đủ hàng lúc ${format(new Date(selected.purchasedAt), 'HH:mm dd/MM/yyyy')}` : 'Chưa nhận đủ hàng'}
          </div>
        </div>
      </div>
    )
  }

  // ── List view: theo từng PO đã mua xong ───────────────────────────────────────
  return (
    <div>
      <BossPageHeader
        title="Lịch sử đã mua"
        subtitle="Các lệnh mua đã nhận đủ hàng — lưu lại làm lịch sử tra cứu."
      />

      {loadError ? (
        <LoadErrorState error={loadError} onRetry={retry} />
      ) : materialsLoading || !proposalsReady ? (
        <LoadingState />
      ) : proposals.length === 0 ? (
        <EmptyState icon={<History size={28} />} message="Chưa có lệnh mua nào hoàn tất" />
      ) : (
        <div style={{ marginBottom: 'var(--space-6)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 'var(--space-3)' }}>
            <span style={{ fontSize: 14, fontWeight: 600, color: 'var(--text)' }}>Đã mua</span>
            <Chip tone="neutral">{proposals.length}</Chip>
          </div>

          {isMobile ? (
            <ProposalCards
              proposals={proposals}
              onSelect={setSelectedId}
              meta={p => <span style={{ color: 'var(--text2)' }}>Hoàn tất lúc {p.purchasedAt ? format(new Date(p.purchasedAt), 'HH:mm dd/MM/yyyy') : 'Chưa nhận đủ'}</span>}
            />
          ) : (
          <div style={{ border: '1px solid var(--border)', borderRadius: 10, overflowX: 'auto', background: 'var(--surface)' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr style={{ background: 'var(--surface2)', textAlign: 'left' }}>
                  <th style={th}>PO</th>
                  <th style={th}>Lệnh</th>
                  <th style={th}>Mã nhà máy</th>
                  <th style={th}>Hoàn tất lúc</th>
                </tr>
              </thead>
              <tbody>
                {proposals.map(p => {
                  return (
                    <tr
                      key={p.id}
                      onClick={() => setSelectedId(p.id)}
                      style={{ borderTop: '1px solid var(--border)', cursor: 'pointer' }}
                      onMouseEnter={e => (e.currentTarget.style.background = 'var(--surface2)')}
                      onMouseLeave={e => (e.currentTarget.style.background = '')}
                    >
                      <td style={{ ...td, fontWeight: 600, color: 'var(--text)', ...num }}>{p.salesOrderCode ?? '—'}</td>
                      <td style={{ ...td, color: 'var(--text2)', ...num }}>{p.lenhCode}</td>
                      <td style={td}>
                        <span style={{ fontWeight: 600 }}>{p.skuCode}</span>
                        {p.skuName && <span style={{ marginLeft: 6, color: 'var(--text2)', fontSize: 12 }}>{p.skuName}</span>}
                      </td>
                      <td style={{ ...td, color: 'var(--text2)', fontSize: 12 }}>
                        {p.purchasedAt ? format(new Date(p.purchasedAt), 'HH:mm dd/MM/yyyy') : 'Chưa nhận đủ'}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          )}
        </div>
      )}
    </div>
  )
}
