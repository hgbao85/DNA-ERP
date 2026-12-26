'use client'
import MaterialChoiceTags from '../../../components/MaterialChoiceTags'
import { useEffect, useRef, useState } from 'react'
import { ChevronLeft } from 'lucide-react'
import { format } from 'date-fns'
import { useFetch } from '../../../hooks/useFetch'
import { useKeyedFetch } from '../../../hooks/useKeyedFetch'
import { useConfirm } from '../../../hooks/useConfirm'
import * as api from '../../../services/api'
import type { BeWeavingIssuePlanItem } from '../../../services/weaving-issues-api'
import { usePoInfoFloorGate } from '../../../hooks/usePoInfoFloorGate'
import { productionOrderRowKey } from '../../../services/production-invoice-item'
import { errMsg } from '../../../utils/errors'
import { tableWrap, tbl, row, emptyBox, listTh as thStyle, listTd as tdStyle, tableScrollBox, stickyHeaderRow } from '../../../styles/table'
import LoadingState from '../../../components/LoadingState'
import LoadErrorState from '../../../components/LoadErrorState'
import { BossPageHeader } from '../Boss/bossUi'
import EmptyState from '../../../components/EmptyState'
import { buttonStyle } from '../../../components/ui/Button'
import type { Sku } from '../../../types/sku'
import { useIsMobile } from '../../../hooks/useMediaQuery'
import MobileListCards from '../../../components/MobileListCards'
import { useRealtimeRefetch } from '../../../realtime/hooks'
import LenhCode from '../../../components/LenhCode'
import KhungDanDangChuyen from './KhungDanDangChuyen'
import OtherWarehouseLenhNote from './OtherWarehouseLenhNote'

/**
 * Nhập đan = kho thành phẩm nhận mảnh đã đan từ điểm đan gia công bên ngoài. Mỗi dòng ứng với 1
 * (mảnh, điểm đan) — 1 loại mảnh có thể được xuất cho nhiều điểm đan khác nhau, kho thành phẩm cần
 * biết chính xác đang nhận về từ điểm đan nào để xác nhận đúng phần đó. Số lượng nhận cap theo
 * remainingToReceive TỪNG điểm đan riêng (BE không cộng dồn qua các điểm khác - xem
 * WeavingIssuesService.receive). Đồng bộ trực tiếp với "Theo dõi xuất đan" (KhoXuatDanPage).
 */
export default function KhoNhapDanPage({ readOnly = false, filterExportOrderId, warehouseScope }: { readOnly?: boolean; filterExportOrderId?: string; warehouseScope?: string | null } = {}) {
  // Điện thoại: danh sách PI/PO dạng thẻ (MobileListCards) thay bảng 4-5 cột chiều rộng cố định.
  const isMobile = useIsMobile()
  const { data: skus = [], isLoading, error: skusError, refetch: refetchSkus } = useFetch(() => api.getSkus(), [])

  const [selectedPf, setSelectedPf] = useState<Sku | null>(null)
  // 26/12/2026: chờ số của đúng SKU đang mở; tải lỗi thì báo lỗi, không kết luận "chưa có mảnh nào".
  const { data: planData, isLoading: planLoading, error: planError, refetch } = useKeyedFetch<BeWeavingIssuePlanItem[]>(
    selectedPf ? productionOrderRowKey(selectedPf) : null,
    () => api.getWeavingIssuePlan(selectedPf!, { forReceive: true }),
  )
  const plan = (planData ?? []).filter(piece => piece.allocations.length > 0)
  // SKU mới/đổi từ phòng khác, hoặc có ai khác vừa xuất/nhập đan - tự tải lại NGẦM (2026-10-17),
  // banner cũ chỉ hiện ở màn DANH SÁCH (xem đồng bộ với KhoXuatDanPage).
  useRealtimeRefetch(['skus', 'weaving-issues'], () => { void refetchSkus(); void refetch() })

  // QLSX phải bấm "Bắt đầu" cho ÍT NHẤT 1 SKU trong PI trước khi kho được nhập đan cho BẤT KỲ SKU
  // nào cùng PI đó (2026-08-31) - cùng quy tắc/gate ở KhoXuatDanPage/WeavingIssuesService.
  const { poInfoFor, activePiIds, orderRows } = usePoInfoFloorGate()
  // Lọc đúng instance kho thành phẩm (2026-09-05) - xem comment cùng tên ở KhoChuyenKiemPage.tsx.
  const inWarehouseScope = (p: Sku): boolean => {
    if (!warehouseScope) return true
    const wc = poInfoFor(p)?.warehouseCode
    if (!wc) return true
    return wc === warehouseScope
  }
  // Q6 câu 2a (nghiệp vụ 26/11/2026): SKU đã huỷ mà điểm đan còn giữ khung vẫn hiện để nhận về (khung thành tồn khung đan kho
  // thành phẩm, lệnh sau cùng mảnh + màu dây tự lấy). SKU đã huỷ không còn gì ở điểm đan thì ẩn.
  const { data: cancelledPending, refetch: refetchCancelled } = useFetch(() => api.getCancelledPendingWeavingReceipt(), [])
  useRealtimeRefetch(['weaving-issues', 'production-orders'], () => { void refetchCancelled() })
  const pendingCancelled = new Set((cancelledPending ?? []).map(r => r.productionOrderId))
  const isCancelled = (p: Sku) => p.productionOrderStatus === 'CANCELLED'
  const beforeScope = orderRows(skus as Sku[]).filter(p =>
    p.status !== 'DRAFT' &&
    (filterExportOrderId === undefined || p.exportOrderId === filterExportOrderId) &&
    (isCancelled(p)
      ? pendingCancelled.has(p.productionOrderId ?? '')
      : activePiIds.has(poInfoFor(p)?.productionInvoiceId ?? '')),
  )
  const active = beforeScope.filter(inWarehouseScope)
  // Lệnh bị ẩn vì thuộc kho TP khác - màn ghi rõ (Quản lý báo 05/12/2026).
  const otherWarehouseRows = beforeScope.map(p => ({ productionInvoiceId: poInfoFor(p)?.productionInvoiceId, warehouseCode: poInfoFor(p)?.warehouseCode }))
  const cancelledTag = (p: Sku) => isCancelled(p)
    ? <span style={{ marginLeft: 6, fontSize: 11, fontWeight: 700, padding: '1px 6px', borderRadius: 4, background: 'var(--bg-fee2e2)', color: 'var(--fg-b91c1c)' }}>SKU đã huỷ - nhận về vào tồn</span>
    : null

  const autoSelectedRef = useRef(false)
  useEffect(() => {
    if (!autoSelectedRef.current && filterExportOrderId !== undefined && active.length > 0) {
      setSelectedPf(active[0])
      autoSelectedRef.current = true
    }
  }, [active, filterExportOrderId])

  const [qty, setQty]   = useState<Record<string, string>>({})
  const [busy, setBusy] = useState<string | null>(null)
  const [msgs, setMsgs] = useState<Record<string, string>>({})
  const { ask, confirmModal } = useConfirm()

  const rowKey = (pieceId: string, weavingPointId: string) => `${pieceId}::${weavingPointId}`

  const handleNhap = (piece: BeWeavingIssuePlanItem, weavingPointId: string, weavingPointLabel: string, max: number) => {
    const key = rowKey(piece.pieceId, weavingPointId)
    const q = Number(qty[key])
    if (!q || q <= 0 || q > max) { setMsgs(p => ({ ...p, [key]: q > max ? `Vượt quá còn phải nhận (tối đa ${max})` : 'Nhập số lớn hơn 0' })); return }
    ask(
      { message: selectedPf && isCancelled(selectedPf)
        ? `Xác nhận đã nhận ${q} "${piece.pieceName}" từ ${weavingPointLabel}? SKU này đã huỷ - khung vào tồn khung đan kho thành phẩm, lệnh sau cùng mảnh + màu dây tự lấy.`
        : `Xác nhận đã nhận ${q} "${piece.pieceName}" từ ${weavingPointLabel}? Số này dùng để đối chiếu với điểm đan, tồn kho thành phẩm chưa thay đổi.` },
      async () => {
        if (!selectedPf) return
        setBusy(key)
        setMsgs(p => ({ ...p, [key]: '' }))
        try {
          await api.receiveWeaving(selectedPf, { pieceId: piece.pieceId, weavingPointId, qty: q })
          setQty(p => ({ ...p, [key]: '' }))
          await refetch()
        } catch (e) {
          setMsgs(p => ({ ...p, [key]: errMsg(e, 'Không thể xác nhận nhập đan') }))
        } finally {
          setBusy(null)
        }
      }
    )
  }

  // ── Detail view ───────────────────────────────────────────────────────────────
  if (selectedPf) {
    return (
      <div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 20, flexWrap: 'wrap' }}>
          <button
            onClick={() => setSelectedPf(null)}
            style={{ flexShrink: 0, whiteSpace: 'nowrap', display: 'inline-flex', alignItems: 'center', gap: 5, padding: '6px 12px', fontSize: 13, border: '1px solid var(--border)', borderRadius: 8, background: 'var(--surface2)', color: 'var(--text)', cursor: 'pointer' }}
          >
            <ChevronLeft size={15} /> Quay lại
          </button>
          <div>
            <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>
              {selectedPf.mfgProduct?.factoryCode}
              {selectedPf.mfgProduct?.name && (
                <span style={{ fontWeight: 400, color: 'var(--text2)', marginLeft: 6 }}>— {selectedPf.mfgProduct.name}</span>
              )}
              <span style={{ marginLeft: 8 }}><MaterialChoiceTags wire={selectedPf.wireMaterial} cushion={selectedPf.cushionMaterial} /></span>
              {cancelledTag(selectedPf)}
            </h2>
            <div style={{ fontSize: 13, color: 'var(--text3)', marginTop: 2 }}>
              PO: {poInfoFor(selectedPf)?.poCode ?? '—'} · Lệnh: <LenhCode piCode={poInfoFor(selectedPf)?.piCode} fallback="Chưa gắn đơn hàng" />
            </div>
          </div>
        </div>

        {planLoading ? <LoadingState /> : planError ? <LoadErrorState error={planError} onRetry={refetch} /> : plan.length === 0 ? (
          <div style={emptyBox}>Chưa có mảnh nào được xuất đan cho SKU này</div>
        ) : (
          <div style={{ ...tableWrap, ...tableScrollBox }}>
            <table style={{ ...tbl, tableLayout: 'auto' }}>
              <thead>
                <tr style={{ ...stickyHeaderRow, textAlign: 'left' }}>
                  <th style={thStyle}>Mảnh</th>
                  <th style={thStyle}>Điểm đan</th>
                  <th style={{ ...thStyle, textAlign: 'right' }}>Đã xuất</th>
                  <th style={{ ...thStyle, textAlign: 'right' }}>Đã nhận</th>
                  <th style={{ ...thStyle, textAlign: 'right' }}>Còn phải nhận</th>
                  {!readOnly && <th style={thStyle}>Nhận</th>}
                </tr>
              </thead>
              <tbody>
                {plan.flatMap(piece => piece.allocations.map(a => {
                  const key = rowKey(piece.pieceId, a.weavingPointId)
                  const label = a.weavingPointName ?? a.weavingPointCode
                  const done = a.remainingToReceive <= 0
                  return (
                    <tr key={key} style={{ borderTop: '1px solid var(--border)' }}>
                      <td style={{ ...tdStyle, fontWeight: 500 }}>{piece.pieceName}</td>
                      <td style={{ ...tdStyle, color: 'var(--text3)' }}>{label}</td>
                      <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 600, color: 'var(--fg-d97706)' }}>{a.issuedQty}</td>
                      <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 600, color: done ? 'var(--fg-16a34a)' : 'var(--text)' }}>{a.receivedQty}</td>
                      <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 600, color: done ? 'var(--text3)' : 'var(--fg-d97706)' }}>{a.remainingToReceive}</td>
                      {!readOnly && (
                        <td style={tdStyle}>
                          {done ? (
                            <span style={{ fontSize: 12, color: 'var(--text3)' }}>Đã nhận đủ</span>
                          ) : (
                            <div>
                              <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                                <input
                                  type="number" min={1} max={a.remainingToReceive}
                                  value={qty[key] ?? ''}
                                  onChange={e => {
                                    setQty(p => ({ ...p, [key]: e.target.value }))
                                    // Sửa lại số thì bỏ dòng đỏ cũ (Quản lý báo 05/12: sửa 25 → 24 vẫn còn "Số lượng không hợp lệ").
                                    setMsgs(p => (p[key] ? { ...p, [key]: '' } : p))
                                  }}
                                  placeholder="SL"
                                  style={{ width: 60, padding: '4px 8px', border: '1px solid var(--border)', borderRadius: 6, fontSize: 13, textAlign: 'right', background: 'var(--surface)', color: 'var(--text)' }}
                                />
                                <button
                                  onClick={() => handleNhap(piece, a.weavingPointId, label, a.remainingToReceive)}
                                  disabled={busy === key}
                                  style={buttonStyle('primary', 'sm', busy === key)}
                                >
                                  {busy === key ? '...' : 'Nhận'}
                                </button>
                                {/* Báo lỗi nằm ngang hàng sau nút Nhận (IT 05/12) - không đẩy dòng cao lên. */}
                                {msgs[key] && <span style={{ fontSize: 12, lineHeight: 1.3, color: 'var(--fg-dc2626)', maxWidth: 220 }}>{msgs[key]}</span>}
                              </div>
                            </div>
                          )}
                        </td>
                      )}
                    </tr>
                  )
                }))}
              </tbody>
            </table>
          </div>
        )}
        {!readOnly && confirmModal}
      </div>
    )
  }

  // ── List view ─────────────────────────────────────────────────────────────────
  return (
    <div>
      <BossPageHeader title="Theo dõi nhập đan" subtitle="Nhấn vào dòng để xem chi tiết và xác nhận nhận hàng đan từ điểm đan" />
      <KhungDanDangChuyen />
      <OtherWarehouseLenhNote scope={warehouseScope} rows={otherWarehouseRows} />

      {isLoading ? <LoadingState /> : skusError ? <LoadErrorState error={skusError} onRetry={refetchSkus} /> : isMobile ? (
        <MobileListCards emptyText="Không có lệnh nào" metaInline items={active.map(pf => ({ key: productionOrderRowKey(pf), onClick: () => setSelectedPf(pf), title: <><b>{pf.mfgProduct?.factoryCode}</b>{pf.mfgProduct?.name && pf.mfgProduct.name !== pf.mfgProduct.factoryCode && <span style={{ color: 'var(--text2)' }}> — {pf.mfgProduct.name}</span>} <MaterialChoiceTags wire={pf.wireMaterial} cushion={pf.cushionMaterial} />{cancelledTag(pf)}</>, meta: [{ label: 'PO', value: poInfoFor(pf)?.poCode ?? '—' }, { label: 'Lệnh', value: <LenhCode piCode={poInfoFor(pf)?.piCode} fallback="Chưa gắn đơn hàng" /> }, { label: 'Hạn giao', value: poInfoFor(pf)?.deliveryDate ? format(new Date(poInfoFor(pf)!.deliveryDate!), 'dd/MM/yyyy') : '—' }] }))} />
      ) : active.length === 0 ? (
        <EmptyState message="Không có lệnh nào" />
      ) : (
        <div style={{ ...tableWrap, ...tableScrollBox }}>
          <table style={tbl}>
            <colgroup>
              <col style={{ width: 170 }} />
              <col style={{ width: 130 }} />
              <col />
              <col style={{ width: 130 }} />
            </colgroup>
            <thead>
              <tr style={{ ...stickyHeaderRow, textAlign: 'left' }}>
                <th style={thStyle}>PO</th>
                <th style={thStyle}>Lệnh</th>
                <th style={thStyle}>SKU</th>
                <th style={thStyle}>Hạn giao</th>
              </tr>
            </thead>
            <tbody>
              {active.map(pf => (
                <tr key={productionOrderRowKey(pf)} onClick={() => setSelectedPf(pf)} style={row}>
                  <td style={{ ...tdStyle, color: 'var(--text2)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {poInfoFor(pf)?.poCode ?? '—'}
                  </td>
                  <td style={{ ...tdStyle, fontWeight: 600, color: 'var(--text2)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    <LenhCode piCode={poInfoFor(pf)?.piCode} fallback="Chưa gắn đơn hàng" />
                  </td>
                  <td style={{ ...tdStyle, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    <span style={{ fontWeight: 600 }}>{pf.mfgProduct?.factoryCode}</span>
                    {pf.mfgProduct?.name && pf.mfgProduct.name !== pf.mfgProduct.factoryCode && (
                      <><span style={{ color: 'var(--text3)', margin: '0 4px' }}>—</span>{pf.mfgProduct.name}</>
                    )}
                    <span style={{ marginLeft: 6 }}><MaterialChoiceTags wire={pf.wireMaterial} cushion={pf.cushionMaterial} /></span>
                    {cancelledTag(pf)}
                  </td>
                  <td style={{ ...tdStyle, whiteSpace: 'nowrap', color: 'var(--text2)' }}>
                    {poInfoFor(pf)?.deliveryDate
                      ? format(new Date(poInfoFor(pf)!.deliveryDate!), 'dd/MM/yyyy')
                      : '—'}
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
