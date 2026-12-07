'use client'
import { useState } from 'react'
import { ChevronLeft, Truck, Upload, Trash2 } from 'lucide-react'
import { useInspection, PROPOSAL_STATUS_LABELS, type PurchaseProposal } from '../../../context/InspectionContext'
import { useAuth } from '../../../context/AuthContext'
import { canWritePurchasing } from '../../../utils/writeAccess'
import { useConfirm } from '../../../hooks/useConfirm'
import { useFetch } from '../../../hooks/useFetch'
import { getMaterials, uploadDocument } from '../../../services/api'
import { useWarehouseName } from '../../../hooks/useWarehouseName'
import { useIsMobile } from '../../../hooks/useMediaQuery'
import { visibleProposalsFor, buildBuyerByMaterialId, splitItemsByOwner } from '../../../utils/purchasingRouting'
import { ItemCard, ProposalCards, PurchaseTag } from './mobileCards'
import { purchaseLineLabel } from './purchaseLineLabel'
import EmptyState from '../../../components/EmptyState'
import { pageTitle, pageSubtitle } from '../../../styles/typography'

const th: React.CSSProperties = { padding: '9px 12px', fontWeight: 600, fontSize: 12, color: 'var(--text2)' }
const td: React.CSSProperties = { padding: '9px 12px' }

const vnDay = (d: Date) => d.toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' })
/** Màu cột Hạn giao: đã qua = đỏ, hôm nay = vàng, còn hạn = chữ thường - phân biệt như tin sáng "trễ N ngày" / "hôm nay"
 *  (test thật 2026-10-29: trước đây mọi hạn đều tô đỏ). */
function deadlineTone(iso?: string): React.CSSProperties {
  if (!iso) return { color: 'var(--text3)', fontWeight: 400 }
  const due = vnDay(new Date(iso))
  const today = vnDay(new Date())
  if (due < today) return { color: 'var(--fg-dc2626)', fontWeight: 600 }
  if (due === today) return { color: 'var(--amber)', fontWeight: 600 }
  return { color: 'var(--text)', fontWeight: 600 }
}
/** Ngày hạn dạng dd/MM/yyyy (có số 0 đầu) như các màn khác. */
const fmtDay = (iso: string) =>
  new Date(iso).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' })

// 3 cột NCC / Đơn giá / NCC hẹn giao đã gỡ 2026-08-27: cả 3 lấy từ báo giá đã chọn, mà luồng báo
// giá trong phần mềm đã bỏ - giá và NCC nay nằm trong file Excel Sếp ký (item.approvalFileUrl).
interface Row {
  key: string
  proposalId: string
  itemId?: string
  poNumber: string | null
  itemName: string
  /** Nhãn "Mua tồn chung" (dòng mua gộp của xưởng) hoặc null. */
  lineLabel: string | null
  buyQty: number
  purchaseWastePercentage?: number | null
  unit: string
  spec?: string | null
  stockLengthMm?: number | null
  khoLabel: string
  warehouseCode: string
  boughtQty: number
  remaining: number
  deadline?: string
  approvalFileUrl?: string
  inOrder: boolean
  /** "Kim Phát – Số 53/2026" (2026-11-04, bản v8 mục 4.10) - null với dòng duyệt trước khi có đơn đặt hàng NCC. */
  orderLabel: string | null
}

// Chỉ liệt kê đúng các dòng ĐANG purchasing (2026-08-25) - không phải toàn bộ p.items: 1 đề xuất
// gộp có thể còn vật tư khác chưa tới lượt, hiện chúng ở đây (màn "chờ hàng về") sẽ gây hiểu nhầm
// là đã duyệt xong.
function buildRows(p: PurchaseProposal): Row[] {
  return p.items.filter(item => item.status === 'purchasing').map(item => {
    // Key theo itemId (2026-08-26, L6) - KHÔNG phải materialId lẫn item.name, xem
    // purchasing-api.ts đầu file (1 vật tư đã PURCHASED phát sinh thiếu thêm tách DÒNG MỚI cùng
    // materialId).
    const key = item.itemId ?? String(item.materialId)
    const boughtQty = item.receivedQty ?? 0
    return {
      key: `${p.id}-${key}`,
      proposalId: p.id,
      itemId: item.itemId,
      poNumber: p.salesOrderCode,
      itemName: item.name,
      lineLabel: purchaseLineLabel(item),
      // Số MUA (cần mua + mua dư đã chốt, 2026-11-04) - số đặt NCC và chờ về.
      buyQty: item.purchaseQty,
      purchaseWastePercentage: item.purchaseWastePercentage,
      unit: item.unit,
      spec: item.spec,
      stockLengthMm: item.stockLengthMm,
      khoLabel: item.khoLabel,
      warehouseCode: item.warehouseCode,
      boughtQty,
      remaining: Math.max(0, item.purchaseQty - boughtQty),
      // Hạn RIÊNG của dòng theo nhóm vật tư (bao bì theo hạn Đóng gói...) - cùng hạn với Bảng mốc và tin sáng mở vào đây.
      deadline: item.deadline ?? p.deadline,
      approvalFileUrl: item.approvalFileUrl,
      inOrder: !!item.supplierOrderId,
      orderLabel: item.supplierOrderCode ? `${item.supplierName ?? 'NCC'} – Số ${item.supplierOrderCode}` : null,
    }
  })
}

/**
 * Cột "Phiếu duyệt" - CHÍNH người đã bấm "Sếp đã duyệt" (đang xem đúng trang này, vì đề xuất đã
 * lọc theo buyerByMaterialId của mình) tự sửa/xóa lại được ảnh/file khi lỡ chọn nhầm - 2026-09-11
 * (theo quản lý, hỏi qua chat nội bộ "ai được quyền sửa": "cho người nhập được sửa
 * luôn"). BE (`PurchaseProposalsService.updateApprovalFile()`) tự kiểm actor có đúng là người đã
 * duyệt (`approvedById`) hay Admin/Sếp không - FE không cần đoán trước, cứ hiện nút, lỗi 403 (nếu
 * có) hiện qua `runAction` (banner đỏ có sẵn ở InspectionContext).
 */
export function ApprovalFileCell({ proposalId, itemId, approvalFileUrl, inOrder }: {
  proposalId: string; itemId?: string; approvalFileUrl?: string
  /** Dòng thuộc đơn đặt hàng (13/11/2026): 1 file phiếu ký dùng chung cả đơn và là chứng từ khi nhận hàng - đổi file là
   *  đổi cho cả đơn, không cho xoá (BE cũng chặn). */
  inOrder?: boolean
}) {
  const { updateApprovalFile } = useInspection()
  // 01/12/2026: Giám đốc thuần chỉ xem file, không tải / đổi / xoá (BE cần quyền sửa đề xuất mua).
  const { user: authUser } = useAuth()
  const canEdit = canWritePurchasing(authUser)
  const { ask, confirmModal } = useConfirm()
  const [busy, setBusy] = useState(false)

  if (!itemId) {
    return approvalFileUrl
      ? <a href={approvalFileUrl} target="_blank" rel="noopener noreferrer" style={{ fontSize: 12, color: 'var(--fg-2563eb)', fontWeight: 600 }}>Xem file Sếp duyệt</a>
      : <span style={{ color: 'var(--text3)' }}>—</span>
  }

  const replace = async (file: File) => {
    setBusy(true)
    try {
      const url = await uploadDocument(file)
      await updateApprovalFile(proposalId, itemId, url)
    } catch {
      /* lỗi đã hiện qua ActionErrorBanner (InspectionContext.runAction) */
    } finally {
      setBusy(false)
    }
  }
  const remove = () => {
    ask({
      message: 'Xóa hẳn phiếu Sếp đã ký duyệt mua hàng này? Chỉ xóa khi thật sự cần. Không thể hoàn tác.',
      danger: true, confirmLabel: 'Xóa file',
    }, async () => {
      setBusy(true)
      try { await updateApprovalFile(proposalId, itemId, null) }
      finally { setBusy(false) }
    })
  }

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
      {confirmModal}
      {approvalFileUrl ? (
        <a href={approvalFileUrl} target="_blank" rel="noopener noreferrer" style={{ fontSize: 12, color: 'var(--fg-2563eb)', fontWeight: 600 }}>Xem file</a>
      ) : (
        <span style={{ color: 'var(--text3)' }}>—</span>
      )}
      {canEdit && <label style={{ display: 'inline-flex', alignItems: 'center', gap: 3, fontSize: 11, fontWeight: 600, color: 'var(--text2)', border: '1px solid var(--border)', borderRadius: 6, padding: '2px 7px', cursor: busy ? 'not-allowed' : 'pointer', opacity: busy ? 0.6 : 1 }}>
        <Upload size={11} /> {busy ? '…' : (approvalFileUrl ? (inOrder ? 'Đổi file (cả đơn)' : 'Đổi file') : 'Tải file')}
        <input type="file" accept="image/*,.pdf,.xls,.xlsx" hidden disabled={busy}
          onChange={e => { const f = e.target.files?.[0]; if (f) replace(f); e.target.value = '' }} />
      </label>}
      {canEdit && approvalFileUrl && !inOrder && (
        <button onClick={remove} disabled={busy} style={{ display: 'inline-flex', alignItems: 'center', gap: 3, fontSize: 11, fontWeight: 600, color: 'var(--fg-c62828)', border: '1px solid rgba(198,40,40,.35)', borderRadius: 6, padding: '2px 7px', background: 'none', cursor: busy ? 'not-allowed' : 'pointer', opacity: busy ? 0.6 : 1 }}>
          <Trash2 size={11} /> Xóa
        </button>
      )}
    </div>
  )
}

function statusTag(p: PurchaseProposal) {
  const cfg = PROPOSAL_STATUS_LABELS[p.status]
  return <span style={{ fontSize: 11, fontWeight: 700, color: cfg.color, background: cfg.bg, border: `1px solid ${cfg.border}`, borderRadius: 6, padding: '2px 8px' }}>{cfg.label}</span>
}

// Các lệnh mua đã được Giám đốc duyệt (status 'purchasing') — chờ hàng về,
// nhận hàng thực hiện ở Nhập kho (receivedQty cộng dồn từ đó).
export default function TheoDoiMuaHangPage() {
  const { user } = useAuth()
  const { proposals: allProposals } = useInspection()
  const { data: materials, isLoading: materialsLoading } = useFetch(getMaterials)
  const warehouseName = useWarehouseName()
  const isMobile = useIsMobile()
  const buyerByMaterialId = buildBuyerByMaterialId(materials ?? [])
  // materials chưa tải xong -> buyerByMaterialId RỖNG -> canPurchaserSeeProposal() coi mọi đề
  // xuất là "chưa gán ai" (buyerId undefined) -> hiện NHẦM cho mọi nhân viên mua hàng trong
  // khoảnh khắc đang tải, biến mất ngay khi materials tải xong và bộ lọc thật chạy lại (D.p7-
  // buyer-filter-loading-flash, 2026-08-22). Chặn hẳn ở đây - rỗng lúc đang tải (thiếu tạm thời,
  // an toàn) thay vì lộ nhầm đề xuất của người khác.
  // Lọc theo ITEM (2026-08-25) - p.status (rollup) không lên 'purchasing' cho tới khi MỌI dòng
  // của đề xuất gộp cùng ở đó; giữ đề xuất trong "chờ hàng về" chừng nào còn ít nhất 1 dòng đang
  // purchasing, kể cả khi phần của đồng nghiệp khác trong cùng đề xuất vẫn còn dở báo giá.
  const proposals = materialsLoading
    ? []
    : visibleProposalsFor(user, allProposals, buyerByMaterialId)
        // K6 16/11: chỉ giữ dòng của chính người mua này - trước đây mở 1 đề xuất gộp thấy cả dòng của người mua khác.
        .map(p => ({ ...p, items: splitItemsByOwner(user, p.items, buyerByMaterialId).mine }))
        .filter(p => p.items.some(item => item.status === 'purchasing'))

  const [selectedId, setSelectedId] = useState<string | null>(null)
  const selected = proposals.find(p => p.id === selectedId) ?? null

  // ── Detail view: danh sách vật tư của 1 PO ────────────────────────────────────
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
          <span style={{ fontSize: 13, fontWeight: 700, fontFamily: 'monospace' }}>{selected.salesOrderCode ?? '—'}</span>
          <span style={{ fontSize: 13, color: 'var(--text2)' }}>{selected.skuCode}{selected.skuName ? ` — ${selected.skuName}` : ''}</span>
        </div>

        {isMobile ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {rows.map(r => (
              <ItemCard
                key={r.key}
                name={r.itemName}
                tag={r.lineLabel}
                spec={r.spec}
                stockLengthMm={r.stockLengthMm}
                fields={[
                  { label: 'Đơn đặt hàng', value: r.orderLabel ?? '—' },
                  { label: 'Tổng SL', value: <>{r.buyQty} <span style={{ color: 'var(--text3)', fontSize: 11 }}>{r.unit}</span></> },
                  { label: 'Hao hụt', value: r.purchaseWastePercentage ? `+${r.purchaseWastePercentage}%` : '—' },
                  { label: 'Đã mua', value: <b style={{ color: r.boughtQty > 0 ? 'var(--fg-16a34a)' : 'var(--text3)' }}>{r.boughtQty}</b> },
                  { label: 'Còn lại', value: <b style={{ color: r.remaining > 0 ? 'var(--fg-d97706)' : 'var(--fg-16a34a)' }}>{r.remaining}</b> },
                  { label: 'Hàng về kho', value: warehouseName(r.warehouseCode, r.khoLabel) },
                  { label: 'Hạn giao', value: r.deadline ? <span style={deadlineTone(r.deadline)}>{fmtDay(r.deadline)}</span> : '—' },
                ]}
                footer={<ApprovalFileCell proposalId={r.proposalId} itemId={r.itemId} approvalFileUrl={r.approvalFileUrl} inOrder={r.inOrder} />}
              />
            ))}
          </div>
        ) : (
        <div style={{ border: '1px solid var(--border)', borderRadius: 10, overflowX: 'auto', background: 'var(--surface)' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ background: 'var(--surface2)', textAlign: 'left' }}>
                <th style={th}>PO</th>
                <th style={th}>Tên vật tư</th>
                <th style={th}>Đơn đặt hàng</th>
                <th style={th}>Quy cách</th>
                <th style={{ ...th, textAlign: 'right' }}>Chiều dài</th>
                <th style={{ ...th, textAlign: 'right' }}>Tổng SL</th>
                <th style={{ ...th, textAlign: 'right' }}>Hao hụt</th>
                <th style={th}>ĐVT</th>
                <th style={{ ...th, textAlign: 'right' }}>Đã mua</th>
                <th style={{ ...th, textAlign: 'right' }}>Còn lại</th>
                <th style={th}>Hàng về kho</th>
                <th style={th}>Hạn giao</th>
                <th style={th}>Phiếu duyệt</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(r => (
                <tr key={r.key} style={{ borderTop: '1px solid var(--border)' }}>
                  <td style={{ ...td, fontWeight: 700, fontFamily: 'monospace', color: 'var(--text3)' }}>{r.poNumber ?? '—'}</td>
                  <td style={{ ...td, fontWeight: 600 }}>{r.itemName}{r.lineLabel && <PurchaseTag text={r.lineLabel} />}</td>
                  <td style={{ ...td, fontSize: 12, whiteSpace: 'nowrap' }}>{r.orderLabel ?? '—'}</td>
                  <td style={{ ...td, fontSize: 12, color: 'var(--text3)' }}>{r.spec || '—'}</td>
                  <td style={{ ...td, textAlign: 'right', fontSize: 12, fontWeight: r.stockLengthMm != null ? 700 : 400, color: r.stockLengthMm != null ? 'var(--fg-e65100)' : 'var(--text3)' }}>
                    {r.stockLengthMm != null ? `${r.stockLengthMm}mm` : '—'}
                  </td>
                  <td style={{ ...td, textAlign: 'right' }}>{r.buyQty}</td>
                  <td style={{ ...td, textAlign: 'right', fontSize: 12, color: 'var(--text3)' }}>{r.purchaseWastePercentage ? `+${r.purchaseWastePercentage}%` : '—'}</td>
                  <td style={{ ...td, color: 'var(--text3)' }}>{r.unit}</td>
                  <td style={{ ...td, textAlign: 'right', fontWeight: 700, color: r.boughtQty > 0 ? 'var(--fg-16a34a)' : 'var(--text3)' }}>{r.boughtQty}</td>
                  <td style={{ ...td, textAlign: 'right', fontWeight: 700, color: r.remaining > 0 ? 'var(--fg-d97706)' : 'var(--fg-16a34a)' }}>{r.remaining}</td>
                  <td style={{ ...td, fontWeight: 600 }}>{warehouseName(r.warehouseCode, r.khoLabel)}</td>
                  <td style={{ ...td, ...deadlineTone(r.deadline), whiteSpace: 'nowrap' }}>
                    {r.deadline ? fmtDay(r.deadline) : '—'}
                  </td>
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
      </div>
    )
  }

  // ── List view: theo từng PO ────────────────────────────────────────────────────
  return (
    <div>
      <h2 style={pageTitle}>Theo dõi mua hàng</h2>
      <div style={{ ...pageSubtitle, marginBottom: 'var(--space-6)' }}>
        Các lệnh mua đã được Giám đốc duyệt, đang chờ hàng về — nhận hàng thực hiện ở Nhập kho.
      </div>

      {proposals.length === 0 ? (
        <EmptyState icon={<Truck size={28} />} message="Không có lệnh mua nào đang chờ hàng về" />
      ) : (
        <div style={{ marginBottom: 'var(--space-6)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 'var(--space-3)' }}>
            <Truck size={16} color="var(--fg-92400e)" />
            <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--fg-92400e)' }}>Đang mua hàng</span>
            <span style={{ fontSize: 11, fontWeight: 700, padding: '2px 8px', borderRadius: 20, background: 'var(--bg-fef3c7)', color: 'var(--fg-92400e)', border: '1px solid var(--fg-fde68a)' }}>
              {proposals.length}
            </span>
          </div>

          {isMobile ? (
            <ProposalCards
              proposals={proposals}
              onSelect={setSelectedId}
              badge={statusTag}
              meta={p => p.deadline && <span style={deadlineTone(p.deadline)}>Deadline: {fmtDay(p.deadline)}</span>}
            />
          ) : (
          <div style={{ border: '1px solid var(--border)', borderRadius: 10, overflowX: 'auto', background: 'var(--surface)' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr style={{ background: 'var(--surface2)', textAlign: 'left' }}>
                  <th style={th}>PO</th>
                  <th style={th}>Lệnh</th>
                  <th style={th}>Mã nhà máy</th>
                  <th style={th}>Deadline</th>
                  <th style={th}>Trạng thái</th>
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
                      <td style={{ ...td, fontWeight: 700, fontFamily: 'monospace' }}>{p.salesOrderCode ?? '—'}</td>
                      <td style={{ ...td, fontFamily: 'monospace', color: 'var(--text3)' }}>{p.lenhCode}</td>
                      <td style={td}>
                        <span style={{ fontWeight: 600 }}>{p.skuCode}</span>
                        {p.skuName && <span style={{ marginLeft: 6, color: 'var(--text3)', fontSize: 12 }}>{p.skuName}</span>}
                      </td>
                      <td style={{ ...td, ...deadlineTone(p.deadline), fontSize: 12 }}>
                        {p.deadline ? fmtDay(p.deadline) : '—'}
                      </td>
                      <td style={td}>{statusTag(p)}</td>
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
