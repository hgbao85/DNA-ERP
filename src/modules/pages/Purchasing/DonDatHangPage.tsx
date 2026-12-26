import { Fragment, useMemo, useState } from 'react'
import { ClipboardList, FileCheck2, Printer, RotateCcw, X } from 'lucide-react'
import { useInspection, type PurchaseProposalItem } from '../../../context/InspectionContext'
import { useAuth } from '../../../context/AuthContext'
import { canWritePurchasing } from '../../../utils/writeAccess'
import { useFetch } from '../../../hooks/useFetch'
import { useIsMobile } from '../../../hooks/useMediaQuery'
import { useWarehouseName } from '../../../hooks/useWarehouseName'
import { useRealtimeRefetch } from '../../../realtime/hooks'
import { getMaterials, uploadDocument } from '../../../services/api'
import { getSupplierOrders, type SupplierOrder, type SupplierOrderItem } from '../../../services/supplier-orders-api'
import { buildBuyerByMaterialId, isItemMine, splitItemsByOwner, visibleProposalsFor } from '../../../utils/purchasingRouting'
import { fmtQty } from '../../../utils/numberFormat'
import EmptyState from '../../../components/EmptyState'
import LoadingState from '../../../components/LoadingState'
import LoadErrorState from '../../../components/LoadErrorState'
import { orderItemSpecText } from './donDatHangModel'
import MobileListCards from '../../../components/MobileListCards'
import { BossPageHeader, UnderlineTabs, num } from '../Boss/bossUi'
import { PurchaseTag } from './mobileCards'
import { purchaseLineLabel } from './purchaseLineLabel'
import { fmtDay } from './deadlineTone'
import { groupOrderItems, groupTotalText, roundUpNoteText } from './orderGroupTotals'
import { buttonStyle } from '../../../components/ui/Button'
import {
  BossApproveModal,
  CancelSupplierOrderModal,
  CloseShortageModal,
  CreateSupplierOrderModal,
  ReviseSupplierOrderModal,
  printSupplierOrderFile,
} from './SupplierOrderModals'

const th: React.CSSProperties = { padding: '8px 12px', fontWeight: 600, fontSize: 12, color: 'var(--text2)', textAlign: 'left' }
const td: React.CSSProperties = { padding: '8px 12px', fontSize: 13 }
const btn: React.CSSProperties = { display: 'inline-flex', alignItems: 'center', gap: 6, padding: '6px 12px', fontSize: 12, fontWeight: 600, border: '1px solid var(--border)', borderRadius: 8, background: 'var(--surface)', color: 'var(--text2)', cursor: 'pointer' }
const primary: React.CSSProperties = buttonStyle('primary', 'sm')

/** Số dòng vẽ mỗi lần ở khối "Vật tư chờ vào đơn" (1000+ dòng vẽ hết làm trang dài và chậm). */
const PAGE_SIZE = 100

const isPending = (item: PurchaseProposalItem) => item.status !== 'purchasing' && item.status !== 'purchased'
// Dòng của đơn đã ký mà NCC còn nợ hàng - đối tượng của "Đóng phần thiếu" (Đợt 5e, 7.13).
const isShort = (it: SupplierOrderItem) => it.status === 'PURCHASING' && it.receivedQty < it.purchaseQty

interface LooseRow {
  proposalId: string
  piCode: string
  deadline?: string
  item: PurchaseProposalItem
}

const STATUS_LABEL: Record<SupplierOrder['status'], string> = {
  DRAFT: 'Chờ phiếu Sếp ký',
  APPROVED: 'Đã có phiếu ký',
  CANCELLED: 'Đã huỷ',
}

type Tab = 'loose' | 'mine'

/**
 * "Đơn đặt hàng" (2026-11-04, Đợt 5c - bản v8 mục 7.1–7.8, 7.11): gộp vật tư của NHIỀU lệnh sản xuất
 * vào 1 đơn đặt hàng NCC (cùng 1 nhà cung cấp, 1 số đơn), in phiếu đề xuất theo mẫu, "Sếp đã duyệt"
 * theo đơn, và THAY PHIẾU khi đơn đã ký cần gỡ dòng / sửa số mua. Màn "Lệnh mua vật tư" vẫn tạo được
 * đơn trong phạm vi 1 lệnh như trước.
 *
 * Rà giao diện 11/12/2026: 2 phần tách bằng tab (trước đây "Đơn của tôi" nằm dưới cả ngàn dòng vật tư), thanh
 * hành động dính đáy khi đã tick, chỉ vẽ 100 dòng mỗi lần, điện thoại dùng thẻ.
 */
export default function DonDatHangPage() {
  const { user } = useAuth()
  // 01/12/2026: Giám đốc thuần chỉ xem - ẩn ô tick, tạo / huỷ / duyệt / thay phiếu / đóng phần thiếu / gỡ dòng.
  const canWrite = canWritePurchasing(user)
  const isMobile = useIsMobile()
  const warehouseName = useWarehouseName()
  const { proposals, proposalsReady, proposalsError, reloadProposals, createSupplierOrder, approveSupplierOrder, cancelSupplierOrder, removeSupplierOrderItem, reviseSupplierOrder, closeSupplierOrderShortage } = useInspection()
  const { data: materials, isLoading: materialsLoading, error: materialsError, refetch: refetchMaterials } = useFetch(getMaterials)
  const { data: orders, isLoading: ordersLoading, error: ordersError, refetch: refetchOrders } = useFetch(() => getSupplierOrders())
  useRealtimeRefetch(['purchase-proposals'], refetchOrders)
  const buyerByMaterialId = buildBuyerByMaterialId(materials ?? [])

  const [tab, setTab] = useState<Tab>('loose')
  const [filter, setFilter] = useState('')
  const [limit, setLimit] = useState(PAGE_SIZE)
  const [checked, setChecked] = useState<Set<string>>(new Set())
  const [creating, setCreating] = useState(false)
  const [approving, setApproving] = useState<SupplierOrder | null>(null)
  const [cancelling, setCancelling] = useState<SupplierOrder | null>(null)
  const [revising, setRevising] = useState<SupplierOrder | null>(null)
  const [closingShort, setClosingShort] = useState<SupplierOrder | null>(null)
  const [printErr, setPrintErr] = useState('')
  // 26/12/2026: gỡ dòng chờ máy chủ có thể lâu - khoá nút, không để bấm lần 2. Dòng gỡ xong giữ khoá tới khi danh sách đơn về.
  const [removing, setRemoving] = useState<string | null>(null)
  const [removed, setRemoved] = useState<Set<string>>(new Set())

  // Vật tư CỦA TÔI chờ vào đơn, của MỌI lệnh - sắp theo ngày cần về (7.1: hệ thống gợi ý dòng cùng
  // vật tư bằng cách xếp chúng cạnh nhau).
  const looseRows: LooseRow[] = useMemo(() => {
    if (materialsLoading) return []
    const rows: LooseRow[] = []
    for (const p of visibleProposalsFor(user, proposals, buyerByMaterialId)) {
      const { mine } = splitItemsByOwner(user, p.items, buyerByMaterialId)
      for (const item of mine) {
        if (isPending(item) && !item.supplierOrderId && item.itemId) {
          rows.push({ proposalId: p.id, piCode: p.lenhCode, deadline: item.deadline ?? p.deadline, item })
        }
      }
    }
    return rows.sort((a, b) =>
      a.item.name.localeCompare(b.item.name, 'vi') || (a.deadline ?? '9999').localeCompare(b.deadline ?? '9999'),
    )
  }, [proposals, user, buyerByMaterialId, materialsLoading])

  const q = filter.trim().toLowerCase()
  const shown = q
    ? looseRows.filter(r => r.item.name.toLowerCase().includes(q) || r.piCode.toLowerCase().includes(q))
    : looseRows
  const visible = shown.slice(0, limit)
  // Dòng đã tick luôn tính trên TOÀN BỘ danh sách: tick xong mà lọc làm dòng đó ẩn thì vẫn được giữ chọn và được đếm.
  const checkedRows = looseRows.filter(r => checked.has(r.item.itemId!))
  // K6 16/11: chỉ đơn có dòng vật tư mình phụ trách (người mua không gộp chéo, nên 1 đơn thuộc đúng 1 người) - trước đây thấy
  // và thao tác được đơn của người mua khác. Dòng đơn chỉ có mã vật tư nên tra id qua danh mục; mã lạ coi như chưa gán ai (hiện).
  const materialIdByCode = new Map((materials ?? []).map(m => [m.code, m.id]))
  const activeOrders = materialsLoading
    ? []
    : (orders ?? []).filter(o => o.status !== 'CANCELLED'
        && (o.items.length === 0
          // Đơn không còn dòng nào: chỉ người lập (và Giám đốc) thấy.
          ? user?.role === 'BOSS' || o.createdById === String(user?.id)
          : o.items.some(it => isItemMine(user, materialIdByCode.get(it.materialCode), buyerByMaterialId))))
  const labelOf = (o: SupplierOrder) => `${o.supplierName} – Số ${o.code}`
  const proposalIdsOf = (o: SupplierOrder) => [...new Set(o.items.map(it => it.proposalId))]

  const toggle = (itemId: string) => setChecked(prev => {
    const next = new Set(prev)
    if (next.has(itemId)) next.delete(itemId)
    else next.add(itemId)
    return next
  })

  const print = async (o: SupplierOrder) => {
    setPrintErr('')
    try {
      await printSupplierOrderFile(o.id)
    } catch (e) {
      setPrintErr(`In phiếu đơn ${labelOf(o)} thất bại: ${e instanceof Error ? e.message : String(e)}`)
    }
  }

  const afterOrderChange = () => { refetchOrders() }

  const removeKey = (o: SupplierOrder, it: SupplierOrderItem) => `${o.id}:${it.id}`
  const removeLabelOf = (key: string) => (removing === key ? 'Đang gỡ…' : removed.has(key) ? 'Đã gỡ' : null)
  const removeItem = async (o: SupplierOrder, it: SupplierOrderItem) => {
    const key = removeKey(o, it)
    setRemoving(key)
    try {
      await removeSupplierOrderItem(o.id, it.id, [it.proposalId])
      setRemoved(prev => new Set(prev).add(key))
      afterOrderChange()
    } catch {
      // Lỗi đã hiện ở băng báo lỗi của InspectionProvider.
    } finally {
      setRemoving(null)
    }
  }

  // 26/12/2026: đang tải / lỗi tải không được hiện thành "không có gì" hay số 0. Danh mục vật tư cần cho cả 2 tab (lọc theo người mua).
  const materialsFailed = !materials && materialsError
  const looseError = materialsFailed || (proposals.length === 0 ? proposalsError : null)
  const looseLoading = !looseError && (materialsLoading || !proposalsReady)
  const ordersFailed = materialsFailed || (!orders ? ordersError : null)
  const ordersPending = !ordersFailed && (materialsLoading || ordersLoading)
  const retry = () => {
    if (materialsFailed) refetchMaterials()
    if (proposalsError) reloadProposals()
    if (ordersError) refetchOrders()
  }

  // Nút ở khối đơn: điện thoại cao ≥ 36 px.
  const btnS: React.CSSProperties = isMobile ? { ...btn, minHeight: 36, padding: '8px 14px', fontSize: 13 } : btn
  const primaryS: React.CSSProperties = isMobile ? { ...primary, minHeight: 36, padding: '8px 14px', fontSize: 13 } : primary
  // Ô tick to hơn ô mặc định; bấm ô không kích hoạt lần bấm của cả dòng / cả thẻ.
  const boxStyle: React.CSSProperties = { width: isMobile ? 22 : 18, height: isMobile ? 22 : 18, flexShrink: 0, cursor: 'pointer' }
  const rowCheckbox = (r: LooseRow) => (
    <input
      type="checkbox"
      aria-label={`Chọn ${r.item.name} của ${r.piCode}`}
      checked={checked.has(r.item.itemId!)}
      onChange={() => toggle(r.item.itemId!)}
      onClick={e => e.stopPropagation()}
      style={boxStyle}
    />
  )
  const selectRow = canWrite ? (r: LooseRow) => toggle(r.item.itemId!) : undefined

  const tabs = (
    <UnderlineTabs<Tab>
      ariaLabel="Đơn đặt hàng"
      value={tab}
      onChange={setTab}
      items={[
        { key: 'loose', label: looseError || looseLoading ? 'Vật tư chờ vào đơn' : `Vật tư chờ vào đơn (${looseRows.length})` },
        { key: 'mine', label: ordersFailed || ordersPending ? 'Đơn của tôi' : `Đơn của tôi (${activeOrders.length})` },
      ]}
    />
  )

  const orderActions = (o: SupplierOrder, draft: boolean) => (
    <>
      <button onClick={() => void print(o)} style={btnS}><Printer size={13} /> In phiếu</button>
      {canWrite && draft && <button onClick={() => setCancelling(o)} style={btnS}>Huỷ đơn</button>}
      {canWrite && draft && <button onClick={() => setApproving(o)} style={primaryS}><FileCheck2 size={13} /> Sếp đã duyệt</button>}
      {canWrite && !draft && <button onClick={() => setRevising(o)} style={btnS}><RotateCcw size={13} /> Thay phiếu</button>}
      {canWrite && !draft && o.items.some(isShort) && <button onClick={() => setClosingShort(o)} style={btnS}>Đóng phần thiếu</button>}
    </>
  )

  const closedNote = (it: SupplierOrderItem) => it.shortClosedQty != null && (
    <span title={it.shortCloseReason ?? ''} style={{ display: 'block', fontSize: 11, color: 'var(--fg-dc2626)' }}>
      đã đóng thiếu {fmtQty(it.shortClosedQty)}{it.shortCloseReason ? `: ${it.shortCloseReason}` : ''}
    </span>
  )
  // Dòng mang phần làm tròn lên (đơn nháp, vật tư đếm): nhãn "làm tròn lên +x"; phần mua dư thật (người mua gõ) vẫn hiện riêng.
  const extraOf = (it: SupplierOrderItem) => Math.round((it.purchaseQty - it.buyQty - (it.roundUpQty ?? 0)) * 10000) / 10000
  const extraNote = (it: SupplierOrderItem) => {
    const roundNote = roundUpNoteText(it)
    const extra = extraOf(it)
    if (!roundNote && extra <= 0) return null
    return (
      <>
        {extra > 0 && <span style={{ marginLeft: 6, fontSize: 11, color: 'var(--fg-2563eb)' }}>mua dư +{fmtQty(extra)}</span>}
        {roundNote && <span style={{ marginLeft: 6, fontSize: 11, color: 'var(--fg-2563eb)' }}>{roundNote}</span>}
      </>
    )
  }

  return (
    <div>
      <BossPageHeader
        title="Đơn đặt hàng"
        subtitle={<>Gộp vật tư của nhiều lệnh sản xuất vào 1 đơn đặt hàng cho cùng nhà cung cấp, in phiếu đề xuất, xin Giám đốc ký rồi bấm &quot;Sếp đã duyệt&quot; ở đúng đơn đó.</>}
      />

      {tabs}

      {/* ── Vật tư chờ vào đơn ── */}
      {tab === 'loose' && looseError && <LoadErrorState error={looseError} onRetry={retry} />}
      {tab === 'loose' && looseLoading && <LoadingState />}
      {tab === 'loose' && !looseError && !looseLoading && (
        <div>
          <div style={{ border: '1px solid var(--border)', borderRadius: 10, background: 'var(--surface)', overflow: 'hidden' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', padding: '10px 14px', background: 'var(--surface2)', borderBottom: '1px solid var(--border)' }}>
              <ClipboardList size={16} color="var(--fg-d97706)" />
              <span style={{ fontSize: 12, color: 'var(--text2)', ...num }}>
                {looseRows.length} dòng, xếp theo vật tư rồi ngày cần về{q ? ` · khớp bộ lọc: ${shown.length} dòng` : ''}
              </span>
              <div style={{ flex: 1 }} />
              <input
                value={filter}
                onChange={e => { setFilter(e.target.value); setLimit(PAGE_SIZE) }}
                placeholder="Lọc theo vật tư hoặc lệnh…"
                aria-label="Lọc vật tư chờ vào đơn"
                style={{ width: isMobile ? '100%' : 240, minHeight: isMobile ? 40 : undefined, padding: '6px 10px', fontSize: isMobile ? 14 : 13, border: '1px solid var(--border)', borderRadius: 8, background: 'var(--surface)', color: 'var(--text)' }}
              />
            </div>
            {shown.length === 0 ? (
              <div style={{ padding: 16, fontSize: 13, color: 'var(--text2)' }}>{looseRows.length === 0 ? 'Không có vật tư nào chờ vào đơn.' : 'Không có vật tư khớp bộ lọc.'}</div>
            ) : isMobile ? (
              <div style={{ padding: 10 }}>
                <MobileListCards
                  emptyText="Không có vật tư khớp bộ lọc."
                  metaInline
                  items={visible.map(r => {
                    const tag = purchaseLineLabel(r.item)
                    return {
                      key: r.item.itemId!,
                      onClick: selectRow ? () => selectRow(r) : undefined,
                      title: (
                        <span style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
                          {canWrite && <span style={{ paddingTop: 1 }}>{rowCheckbox(r)}</span>}
                          <span style={{ minWidth: 0, fontWeight: 600, color: 'var(--text)' }}>
                            {r.item.name}
                            {tag && <PurchaseTag text={tag} />}
                            {r.item.stockLengthMm != null && <span style={{ marginLeft: 6, fontSize: 11, color: 'var(--fg-e65100)' }}>· cây {fmtQty(r.item.stockLengthMm)}mm</span>}
                          </span>
                        </span>
                      ),
                      subtitle: r.item.spec || undefined,
                      aside: <><span style={{ fontSize: 12, fontWeight: 400, color: 'var(--text2)' }}>Số mua </span>{fmtQty(r.item.purchaseQty)} <span style={{ fontSize: 12, fontWeight: 400, color: 'var(--text2)' }}>{r.item.unit}</span></>,
                      meta: [
                        { label: 'Lệnh', value: <span style={{ fontWeight: 600, ...num }}>{r.piCode}</span> },
                        { label: 'Cần mua', value: fmtQty(r.item.buyQty) },
                        { label: 'Cần về', value: r.deadline ? fmtDay(r.deadline) : '—' },
                      ],
                    }
                  })}
                />
              </div>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr>
                      {canWrite && <th style={{ ...th, width: 32 }} />}
                      <th style={th}>Vật tư</th>
                      <th style={th}>Quy cách</th>
                      <th style={th}>Lệnh</th>
                      <th style={{ ...th, textAlign: 'right' }}>Cần mua</th>
                      <th style={{ ...th, textAlign: 'right' }}>Số mua</th>
                      <th style={th}>ĐVT</th>
                      <th style={th}>Cần về</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map((r, idx) => {
                      const sameAsPrev = idx > 0 && visible[idx - 1].item.name === r.item.name
                      const on = checked.has(r.item.itemId!)
                      return (
                        <tr
                          key={r.item.itemId}
                          onClick={selectRow ? () => selectRow(r) : undefined}
                          style={{ borderTop: sameAsPrev ? '1px solid var(--surface2)' : '1px solid var(--border)', cursor: selectRow ? 'pointer' : undefined, background: on ? 'var(--surface2)' : undefined }}
                        >
                          {canWrite && <td style={td}>{rowCheckbox(r)}</td>}
                          <td style={{ ...td, fontWeight: sameAsPrev ? 500 : 600, color: sameAsPrev ? 'var(--text2)' : 'var(--text)' }}>
                            {r.item.name}
                            {purchaseLineLabel(r.item) && <PurchaseTag text={purchaseLineLabel(r.item)!} />}
                            {r.item.stockLengthMm != null && <span style={{ marginLeft: 6, fontSize: 11, color: 'var(--fg-e65100)' }}>· cây {r.item.stockLengthMm}mm</span>}
                          </td>
                          <td style={{ ...td, fontSize: 12, color: 'var(--text2)' }}>{r.item.spec || '—'}</td>
                          <td style={{ ...td, fontWeight: 600, fontSize: 12, ...num }}>{r.piCode}</td>
                          <td style={{ ...td, textAlign: 'right', ...num }}>{fmtQty(r.item.buyQty)}</td>
                          <td style={{ ...td, textAlign: 'right', fontWeight: 700, ...num }}>{fmtQty(r.item.purchaseQty)}</td>
                          <td style={{ ...td, color: 'var(--text2)' }}>{r.item.unit}</td>
                          <td style={{ ...td, whiteSpace: 'nowrap' }}>{r.deadline ? fmtDay(r.deadline) : '—'}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
            {shown.length > visible.length && (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap', gap: 10, padding: '10px 14px', borderTop: '1px solid var(--border)' }}>
                <span style={{ fontSize: 12, color: 'var(--text2)', ...num }}>Đang hiện {visible.length} / {shown.length} dòng</span>
                <button type="button" onClick={() => setLimit(l => l + PAGE_SIZE)} style={{ ...btn, minHeight: 36, padding: '6px 16px', fontSize: 13 }}>
                  Hiện thêm {Math.min(PAGE_SIZE, shown.length - visible.length)}
                </button>
              </div>
            )}
          </div>

          {/* Thanh hành động dính đáy: chỉ hiện khi đã tick. */}
          {canWrite && checkedRows.length > 0 && (
            <div style={{ position: 'sticky', bottom: -72, zIndex: 5, marginTop: 12, paddingRight: isMobile ? 60 : 64, display: 'flex', alignItems: 'center', justifyContent: 'flex-end', flexWrap: 'wrap', gap: 10, paddingTop: isMobile ? 8 : 10, paddingBottom: isMobile ? 8 : 10, paddingLeft: isMobile ? 12 : 14, background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10, boxShadow: '0 -4px 14px rgba(0,0,0,0.14)' }}>
              <span style={{ flex: 1, minWidth: 0, fontSize: 13, color: 'var(--text2)', ...num }}>
                Đã chọn {checkedRows.length} dòng của {new Set(checkedRows.map(r => r.proposalId)).size} lệnh
              </span>
              <button
                onClick={() => setCreating(true)}
                style={{ ...primary, minHeight: 36, padding: '8px 16px', fontSize: 13, cursor: 'pointer' }}
              >
                <ClipboardList size={14} /> Tạo đơn đặt hàng
              </button>
            </div>
          )}
        </div>
      )}

      {/* ── Đơn của tôi ── */}
      {tab === 'mine' && (
        <div>
          {printErr && (
            <div style={{ marginBottom: 12, padding: '8px 10px', fontSize: 12, color: 'var(--fg-991b1b)', background: 'var(--bg-fee2e2)', border: '1px solid var(--fg-fca5a5)', borderRadius: 8 }}>{printErr}</div>
          )}
          {ordersFailed ? (
            <LoadErrorState error={ordersFailed} onRetry={retry} />
          ) : ordersPending ? (
            <LoadingState />
          ) : activeOrders.length === 0 ? (
            <EmptyState icon={<ClipboardList size={28} />} message="Chưa có đơn đặt hàng nào" />
          ) : activeOrders.map(o => {
            const draft = o.status === 'DRAFT'
            // Dòng cùng vật tư đứng cạnh nhau; nhóm từ 2 dòng (hoặc có làm tròn) có thêm dòng "Tổng ..." (số nguyên với vật tư đếm).
            const { ordered, totalAfter } = groupOrderItems(o.items)
            return (
              <div key={o.id} style={{ border: '1px solid var(--border)', borderRadius: 10, background: 'var(--surface)', overflow: 'hidden', marginBottom: 'var(--space-4)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', padding: '10px 14px', background: draft ? 'var(--bg-fffbeb)' : 'var(--surface2)' }}>
                  <span style={{ fontSize: 13, fontWeight: 700, minWidth: 0, overflowWrap: 'anywhere' }}>{labelOf(o)}</span>
                  {o.revision > 0 && <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--fg-dc2626)' }}>THAY PHIẾU lần {o.revision}</span>}
                  <span style={{ fontSize: 12, color: 'var(--text2)' }}>{STATUS_LABEL[o.status]}</span>
                  {!isMobile && <div style={{ flex: 1 }} />}
                  {!isMobile && orderActions(o, draft)}
                </div>
                {isMobile ? (
                  <div style={{ padding: 10 }}>
                    <MobileListCards
                      emptyText="Đơn chưa có dòng nào."
                      items={ordered.flatMap(it => [{
                        key: it.id,
                        title: <span style={{ fontWeight: 600 }}>{it.materialName}</span>,
                        subtitle: it.orderCode || orderItemSpecText(it)
                          ? <><span style={{ fontWeight: 600, ...num }}>{it.orderCode}</span>{it.orderCode && orderItemSpecText(it) ? ' · ' : ''}{orderItemSpecText(it)}</>
                          : undefined,
                        aside: <><span style={{ fontSize: 12, fontWeight: 400, color: 'var(--text2)' }}>Số mua </span>{fmtQty(it.purchaseQty)} <span style={{ fontSize: 12, fontWeight: 400, color: 'var(--text2)' }}>{it.unit}</span></>,
                        meta: [
                          { label: 'Cần mua', value: fmtQty(it.buyQty) },
                          { label: 'Đã nhận', value: <>{fmtQty(it.receivedQty)}{closedNote(it)}</> },
                          ...(extraOf(it) > 0 ? [{ label: 'Mua dư', value: `+${fmtQty(extraOf(it))}` }] : []),
                          ...(roundUpNoteText(it) ? [{ label: 'Làm tròn lên', value: `+${fmtQty(it.roundUpQty)}` }] : []),
                        ],
                        footer: canWrite && draft && it.receivedQty === 0 ? (
                          <button
                            onClick={() => void removeItem(o, it)}
                            disabled={removing !== null || removed.has(removeKey(o, it))}
                            aria-label={`Gỡ ${it.materialName} khỏi đơn`}
                            style={{ ...btnS, width: '100%', justifyContent: 'center', ...(removing !== null || removed.has(removeKey(o, it)) ? { opacity: 0.5, cursor: 'default' } : {}) }}
                          >
                            <X size={13} /> {removeLabelOf(removeKey(o, it)) ?? 'Gỡ khỏi đơn'}
                          </button>
                        ) : undefined,
                      },
                      ...(totalAfter.has(it.id) ? [{
                        key: `total-${it.id}`,
                        title: <span style={{ fontWeight: 700, color: 'var(--text2)' }}>{groupTotalText(totalAfter.get(it.id)!, (c) => warehouseName(c, c))}</span>,
                      }] : [])])}
                    />
                  </div>
                ) : (
                  <div style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                      <thead>
                        <tr>
                          <th style={th}>Vật tư</th>
                          <th style={th}>Lệnh</th>
                          <th style={{ ...th, textAlign: 'right' }}>Cần mua</th>
                          <th style={{ ...th, textAlign: 'right' }}>Số mua</th>
                          <th style={{ ...th, textAlign: 'right' }}>Đã nhận</th>
                          <th style={th}>ĐVT</th>
                          {canWrite && draft && <th style={{ ...th, width: 40 }} />}
                        </tr>
                      </thead>
                      <tbody>
                        {ordered.map(it => (
                          <Fragment key={it.id}>
                          <tr style={{ borderTop: '1px solid var(--border)' }}>
                            <td style={{ ...td, fontWeight: 600 }}>
                              {it.materialName}
                              {orderItemSpecText(it) && <span style={{ display: 'block', fontSize: 11, fontWeight: 400, color: 'var(--text2)' }}>{orderItemSpecText(it)}</span>}
                            </td>
                            <td style={{ ...td, fontWeight: 600, fontSize: 12, ...num }}>{it.orderCode ?? '—'}</td>
                            <td style={{ ...td, textAlign: 'right', ...num }}>{fmtQty(it.buyQty)}</td>
                            <td style={{ ...td, textAlign: 'right', fontWeight: 700, ...num }}>
                              {fmtQty(it.purchaseQty)}
                              {extraNote(it)}
                            </td>
                            <td style={{ ...td, textAlign: 'right', ...num }}>
                              {fmtQty(it.receivedQty)}
                              {closedNote(it)}
                            </td>
                            <td style={{ ...td, color: 'var(--text2)' }}>{it.unit}</td>
                            {canWrite && draft && (
                              <td style={td}>
                                {it.receivedQty === 0 && (
                                  <button
                                    onClick={() => void removeItem(o, it)}
                                    disabled={removing !== null || removed.has(removeKey(o, it))}
                                    title="Gỡ khỏi đơn"
                                    aria-label={`Gỡ ${it.materialName} khỏi đơn`}
                                    style={{ display: 'inline-flex', padding: 4, border: '1px solid var(--border)', borderRadius: 6, background: 'var(--surface)', cursor: removing !== null || removed.has(removeKey(o, it)) ? 'default' : 'pointer', opacity: removing !== null || removed.has(removeKey(o, it)) ? 0.5 : 1, color: 'var(--text3)', whiteSpace: 'nowrap', fontSize: 11 }}
                                  >
                                    {removeLabelOf(removeKey(o, it)) ?? <X size={12} />}
                                  </button>
                                )}
                              </td>
                            )}
                          </tr>
                          {totalAfter.has(it.id) && (
                            <tr style={{ background: 'var(--surface2)' }}>
                              <td colSpan={canWrite && draft ? 7 : 6} style={{ ...td, fontWeight: 700, fontSize: 12, color: 'var(--text2)', textAlign: 'right' }}>
                                {groupTotalText(totalAfter.get(it.id)!, (c) => warehouseName(c, c))}
                              </td>
                            </tr>
                          )}
                          </Fragment>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                {isMobile && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, padding: '10px 14px', borderTop: '1px solid var(--border)' }}>
                    {orderActions(o, draft)}
                  </div>
                )}
                {o.revision > 0 && o.reviseReason && (
                  <div style={{ padding: '8px 14px', fontSize: 12, color: 'var(--text2)', borderTop: '1px solid var(--border)' }}>Lý do thay phiếu: {o.reviseReason}</div>
                )}
              </div>
            )
          })}
        </div>
      )}

      {creating && (
        <CreateSupplierOrderModal
          itemNames={checkedRows.map(r => `${r.item.name} (${r.piCode})`)}
          onClose={() => setCreating(false)}
          onConfirm={async supplierId => {
            await createSupplierOrder(supplierId, checkedRows.map(r => r.item.itemId!), checkedRows.map(r => r.proposalId))
            setChecked(new Set())
            afterOrderChange()
          }}
        />
      )}
      {approving && (
        <BossApproveModal
          itemCount={approving.items.length}
          orderLabel={labelOf(approving)}
          onClose={() => setApproving(null)}
          onConfirm={async file => {
            const url = await uploadDocument(file)
            await approveSupplierOrder(approving.id, url, proposalIdsOf(approving))
            afterOrderChange()
          }}
        />
      )}
      {cancelling && (
        <CancelSupplierOrderModal
          orderLabel={labelOf(cancelling)}
          everSigned={cancelling.revision > 0}
          onClose={() => setCancelling(null)}
          onConfirm={async reason => {
            await cancelSupplierOrder(cancelling.id, reason, proposalIdsOf(cancelling))
            afterOrderChange()
          }}
        />
      )}
      {closingShort && (
        <CloseShortageModal
          orderLabel={labelOf(closingShort)}
          lines={closingShort.items.filter(isShort)}
          onClose={() => setClosingShort(null)}
          onConfirm={async (itemIds, reason) => {
            await closeSupplierOrderShortage(closingShort.id, itemIds, reason, proposalIdsOf(closingShort))
            afterOrderChange()
          }}
        />
      )}
      {revising && (
        <ReviseSupplierOrderModal
          orderLabel={labelOf(revising)}
          onClose={() => setRevising(null)}
          onConfirm={async reason => {
            await reviseSupplierOrder(revising.id, reason, proposalIdsOf(revising))
            afterOrderChange()
          }}
        />
      )}
    </div>
  )
}
