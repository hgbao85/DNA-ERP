'use client'

/**
 * Xuất sắt cho Phôi (kho Phôi Sơn Hàn) — mục sidebar dưới "Xuất kho".
 *
 * B4 Đợt 3d (2026-08-19, changelog 2026-08-18-xuat-sat-po-pi-vat-tu.md mục 2) — đổi hẳn sang gộp
 * theo CẢ PI: danh sách ngoài liệt kê theo PI (không phải theo SKU như trước), kế hoạch/lịch sử
 * gộp theo loại sắt cho cả PI (không breakdown theo mảnh nữa — Phôi tự phân bổ vật lý theo mảnh
 * nào khi cắt, hệ thống không cần và không thể biết trước "cây này cho mảnh nào" vì SegmentSpec
 * dùng chung toàn hệ thống). Nút Xuất chỉ hỏi (loại sắt, tổng số cây) — không hỏi mảnh/sản phẩm.
 *
 * Khác mock cũ: bỏ hẳn "kế hoạch xuất sắt" tự tính sẵn số cây mục tiêu (planCay) và highlight
 * "chưa đồng bộ" — không có gì tương ứng ở BE (solver chỉ tính tổng cây/vật tư cho CẢ PI, không
 * chia sẵn theo từng mảnh). Cột "Cần" (steel-issue-plan) hiện lấy ĐÚNG số cây + chiều dài mà phương
 * án cắt sắt đã duyệt chốt (CuttingProposalLine, sửa 2026-09-05 — trước đó tính nhầm từ định mức
 * BOM, đơn vị "đoạn" chứ không phải "cây", không khớp số Mua hàng đã mua), thủ kho tự quyết định
 * xuất bao nhiêu cây/chiều dài dựa trên đó — cùng cách đơn giản hoá đã áp cho Sản lượng Hàn/Sơn (bỏ
 * "thanh sắt cấu thành"/"làm tuần tự", xem roadmap M3).
 */

import { focusAttr } from '../../../utils/notificationLink'
import { useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight, Check } from 'lucide-react'
import { useFetch } from '../../../hooks/useFetch'
import { useIssueSlipCart } from './IssueSlipCart'
import * as api from '../../../services/api'
import type { BeSteelIssuePlanItem, BeSteelIssue } from '../../../services/steel-issues-api'
import { hasPlanLengths, planLengthsText, lengthGuard, stockPendingHint, effectiveBarLen, isOddLength, otherStockText, OTHER_STOCK_NOTE } from './steelIssueModel'
import { listProductionOrdersLite } from '../../../services/production-invoice-item'
import { tableWrap, tbl, row, emptyBox, listTh as thStyle, listTd as tdStyle, tableScrollBox, stickyHeaderRow } from '../../../styles/table'
import LoadingState from '../../../components/LoadingState'
import LoadErrorState from '../../../components/LoadErrorState'
import type { Sku } from '../../../types/sku'
import { useIsMobile } from '../../../hooks/useMediaQuery'
import MobileListCards from '../../../components/MobileListCards'
import { pageSubtitle } from '../../../styles/typography'
import { buttonStyle } from '../../../components/ui/Button'
import { BossPageHeader } from '../Boss/bossUi'
import { useRealtimeRefetch } from '../../../realtime/hooks'
import LenhCode from '../../../components/LenhCode'
import SatTraVeChoXacNhan from './SatTraVeChoXacNhan'
import { getProductionInvoice } from '../../../services/production-invoices-api'
import { CutReimportNotice } from '../ProductionPlan/CutReimportNotice'

const ACCENT = 'var(--module-accent, var(--blue))'

interface PiGroup {
  productionInvoiceId: string
  piCode: string
  /** Mọi mã đơn hàng Sales trong PI (PI gộp có nhiều) - rỗng nếu lệnh không gắn đơn hàng. */
  poCodes: string[]
  /** 1 dòng / lệnh sản xuất ("GHE-J55 ×12") - 2 lệnh CÙNG sản phẩm vẫn là 2 dòng. */
  products: string[]
  /** Có ít nhất 1 lệnh QLSX đã bấm "Bắt đầu". */
  active: boolean
}

export default function XuatSatPage({ embedded = false }: { embedded?: boolean } = {}) {
  // Điện thoại: danh sách PI/PO dạng thẻ (MobileListCards) thay bảng 4-5 cột chiều rộng cố định.
  const isMobile = useIsMobile()
  // Sku chỉ còn dùng để tra mã xưởng (factoryCode) theo mfgProductId.
  const { data: skus = [], isLoading: skusLoading, error: skusError, refetch: refetchSkus } = useFetch(() => api.getSkus(), [])
  // Gom PI THẲNG từ lệnh sản xuất (2026-10-09) - trước gom qua Sku + lookupProductionOrderInfo khoá
  // (PI, mfgProduct)/mfgProduct: 2 lệnh cùng sản phẩm trong 1 PI gộp (vd 2 đơn Ghế J55) dồn thành 1
  // (đầu trang chỉ ghi 1 đơn), và Sku chưa gắn PI rơi về lệnh ĐẦU TIÊN của sản phẩm đó ở bất kỳ PI nào.
  const { data: orders, isLoading: ordersLoading, error: ordersError, refetch: refetchOrders } = useFetch(() => listProductionOrdersLite(), [])
  const isLoading = skusLoading || ordersLoading
  const listError = skusError ?? ordersError

  const codeByProduct = new Map(((skus ?? []) as Sku[]).map(pf => [String(pf.mfgProductId), pf.mfgProduct?.factoryCode]))
  const groupMap = new Map<string, PiGroup>()
  for (const o of orders ?? []) {
    // 26/12/2026: SKU đã huỷ không ghi vào lệnh nữa (lệnh huỷ hết SKU thì không còn gì để xuất).
    if (o.status === 'CANCELLED') continue
    let g = groupMap.get(o.productionInvoiceId)
    if (!g) {
      g = { productionInvoiceId: o.productionInvoiceId, piCode: o.piCode, poCodes: [], products: [], active: false }
      groupMap.set(o.productionInvoiceId, g)
    }
    if (o.salesOrderCode && !g.poCodes.includes(o.salesOrderCode)) g.poCodes.push(o.salesOrderCode)
    g.products.push(`${codeByProduct.get(String(o.mfgProductId)) ?? `SP #${o.mfgProductId}`} ×${o.quantity}`)
    if (o.floorStage === 'ACTIVE') g.active = true
  }
  // QLSX phải bấm "Bắt đầu" cho ÍT NHẤT 1 SKU trong PI trước khi kho được xuất sắt (2026-08-31) -
  // ẩn hẳn khỏi danh sách, không chỉ để trống tay khi bấm vào (backend cũng chặn cứng ở
  // SteelIssuesService.create(), đây chỉ là lớp UI khớp theo). Không bắt buộc CHÍNH SKU nào trong
  // PI phải ACTIVE, chỉ cần ít nhất 1 - PI cắt sắt chung cho mọi SKU trong đó.
  const piGroups = [...groupMap.values()].filter(g => g.active)
  const poLabel = (g: PiGroup) => g.poCodes.length > 0 ? g.poCodes.join(', ') : 'Không gắn đơn hàng'

  const [selectedPi, setSelectedPi] = useState<PiGroup | null>(null)
  // Gắn kèm PI của lần tải (2026-10-09): useFetch cố ý KHÔNG bật lại isLoading khi đổi deps, nên ngay
  // sau khi chọn PI, planData vẫn là [] của lần tải trước (chưa chọn PI) -> từng hiện nhầm "Chưa có
  // phương án cắt sắt đã duyệt" trong lúc đang tải. Chỉ dùng dữ liệu khi đúng PI đang chọn.
  const selPiId = selectedPi?.productionInvoiceId ?? null
  const { data: planData, error: planError, refetch } = useFetch<{ piId: string | null; items: BeSteelIssuePlanItem[] }>(
    () => (selPiId ? api.getSteelIssuePlan(selPiId).then(items => ({ piId: selPiId, items })) : Promise.resolve({ piId: null, items: [] })),
    [selPiId],
  )
  const planReady = !!selPiId && planData?.piId === selPiId
  const plan = planReady ? planData!.items : []
  const { data: historyData, refetch: refetchHistory } = useFetch<{ piId: string | null; items: BeSteelIssue[] }>(
    () => (selPiId ? api.getSteelIssuesForInvoice(selPiId).then(items => ({ piId: selPiId, items })) : Promise.resolve({ piId: null, items: [] })),
    [selPiId],
  )
  // Realtime: chỉ làm mới LỊCH SỬ xuất (danh sách đã xuất). Không refetch kế hoạch đang chọn để không đổi dòng người dùng đang nhập.
  useRealtimeRefetch(['steel-issues'], () => { void refetchHistory() })
  const history = historyData && historyData.piId === selPiId ? historyData.items : []
  // Kế hoạch tự tải lại NGẦM (2026-10-17, đổi từ banner thủ công) - barLen/barCount đang gõ tách
  // biệt khỏi `plan` (state riêng theo key vật tư), nút "Xuất" không bị ẩn/khoá do dữ liệu tải về -
  // tải ngầm an toàn. Lọc theo PI đang mở - sự kiện STEEL_ISSUE mang kèm `parentId` =
  // productionInvoiceId (xem steel-issues.service.ts publishRealtime()), so trực tiếp. STOCK không
  // có PI để so (tồn kho dùng chung mọi PI cùng vật tư) - coi như luôn liên quan, chỉ khi ĐANG mở 1
  // PI (màn danh sách không có kế hoạch nào để tải lại).
  // Rà soát 19/12/2026: thêm 'issue-slips' - lập / huỷ / xác nhận phiếu XK đổi số cây chờ ký.
  useRealtimeRefetch(['steel-issues', 'stock', 'issue-slips'], () => { void refetch() }, {
    filter: payload => {
      if (!selectedPi) return false
      if (payload.entity === 'STEEL_ISSUE') return payload.parentId === selectedPi.productionInvoiceId
      return true
    },
  })
  // Lệnh đang chờ nhập lại bảng cắt: số cây của kế hoạch sắp đổi. Gắn kèm PI như planData; đọc lỗi thì không hiện gì.
  const { data: markData, refetch: refetchMark } = useFetch(
    () => (selPiId ? getProductionInvoice(selPiId).then(pi => ({ piId: selPiId, cutReimport: pi.cutReimport })) : Promise.resolve(null)),
    [selPiId],
  )
  useRealtimeRefetch(['production-invoices', 'cutting-proposals'], () => { void refetchMark() })
  const cutReimport = selPiId && markData?.piId === selPiId ? markData.cutReimport : null
  // Chiều dài cây mặc định — ưu tiên đúng chiều dài phương án cắt sắt đã chốt cho vật tư này
  // (item.bestStockLengthMm, nay lấy thẳng từ CuttingProposalLine, xem steel-issues-api.ts). Từ 01/12/2026 ô chiều dài
  // khoá theo phương án (chỉ nhập tay với phương án cũ chưa ghi chiều dài). Fallback 6000mm (chuẩn duy nhất đang dùng) khi
  // vật tư không còn phương án hiệu lực (bestStockLengthMm=null, chỉ còn lịch sử đã xuất).
  const DEFAULT_BAR_LENGTH_MM = 6000

  const [barLen, setBarLen] = useState<Record<string, string>>({})
  const [barCount, setBarCount] = useState<Record<string, string>>({})
  const [msgs, setMsgs] = useState<Record<string, string>>({})
  // Đổi lệnh: bỏ chiều dài / số cây / thông báo đã nhập ở lệnh trước (khoá theo vật tư nên sẽ dính sang lệnh khác).
  useEffect(() => { setBarLen({}); setBarCount({}); setMsgs({}) }, [selPiId])
  // Rà soát 19/12 (L4): số liệu tự cập nhật (phiếu chờ ký đổi, hàng về...) thì câu đỏ cũ dưới ô nhập không còn đúng - xoá, giữ câu "Đã thêm".
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { setMsgs(p => Object.fromEntries(Object.entries(p).filter(([, v]) => v.startsWith('Đã thêm')))) }, [planData])
  const cart = useIssueSlipCart()

  // CS2 (nghiệp vụ 20/11/2026): phương án có thể dùng cây lẻ đang có ở kho Phôi (dùng trước) cùng cây chiều dài mua — mỗi
  // chiều dài có số cây riêng. Hiện theo từng chiều dài khi có hơn 1 chiều dài HOẶC có cây lẻ (kể cả loại sắt chỉ cắt cây lẻ);
  // chỉ 1 chiều dài mua thì giữ hiển thị/kiểm tra như cũ.
  const multiLen = (item: BeSteelIssuePlanItem) =>
    (item.lengths?.length ?? 0) > 1 || (item.lengths ?? []).some(e => e.lengthMm !== item.bestStockLengthMm)
  const cartQtyAtLen = (materialId: string, len: number) =>
    cart.lines
      .filter(l => l.kind === 'STEEL' && l.materialId === materialId && l.productionInvoiceId === selPiId && l.barLengthMm === len)
      .reduce((s, l) => s + l.qty, 0)
  const leftAtLen = (item: BeSteelIssuePlanItem, len: number) => {
    const e = item.lengths?.find(x => x.lengthMm === len)
    // Rà soát 19/12/2026: trừ cả cây đang trên phiếu chờ ký.
    return e ? e.requiredBars - e.issuedBars - (e.pendingBars ?? 0) : 0
  }
  // Gợi ý: chiều dài còn phải xuất, cây lẻ trước (khác chiều dài mua), rồi tới cây mua.
  const suggestedBarLen = (item: BeSteelIssuePlanItem) => {
    if (multiLen(item)) {
      const open = (item.lengths ?? []).filter(e => e.requiredBars - e.issuedBars - (e.pendingBars ?? 0) - cartQtyAtLen(item.materialId, e.lengthMm) > 0)
      const pick = open.find(e => e.lengthMm !== item.bestStockLengthMm) ?? open[0]
      if (pick) return pick.lengthMm
      // Đã xuất đủ: vẫn gợi ý 1 chiều dài CÓ trong phương án (loại chỉ cắt cây lẻ không có chiều dài mua để gợi ý).
      if (!item.lengths?.some(e => e.lengthMm === item.bestStockLengthMm)) return item.lengths![0].lengthMm
    }
    return item.bestStockLengthMm ?? DEFAULT_BAR_LENGTH_MM
  }

  const issuedForMaterial = (materialId: string) =>
    history.filter(h => h.materialId === materialId).reduce((s, h) => s + h.barCount, 0)

  // Số cây CÙNG vật tư CÙNG lệnh đang nằm trong "Phiếu đang lập" (bỏ dòng cùng chiều dài `exceptLen` vì thêm lại sẽ thay số).
  const cartQtyOther = (materialId: string, exceptLen?: number) =>
    cart.lines
      .filter(l => l.kind === 'STEEL' && l.materialId === materialId && l.productionInvoiceId === selPiId && l.barLengthMm !== exceptLen)
      .reduce((s, l) => s + l.qty, 0)

  const handleXuat = (item: BeSteelIssuePlanItem) => {
    const key = item.materialId
    const lenRaw = effectiveBarLen(item, barLen[key], suggestedBarLen(item))
    const len = Number(lenRaw)
    const n = Number(barCount[key])
    if (!len || len <= 0) { setMsgs(p => ({ ...p, [key]: 'Nhập chiều dài cây hợp lệ' })); return }
    if (!n || n <= 0) { setMsgs(p => ({ ...p, [key]: 'Nhập số cây hợp lệ' })); return }
    if (!Number.isInteger(n)) { setMsgs(p => ({ ...p, [key]: 'Số cây phải là số nguyên' })); return }
    if (!selectedPi) return
    // Chặn sớm vượt "Còn được xuất" (test tay 09/11 điểm 30) - trước đây tới bước "Xác nhận xuất" máy chủ mới chặn, cả phiếu kẹt.
    // Giỏ gộp theo (vật tư, lệnh, chiều dài): thêm lại cùng chiều dài thì THAY số cũ, nên chỉ cộng các dòng chiều dài khác.
    const inCart = cartQtyOther(item.materialId, len)
    // 01/12/2026: chặn chiều dài ngoài phương án cho MỌI phương án có chiều dài (trước đây phương án 1 chiều dài bị bỏ qua,
    // tới bước lập phiếu XK máy chủ mới báo 400).
    const guard = lengthGuard(item, len)
    if (guard) {
      setMsgs(p => ({ ...p, [key]: guard }))
      return
    }
    if (multiLen(item)) {
      const left = leftAtLen(item, len)
      if (n > left) {
        setMsgs(p => ({ ...p, [key]: `Cây ${len}mm chỉ còn xuất được ${Math.max(0, left)} cây theo phương án cắt` }))
        return
      }
    }
    if (item.remainingToIssue != null && n + inCart > item.remainingToIssue) {
      setMsgs(p => ({ ...p, [key]: `Vượt số còn được xuất (${Math.max(0, item.remainingToIssue ?? 0)} cây)${inCart > 0 ? ` - trong phiếu đang lập đã có ${inCart} cây` : ''}${(item.pendingSlipBars ?? 0) > 0 ? ` - đang có ${item.pendingSlipBars} cây trên phiếu chờ ký (xác nhận hoặc huỷ phiếu đó trước)` : ''}` }))
      return
    }
    // Đợt 6 (YC4): không xuất thẳng nữa - thêm vào "Phiếu đang lập", sang tab "Phiếu xuất" tạo phiếu XK, in, ký, tải ảnh rồi
    // mới xác nhận xuất (lúc đó mới trừ tồn).
    cart.add({
      kind: 'STEEL', materialId: item.materialId, productionInvoiceId: selectedPi.productionInvoiceId, barLengthMm: len, qty: n,
      materialName: item.materialName, unit: 'cây', lenhLabel: selectedPi.piCode,
    })
    // Giữ ô "Dài cây", chỉ xoá "Số cây" (test tay 09/11 điểm 30).
    setBarCount(p => ({ ...p, [key]: '' }))
    setMsgs(p => ({ ...p, [key]: `Đã thêm ${n} cây vào phiếu đang lập - sang tab "Phiếu xuất" để tạo phiếu.` }))
  }

  // ── Detail view ───────────────────────────────────────────────────────────────
  if (selectedPi) {
    return (
      <div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 20, flexWrap: 'wrap' }}>
          <button
            onClick={() => setSelectedPi(null)}
            style={{ flexShrink: 0, whiteSpace: 'nowrap', display: 'inline-flex', alignItems: 'center', gap: 5, padding: '6px 12px', fontSize: 13, border: '1px solid var(--border)', borderRadius: 8, background: 'var(--surface2)', color: 'var(--text)', cursor: 'pointer' }}
          >
            <ChevronLeft size={15} /> Quay lại
          </button>
          <div>
            <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>
              Lệnh: <LenhCode piCode={selectedPi.piCode} />
            </h2>
            <div style={{ fontSize: 13, color: 'var(--text2)', marginTop: 2 }}>
              PO: {poLabel(selectedPi)}
              {' · '}{selectedPi.products.length} lệnh: {selectedPi.products.join(', ')}
            </div>
          </div>
        </div>

        {cutReimport && (
          <div style={{ marginBottom: 12 }}>
            <CutReimportNotice cutReimport={cutReimport} next={plan.length > 0 ? 'Số cây bên dưới theo bảng cắt cũ, sắp đổi. Nên chờ bảng mới rồi mới xuất.' : undefined} />
          </div>
        )}

        {planError ? (
          <div style={{ ...emptyBox, color: 'var(--fg-dc2626)' }}>Lỗi tải kế hoạch xuất sắt: {planError}</div>
        ) : !planReady ? <LoadingState /> : plan.length === 0 ? (
          <div style={emptyBox}>
            Lệnh này chưa có phương án cắt dùng được nên chưa xuất sắt được — báo Admin. Xưởng nhập
            bảng cắt từ tool thì nhờ thống kê Phôi nhập lại.
          </div>
        ) : (
          <div style={{ ...tableWrap, ...tableScrollBox }}>
            <table style={{ ...tbl, tableLayout: 'auto' }}>
              <thead>
                <tr style={{ ...stickyHeaderRow, textAlign: 'left' }}>
                  <th style={thStyle}>Vật tư</th>
                  <th style={{ ...thStyle, textAlign: 'right' }}>Cần</th>
                  <th style={{ ...thStyle, textAlign: 'right' }}>Đã xuất</th>
                  <th style={{ ...thStyle, textAlign: 'right' }}>Còn được xuất</th>
                  <th style={{ ...thStyle, textAlign: 'right' }}>Tồn kho</th>
                  <th style={{ ...thStyle, textAlign: 'center', width: 240 }}>Xuất</th>
                </tr>
              </thead>
              <tbody>
                {plan.map(item => {
                  const key = item.materialId
                  const suggested = suggestedBarLen(item)
                  return (
                    <tr key={key} style={row}>
                      <td style={{ ...tdStyle, fontWeight: 600 }}>{item.materialName}</td>
                      <td style={{ ...tdStyle, textAlign: 'right' }}>
                        {item.requiredBars} cây
                        {multiLen(item) ? (
                          (item.lengths ?? []).map(e => (
                            <div key={e.lengthMm} style={{ fontSize: 11, color: 'var(--text3)', fontWeight: 400, whiteSpace: 'nowrap' }}>
                              {e.requiredBars} cây {e.lengthMm}mm{e.lengthMm !== item.bestStockLengthMm ? ' (cây lẻ)' : ''}
                              {e.issuedBars > 0 && ` · đã xuất ${e.issuedBars}`}
                              {(e.pendingBars ?? 0) > 0 && <span style={{ color: 'var(--fg-d97706)' }}> · {e.pendingBars} chờ ký</span>}
                            </div>
                          ))
                        ) : item.bestStockLengthMm != null && (
                          <div style={{ fontSize: 11, color: 'var(--text3)', fontWeight: 400 }}>
                            {item.bestStockLengthMm}mm
                          </div>
                        )}
                      </td>
                      <td style={{ ...tdStyle, textAlign: 'right', color: item.issuedBarCount > 0 ? ACCENT : 'var(--text2)' }}>
                        {issuedForMaterial(item.materialId)}
                      </td>
                      <td style={{ ...tdStyle, textAlign: 'right', color: item.remainingToIssue != null && item.remainingToIssue <= 0 ? 'var(--fg-dc2626)' : 'var(--text2)' }}>
                        {item.remainingToIssue != null ? Math.max(0, item.remainingToIssue) : '—'}
                        {(item.pendingSlipBars ?? 0) > 0 && (
                          <div style={{ fontSize: 11, color: 'var(--fg-d97706)', fontWeight: 400 }}>{item.pendingSlipBars} chờ ký</div>
                        )}
                        {item.remainingToIssue != null && cartQtyOther(item.materialId) > 0 && (
                          <div style={{ fontSize: 11, color: 'var(--text3)', fontWeight: 400 }}>
                            còn {item.remainingToIssue - cartQtyOther(item.materialId)} sau phiếu đang lập
                          </div>
                        )}
                      </td>
                      <td style={{ ...tdStyle, textAlign: 'right', minWidth: otherStockText(item) ? 170 : undefined }}>
                        {multiLen(item) ? (
                          (item.lengths ?? []).map(e => (
                            <div key={e.lengthMm} style={{ whiteSpace: 'nowrap' }}>
                              {e.physicalStockQty ?? '—'}
                              <span style={{ fontSize: 11, color: 'var(--text3)' }}> · {e.lengthMm}mm</span>
                              {stockPendingHint(e, isOddLength(item, e.lengthMm)) && <div style={{ fontSize: 11, color: 'var(--fg-d97706)' }}>{stockPendingHint(e, isOddLength(item, e.lengthMm))}</div>}
                            </div>
                          ))
                        ) : (
                          <>
                            {item.physicalStockQty ?? '—'}
                            {item.lengths?.[0] && stockPendingHint(item.lengths[0], isOddLength(item, item.lengths[0].lengthMm)) && (
                              <div style={{ fontSize: 11, color: 'var(--fg-d97706)' }}>{stockPendingHint(item.lengths[0], isOddLength(item, item.lengths[0].lengthMm))}</div>
                            )}
                          </>
                        )}
                        {otherStockText(item) && (
                          <div style={{ fontSize: 11, color: 'var(--text3)', marginTop: 2, maxWidth: 220, marginLeft: 'auto' }}>
                            {otherStockText(item)}. {OTHER_STOCK_NOTE}
                          </div>
                        )}
                      </td>
                      <td style={{ ...tdStyle, textAlign: 'center' }}>
                        <div style={{ display: 'inline-flex', gap: 6, alignItems: 'flex-end' }}>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                            <span style={{ fontSize: 10, color: 'var(--text3)', textAlign: 'center' }}>Dài cây (mm)</span>
                            {hasPlanLengths(item) ? (
                              // 01/12/2026: chiều dài cây khoá theo phương án cắt đã duyệt, chỉ chọn trong các chiều dài của phương án.
                              <select
                                title={`Phương án cắt đã duyệt dùng cây ${planLengthsText(item)}. Không đổi chiều dài; muốn dùng cây khác, báo người lập kế hoạch đổi phương án cắt.`}
                                value={effectiveBarLen(item, barLen[key], suggested)}
                                disabled={(item.lengths?.length ?? 0) <= 1}
                                onChange={e => setBarLen(p => ({ ...p, [key]: e.target.value }))}
                                style={{ width: 96, padding: '5px 8px', border: '1px solid var(--border)', borderRadius: 6, fontSize: 13, textAlign: 'right', background: 'var(--surface)', color: 'var(--text)' }}
                              >
                                {(item.lengths ?? []).map(e => (
                                  <option key={e.lengthMm} value={String(e.lengthMm)}>
                                    {e.lengthMm}{e.lengthMm !== item.bestStockLengthMm ? ' (cây lẻ)' : ''}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              // Phương án cũ chưa lưu chiều dài: giữ ô nhập tay như trước.
                              <input
                                type="number" min={1}
                                title={`Mặc định cây chuẩn ${suggested}mm - phương án cũ chưa ghi chiều dài cây`}
                                value={effectiveBarLen(item, barLen[key], suggested)}
                                onChange={e => setBarLen(p => ({ ...p, [key]: e.target.value }))}
                                style={{ width: 80, padding: '5px 8px', border: '1px solid var(--border)', borderRadius: 6, fontSize: 13, textAlign: 'right', background: 'var(--surface)', color: 'var(--text)' }}
                              />
                            )}
                          </div>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                            <span style={{ fontSize: 10, color: 'var(--text3)', textAlign: 'center' }}>Số cây</span>
                            <input
                              type="number" min={1} placeholder="SL cây"
                              value={barCount[key] ?? ''}
                              onChange={e => setBarCount(p => ({ ...p, [key]: e.target.value }))}
                              style={{ width: 64, padding: '5px 8px', border: '1px solid var(--border)', borderRadius: 6, fontSize: 13, textAlign: 'right', background: 'var(--surface)', color: 'var(--text)' }}
                            />
                          </div>
                          <button
                            onClick={() => handleXuat(item)}
                            style={buttonStyle('primary', 'sm')}
                          >
                            Thêm vào phiếu
                          </button>
                        </div>
                        {msgs[key] && <div style={{ marginTop: 4, fontSize: 11, color: msgs[key].startsWith('Đã thêm') ? 'var(--fg-16a34a)' : 'var(--fg-dc2626)' }}>{msgs[key]}</div>}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>

            {history.length > 0 && (
              <table style={{ ...tbl, tableLayout: 'auto', borderTop: '1px solid var(--border)' }}>
                <thead>
                  <tr style={{ background: 'var(--surface2)', textAlign: 'left' }}>
                    <th style={thStyle}>Thời gian</th>
                    <th style={thStyle}>Vật tư</th>
                    <th style={{ ...thStyle, textAlign: 'right' }}>Dài (mm)</th>
                    <th style={{ ...thStyle, textAlign: 'right' }}>Số cây</th>
                    <th style={thStyle}>Trạng thái</th>
                  </tr>
                </thead>
                <tbody>
                  {history.map(h => (
                    <tr key={h.id} style={row}>
                      <td style={tdStyle}>{new Date(h.issuedAt).toLocaleString('vi-VN')}</td>
                      <td style={tdStyle}>{plan.find(it => it.materialId === h.materialId)?.materialName ?? h.materialId}</td>
                      <td style={{ ...tdStyle, textAlign: 'right' }}>{h.barLengthMm.toLocaleString('vi-VN')}</td>
                      <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 600 }}>{h.barCount}</td>
                      <td style={tdStyle}>
                        {statusLabel(h.status)}
                        {/* Phôi đếm thực nhận lệch số kho xuất (2026-10-12) - kho kiểm lại, hệ thống không tự sửa tồn. */}
                        {h.receivedBarCount != null && h.receivedBarCount !== h.barCount && (
                          <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--fg-d97706)' }}>
                            Phôi nhận {h.receivedBarCount}/{h.barCount} cây{h.receivedByName ? ` · ${h.receivedByName}` : ''}
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
      </div>
    )
  }

  // ── List view (theo PI) ─────────────────────────────────────────────────────────
  return (
    <div>
      {embedded ? (
        <p style={{ ...pageSubtitle, marginBottom: 'var(--space-5)' }}>
          Nhấn vào dòng để xem loại sắt cần xuất cho cả lệnh (theo phương án cắt sắt đã duyệt) và xuất theo chiều dài/số cây.
        </p>
      ) : (
        <BossPageHeader
          title="Xuất sắt cho Phôi"
          subtitle="Nhấn vào dòng để xem loại sắt cần xuất cho cả lệnh (theo phương án cắt sắt đã duyệt) và xuất theo chiều dài/số cây."
        />
      )}
      <SatTraVeChoXacNhan />

      {isLoading ? <LoadingState /> : listError ? <LoadErrorState error={listError} onRetry={() => { refetchSkus(); refetchOrders() }} /> : isMobile ? (
        <MobileListCards emptyText="Không có lệnh nào" metaInline items={piGroups.map(g => ({ key: String(g.productionInvoiceId), onClick: () => setSelectedPi(g), title: <b>{g.products.join(', ') || '—'}</b>, meta: [{ label: 'Lệnh', value: <LenhCode piCode={g.piCode} /> }, { label: 'PO', value: poLabel(g) }] }))} />
      ) : (
        <div style={{ ...tableWrap, ...tableScrollBox }}>
          <table style={tbl}>
            <colgroup>
              <col style={{ width: 130 }} />
              <col style={{ width: 170 }} />
              <col />
              <col style={{ width: 36 }} />
            </colgroup>
            <thead>
              <tr style={{ ...stickyHeaderRow, textAlign: 'left' }}>
                <th style={thStyle}>Lệnh</th>
                <th style={thStyle}>PO</th>
                <th style={thStyle}>Sản phẩm</th>
                <th aria-hidden style={thStyle} />
              </tr>
            </thead>
            <tbody>
              {piGroups.map(g => (
                <tr key={g.productionInvoiceId} {...focusAttr('PI_CODE', g.piCode)} onClick={() => setSelectedPi(g)} style={row}
                  onMouseEnter={e => { e.currentTarget.style.background = 'var(--surface2)' }} onMouseLeave={e => { e.currentTarget.style.background = '' }}>
                  <td style={{ ...tdStyle, fontWeight: 600, color: 'var(--text2)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    <LenhCode piCode={g.piCode} />
                  </td>
                  <td title={poLabel(g)} style={{ ...tdStyle, color: 'var(--text2)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {poLabel(g)}
                  </td>
                  <td style={{ ...tdStyle, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {g.products.join(', ')}
                  </td>
                  <td style={{ ...tdStyle, textAlign: 'right' }}><ChevronRight size={16} color="var(--text3)" /></td>
                </tr>
              ))}
              {piGroups.length === 0 && (
                <tr><td colSpan={4} style={{ padding: 32, textAlign: 'center', color: 'var(--text3)' }}><div className="table-empty-msg">Không có lệnh nào</div></td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

function statusLabel(status: BeSteelIssue['status']) {
  if (status === 'ISSUED') return <span style={{ color: 'var(--text3)' }}>Chờ Phôi nhận</span>
  if (status === 'RECEIVED') return <span style={{ color: 'var(--fg-d97706)' }}>Đang cắt</span>
  if (status === 'AWAITING_QC') return <span style={{ color: 'var(--fg-d97706)' }}>Chờ KCS duyệt</span>
  return <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: 'var(--fg-16a34a)', fontWeight: 600 }}><Check size={12} /> KCS đạt</span>
}
