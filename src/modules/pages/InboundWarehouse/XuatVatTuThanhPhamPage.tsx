'use client'

/**
 * Xuất kho Sắt La (→ Pat) / Thanh nhôm (→ chân nhôm) cho Phôi — thêm 2026-09-04.
 *
 * Mirror XuatVatTuTieuHaoPage.tsx (KHÔNG mirror XuatSatPage.tsx): xuất TỰ DO theo định mức
 * PieceMaterialYield, KHÔNG cần qua bước đề xuất/duyệt phương án cắt như Sắt (Sắt La/thanh nhôm
 * không có bài toán tối ưu cắt cần solver giải). Chỉ nhập SỐ LƯỢNG (không có "chiều dài" như
 * SteelIssue.barLengthMm - quy cách material là cố định, không đổi mỗi đợt).
 *
 * Cùng pattern master-detail: chọn SKU/PO trước (BE chỉ có plan THEO 1 productionOrderId, không có
 * "toàn PI cần gì" gộp sẵn như Sắt). Bấm "Xuất" → tạo đợt ISSUED → hiện ngay bên "Xác nhận nhận
 * sắt" (XacNhanNhanSatPage) để Phôi xác nhận đã nhận - phải nhận xong Phôi mới báo sản lượng được
 * (ProductionBatchesService.assertMaterialYieldReceived()).
 */

import MaterialChoiceTags from '../../../components/MaterialChoiceTags'
import { useState } from 'react'
import { ChevronLeft, ChevronRight, Check } from 'lucide-react'
import { format } from 'date-fns'
import { useFetch } from '../../../hooks/useFetch'
import { useKeyedFetch } from '../../../hooks/useKeyedFetch'
import * as api from '../../../services/api'
import type { BeMaterialYieldIssuePlanItem } from '../../../services/material-yield-issues-api'
import { usePoInfoFloorGate } from '../../../hooks/usePoInfoFloorGate'
import { productionOrderRowKey, resolveProductionOrderId } from '../../../services/production-invoice-item'
import { useIssueSlipCart } from './IssueSlipCart'
import { errMsg } from '../../../utils/errors'
import { backBtn } from '../../../styles/buttons'
import { tableWrap, tbl, row, emptyBox, listTh as thStyle, listTd as tdStyle, tableScrollBox, stickyHeaderRow } from '../../../styles/table'
import LoadingState from '../../../components/LoadingState'
import LoadErrorState from '../../../components/LoadErrorState'
import type { Sku } from '../../../types/sku'
import { useIsMobile } from '../../../hooks/useMediaQuery'
import MobileListCards from '../../../components/MobileListCards'
import { pageSubtitle } from '../../../styles/typography'
import ChanNhomXuatSection from './ChanNhomXuatSection'
import { Segmented } from '../Boss/bossUi'
import { buttonStyle } from '../../../components/ui/Button'
import { useRealtimeRefetch } from '../../../realtime/hooks'
import LenhCode from '../../../components/LenhCode'

const th: React.CSSProperties = { padding: '10px 14px', fontSize: 12, fontWeight: 600, color: 'var(--text2)', textAlign: 'left', whiteSpace: 'nowrap' }
const thR: React.CSSProperties = { ...th, textAlign: 'right' }
const td: React.CSSProperties = { padding: '9px 14px', fontSize: 13, verticalAlign: 'middle' }
const tdR: React.CSSProperties = { ...td, textAlign: 'right' }
const card: React.CSSProperties = { background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, overflow: 'hidden' }

export default function XuatVatTuThanhPhamPage() {
  // Theo mảnh (cũ, PieceMaterialYield) vs KHÔNG gắn mảnh (MaterialYieldRecipe, vd chân nhôm,
  // 2026-10-01) - 2 model dữ liệu khác hẳn nhau (theo SKU/PO vs theo cả PI), tách hẳn component
  // (ChanNhomXuatSection.tsx) thay vì cố nhét chung 1 luồng state.
  const [mode, setMode] = useState<'manh' | 'chan-nhom'>('manh')

  // Điện thoại: danh sách PI/PO dạng thẻ (MobileListCards) thay bảng 4-5 cột chiều rộng cố định.
  const isMobile = useIsMobile()
  const { data: skus = [], isLoading, error: skusError, refetch: refetchSkus } = useFetch(() => api.getSkus(), [])
  // SKU mới/đổi từ phòng khác: tự tải lại NGẦM (2026-10-17) - banner cũ chỉ hiện ở màn DANH SÁCH.
  useRealtimeRefetch(['skus'], () => { void refetchSkus() })
  const { poInfoFor, activePiIds, orderRows } = usePoInfoFloorGate()
  const active = orderRows(skus as Sku[]).filter(p => p.status !== 'DRAFT' && p.productionOrderStatus !== 'CANCELLED' && activePiIds.has(poInfoFor(p)?.productionInvoiceId ?? ''))

  const [selectedPf, setSelectedPf] = useState<Sku | null>(null)
  // 26/12/2026: chờ số của đúng SKU đang mở; tải lỗi thì báo lỗi, không kết luận "BOM chưa khai".
  const { data: planData, isLoading: planLoading, error: planError, refetch } = useKeyedFetch<BeMaterialYieldIssuePlanItem[]>(
    selectedPf ? productionOrderRowKey(selectedPf) : null,
    () => api.getMaterialYieldIssuePlan(selectedPf!),
  )
  const plan = planData ?? []

  const [qty, setQty] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState<string | null>(null)
  const [msgs, setMsgs] = useState<Record<string, string>>({})
  const cart = useIssueSlipCart()

  // 09/11/2026: không xuất thẳng nữa - thêm vào "Phiếu đang lập", tạo phiếu XK ở tab "Phiếu xuất", ký, tải ảnh rồi mới xác nhận
  // xuất (lúc đó mới trừ tồn), cùng cách xuất sắt / vật tư hàn, sơn.
  const xuat = async (d: BeMaterialYieldIssuePlanItem) => {
    const n = Math.max(0, Math.min(d.remainingToIssue, Math.floor(Number(qty[d.materialId] ?? d.remainingToIssue) || 0)))
    if (n <= 0 || !selectedPf) return
    setBusy(d.materialId)
    setMsgs(p => ({ ...p, [d.materialId]: '' }))
    try {
      const orderId = await resolveProductionOrderId(selectedPf)
      if (!orderId) throw new Error('SKU chưa có Lệnh sản xuất (chưa được Sếp duyệt) — chưa thể xuất vật tư')
      cart.add({
        kind: 'MATERIAL_YIELD', materialId: d.materialId, productionOrderId: orderId, qty: n,
        materialName: `${d.materialName} (${d.materialCode})`, unit: d.unit ?? '',
        lenhLabel: poInfoFor(selectedPf)?.piCode ?? selectedPf.mfgProduct?.factoryCode ?? '',
      })
      setQty(q => { const { [d.materialId]: _, ...rest } = q; return rest })
      setMsgs(p => ({ ...p, [d.materialId]: `Đã thêm ${n} vào phiếu đang lập - sang tab "Phiếu xuất" để tạo phiếu.` }))
    } catch (e) {
      setMsgs(p => ({ ...p, [d.materialId]: errMsg(e, 'Không thể xuất vật tư') }))
    } finally {
      setBusy(null)
    }
  }

  const modeToggle = (
    <div style={{ marginBottom: 16 }}>
      <Segmented
        ariaLabel="Loại vật tư thành phẩm"
        items={[{ key: 'manh', label: 'Theo mảnh' }, { key: 'chan-nhom', label: 'Không gắn mảnh (chân nhôm)' }]}
        value={mode}
        onChange={setMode}
      />
    </div>
  )

  if (mode === 'chan-nhom') {
    return (
      <div>
        {modeToggle}
        <ChanNhomXuatSection />
      </div>
    )
  }

  // ── Detail view ───────────────────────────────────────────────────────────────
  if (selectedPf) {
    return (
      <div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16, flexWrap: 'wrap' }}>
          <button onClick={() => setSelectedPf(null)} style={backBtn}>
            <ChevronLeft size={15} /> Quay lại
          </button>
          <div>
            <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>
              {selectedPf.mfgProduct?.factoryCode}
              {selectedPf.mfgProduct?.name && selectedPf.mfgProduct.name !== selectedPf.mfgProduct.factoryCode && (
                <span style={{ fontWeight: 400, color: 'var(--text2)', marginLeft: 6 }}>— {selectedPf.mfgProduct.name}</span>
              )}
              <span style={{ marginLeft: 8 }}><MaterialChoiceTags wire={selectedPf.wireMaterial} cushion={selectedPf.cushionMaterial} /></span>
            </h2>
            <div style={{ fontSize: 13, color: 'var(--text2)', marginTop: 2 }}>
              PO: {poInfoFor(selectedPf)?.poCode ?? 'Chưa gắn đơn hàng'}
              {poInfoFor(selectedPf)?.piCode && <> · Lệnh: <LenhCode piCode={poInfoFor(selectedPf)!.piCode} /></>}
            </div>
          </div>
        </div>
        <details style={{ margin: '0 0 16px' }}>
          <summary style={{ cursor: 'pointer', fontWeight: 600, fontSize: 12, color: 'var(--text2)' }}>Cách làm</summary>
          <div style={{ color: 'var(--text2)', fontSize: 13, maxWidth: 720, marginTop: 6 }}>
            Xuất Sắt La (Pat) / Thanh nhôm (chân nhôm) theo lệnh sản xuất. Bấm “Thêm vào phiếu” → tạo phiếu xuất ở tab Phiếu xuất → ký, tải ảnh, xác nhận xuất → coi như Phôi đã nhận đủ (người ký nhận chịu trách nhiệm nếu thiếu).
          </div>
        </details>

        {planLoading ? <LoadingState /> : planError ? (
          <LoadErrorState error={planError} onRetry={refetch} />
        ) : plan.length === 0 ? (
          <div style={emptyBox}>
            {poInfoFor(selectedPf)
              ? 'SKU này đã có lệnh sản xuất (PO/lệnh ở trên) nhưng BOM chưa khai định mức vật tư thành phẩm (PieceMaterialYield) — báo KHSX bổ sung định mức cho sản phẩm này trước khi xuất được.'
              : 'SKU này chưa được Sếp duyệt lệnh sản xuất — chưa có gì để xuất.'}
          </div>
        ) : (
          <div style={{ ...card, overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 760 }}>
              <thead>
                <tr style={{ background: 'var(--surface2)' }}>
                  <th style={th}>Vật tư</th>
                  <th style={thR}>Cần</th>
                  <th style={thR}>Đã xuất</th>
                  <th style={thR}>Còn phải xuất</th>
                  <th style={{ ...th, textAlign: 'center', width: 220 }}>Xuất</th>
                </tr>
              </thead>
              <tbody>
                {plan.map(d => {
                  const du = d.remainingToIssue <= 0
                  // Rà soát 18/12/2026: phần còn lại có thể đang nằm trên phiếu chờ ký (BE đã trừ) - chưa phải "đã xuất đủ".
                  const pending = d.pendingSlipQty ?? 0
                  return (
                    <tr key={d.materialId} style={{ borderTop: '1px solid var(--border)' }}>
                      <td style={{ ...td, fontWeight: 600 }}>
                        {d.materialName} <span style={{ color: 'var(--text3)', fontWeight: 400 }}>({d.materialCode})</span>
                      </td>
                      <td style={tdR}>{d.requiredQty.toLocaleString('vi-VN')}</td>
                      <td style={{ ...tdR, color: 'var(--text3)' }}>{d.issuedQty.toLocaleString('vi-VN')}</td>
                      <td style={{ ...tdR, fontWeight: 700, color: du ? 'var(--green)' : 'var(--fg-dc2626)' }}>
                        {Math.max(0, d.remainingToIssue).toLocaleString('vi-VN')}
                        {pending > 0 && <div style={{ fontSize: 11, fontWeight: 500, color: 'var(--fg-d97706)' }}>{pending.toLocaleString('vi-VN')} chờ ký</div>}
                        {d.remainingToIssue < 0 && pending > 0 && (
                          <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--fg-dc2626)' }}>
                            Phiếu chờ ký vượt {(-d.remainingToIssue).toLocaleString('vi-VN')} so với định mức - huỷ bớt phiếu
                          </div>
                        )}
                      </td>
                      <td style={{ ...td, textAlign: 'center' }}>
                        {du && pending > 0 ? (
                          <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--fg-d97706)' }}>
                            đã lập phiếu, chờ ký
                          </span>
                        ) : du ? (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12, fontWeight: 700, color: 'var(--fg-16a34a)' }}>
                            <Check size={14} /> đã xuất đủ
                          </span>
                        ) : (
                          <div>
                            <div style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
                              <input type="number" min={1} step={1} inputMode="numeric" max={d.remainingToIssue}
                                value={qty[d.materialId] ?? String(d.remainingToIssue)}
                                onChange={e => {
                                  const raw = e.target.value
                                  if (raw === '') { setQty(q => ({ ...q, [d.materialId]: '' })); return }
                                  const v = Math.max(0, Math.min(d.remainingToIssue, Math.floor(Number(raw) || 0)))
                                  setQty(q => ({ ...q, [d.materialId]: String(v) }))
                                }}
                                style={{ width: 70, padding: '4px 8px', border: '1px solid var(--border)', borderRadius: 6, fontSize: 13, textAlign: 'right', background: 'var(--surface)', color: 'var(--text)' }} />
                              <button onClick={() => xuat(d)} disabled={busy === d.materialId}
                                style={buttonStyle('primary', 'sm', busy === d.materialId)}>
                                {busy === d.materialId ? '...' : 'Thêm vào phiếu'}
                              </button>
                            </div>
                            {msgs[d.materialId] && <div style={{ marginTop: 4, fontSize: 11, color: 'var(--fg-dc2626)' }}>{msgs[d.materialId]}</div>}
                          </div>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    )
  }

  // ── List view ─────────────────────────────────────────────────────────────────
  return (
    <div>
      {modeToggle}
      <div style={{ ...pageSubtitle, marginBottom: 'var(--space-5)' }}>
        Xuất Sắt La (Pat) cho Phôi theo lệnh sản xuất.
      </div>

      {isLoading ? <LoadingState /> : skusError ? <LoadErrorState error={skusError} onRetry={refetchSkus} /> : isMobile ? (
        <MobileListCards emptyText="Không có PO nào" metaInline items={active.map(pf => ({ key: productionOrderRowKey(pf), onClick: () => setSelectedPf(pf), title: <><b>{pf.mfgProduct?.factoryCode}</b>{pf.mfgProduct?.name && pf.mfgProduct.name !== pf.mfgProduct.factoryCode && <span style={{ color: 'var(--text2)' }}> — {pf.mfgProduct.name}</span>} <MaterialChoiceTags wire={pf.wireMaterial} cushion={pf.cushionMaterial} /></>, meta: [{ label: 'PO', value: poInfoFor(pf)?.poCode ?? 'Chưa gắn đơn hàng' }, { label: 'Lệnh', value: <LenhCode piCode={poInfoFor(pf)?.piCode} /> }, { label: 'Hạn giao', value: poInfoFor(pf)?.deliveryDate ? format(new Date(poInfoFor(pf)!.deliveryDate!), 'dd/MM/yyyy') : '—' }] }))} />
      ) : (
        <div style={{ ...tableWrap, ...tableScrollBox }}>
          <table style={tbl}>
            <colgroup>
              <col style={{ width: 170 }} />
              <col style={{ width: 110 }} />
              <col />
              <col style={{ width: 130 }} />
              <col style={{ width: 36 }} />
            </colgroup>
            <thead>
              <tr style={{ ...stickyHeaderRow, textAlign: 'left' }}>
                <th style={thStyle}>PO</th>
                <th style={thStyle}>Lệnh</th>
                <th style={thStyle}>SKU</th>
                <th style={thStyle}>Hạn giao</th>
                <th aria-hidden style={thStyle} />
              </tr>
            </thead>
            <tbody>
              {active.map(pf => {
                const poInfo = poInfoFor(pf)
                return (
                  <tr key={productionOrderRowKey(pf)} onClick={() => setSelectedPf(pf)} style={row}
                    onMouseEnter={e => { e.currentTarget.style.background = 'var(--surface2)' }} onMouseLeave={e => { e.currentTarget.style.background = '' }}>
                    <td style={{ ...tdStyle, fontWeight: 600, color: 'var(--text2)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {poInfo?.poCode ?? 'Chưa gắn đơn hàng'}
                    </td>
                    <td style={{ ...tdStyle, color: 'var(--text2)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      <LenhCode piCode={poInfo?.piCode} />
                    </td>
                    <td style={{ ...tdStyle, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      <span style={{ fontWeight: 600 }}>{pf.mfgProduct?.factoryCode}</span>
                      {pf.mfgProduct?.name && pf.mfgProduct.name !== pf.mfgProduct.factoryCode && (
                        <><span style={{ color: 'var(--text3)', margin: '0 4px' }}>—</span>{pf.mfgProduct.name}</>
                      )}
                    <span style={{ marginLeft: 6 }}><MaterialChoiceTags wire={pf.wireMaterial} cushion={pf.cushionMaterial} /></span>
                    </td>
                    <td style={{ ...tdStyle, whiteSpace: 'nowrap', color: 'var(--text2)' }}>
                      {poInfo?.deliveryDate ? format(new Date(poInfo.deliveryDate), 'dd/MM/yyyy') : '—'}
                    </td>
                    <td style={{ ...tdStyle, textAlign: 'right' }}><ChevronRight size={16} color="var(--text3)" /></td>
                  </tr>
                )
              })}
              {active.length === 0 && (
                <tr><td colSpan={5} style={{ padding: 32, textAlign: 'center', color: 'var(--text3)' }}><div className="table-empty-msg">Không có PO nào</div></td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
