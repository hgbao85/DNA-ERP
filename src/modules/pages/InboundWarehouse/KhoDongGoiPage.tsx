'use client'
import MaterialChoiceTags from '../../../components/MaterialChoiceTags'
import { useEffect, useRef, useState } from 'react'
import { useFetch } from '../../../hooks/useFetch'
import * as api from '../../../services/api'
import type { BePackagingProgress } from '../../../services/packaging-api'
import { usePoInfoFloorGate } from '../../../hooks/usePoInfoFloorGate'
import { productionOrderRowKey, resolveProductionInvoiceRef } from '../../../services/production-invoice-item'
import { format } from 'date-fns'
import { ChevronLeft, X } from 'lucide-react'
import type { Sku } from '../../../types/sku'
import LoadingState from '../../../components/LoadingState'
import LoadErrorState from '../../../components/LoadErrorState'
import EmptyState from '../../../components/EmptyState'
import { BossPageHeader } from '../Boss/bossUi'
import OtherWarehouseLenhNote from './OtherWarehouseLenhNote'
import { useIsMobile } from '../../../hooks/useMediaQuery'
import MobileListCards from '../../../components/MobileListCards'
import { useRealtimeRefetch } from '../../../realtime/hooks'
import LenhCode from '../../../components/LenhCode'
import { useCkDgEnabled } from '../../../hooks/useCkDgEnabled'
import { DgReconcilePanel, FoldPanel } from './CkDgKhoPanels'
import { FgConfirmDialog, FgRecentList, FgWorkerPicker, useFgWorkers } from './fgEntry/FgEntryParts'
import { fgWorkerBlockReason, fgWorkerIdToSend } from './fgEntry/fgEntryModel'
import { packableNow, packLimitReason } from './fgEntry/packLimitModel'
import { fgSaveLabel, isUnknownOutcome, UNKNOWN_SAVED_TEXT } from './fgEntry/fgBatchModel'
import DialogOverlay from '../../../components/DialogOverlay'


type KhoPageProps = {
  readOnly?: boolean
  filterExportOrderId?: string
  warehouseScope?: string | null
}

/**
 * 09/12/2026: màn luôn ở chế độ NHẬP (thủ kho thành phẩm nhập thay công nhân, công nhân không còn quét tem báo).
 * Cờ quét QR bật thì bảng đối chiếu lần báo cũ (huỷ lần báo sai có lý do) vẫn có, nhưng là khối phụ gập sẵn ở dưới, không chặn nhập.
 */
export default function KhoDongGoiPage(props: KhoPageProps = {}) {
  const ckDg = useCkDgEnabled()
  return (
    <>
      <KhoDongGoiManual {...props} />
      {ckDg === true && (
        <FoldPanel title="Đối chiếu lần công nhân báo đóng gói bằng quét tem">
          <DgReconcilePanel warehouseScope={props.warehouseScope} readOnly={props.readOnly} />
        </FoldPanel>
      )}
    </>
  )
}

function KhoDongGoiManual({ readOnly = false, filterExportOrderId, warehouseScope }: KhoPageProps = {}) {
  // Điện thoại: danh sách PI/PO dạng thẻ (MobileListCards) thay bảng 4-5 cột chiều rộng cố định.
  const isMobile = useIsMobile()
  const { data: skus = [], isLoading, error: skusError, refetch: refetchSkus } = useFetch(() => api.getSkus(), [])
  // SKU mới/đổi từ phòng khác: tự tải lại NGẦM (2026-10-17) - banner cũ chỉ hiện ở màn DANH SÁCH.
  useRealtimeRefetch(['skus'], () => { void refetchSkus() })
  const [selectedPf, setSelectedPf] = useState<Sku | null>(null)

  const { data: progress, isLoading: progressLoading, error: progressError, refetch: refetchProgress } = useFetch<BePackagingProgress>(
    () => (selectedPf ? api.getPackaging(selectedPf) : Promise.resolve({ totalQty: 0, packedQty: 0, remainingQty: 0 })),
    [productionOrderRowKey(selectedPf)],
  )

  const [popupOpen, setPopupOpen]   = useState(false)
  const [popupQty, setPopupQty]     = useState('')
  const [saving, setSaving]         = useState(false)
  const [saveError, setSaveError]   = useState('')
  // Kho bật "nhập thay công nhân": chọn công nhân đã làm + hộp xác nhận trước khi lưu (09/12/2026).
  const [workerId, setWorkerId]     = useState('')
  const [confirming, setConfirming] = useState(false)
  const [recentKey, setRecentKey]   = useState(0)
  // Lỗi mạng / 5xx: không rõ đã lưu chưa - BE không chống trùng nên không cho bấm lại ngay.
  const [unknownNote, setUnknownNote] = useState('')
  const { data: itemRef } = useFetch(
    () => (selectedPf ? resolveProductionInvoiceRef(selectedPf) : Promise.resolve(null)),
    [productionOrderRowKey(selectedPf)],
  )
  const fg = useFgWorkers(itemRef, 'PACKAGING', popupOpen && !readOnly)

  // QLSX phải bấm "Bắt đầu" cho ÍT NHẤT 1 SKU trong PI trước khi kho ghi nhận đóng gói cho BẤT KỲ
  // SKU nào cùng PI đó (2026-08-31) - cùng quy tắc/gate ở KhoXuatDanPage/ProductionInvoicesService.
  const { poInfoFor, activePiIds, orderRows } = usePoInfoFloorGate()
  // Lọc đúng instance kho thành phẩm (2026-09-05) - xem comment cùng tên ở KhoChuyenKiemPage.tsx.
  const inWarehouseScope = (p: Sku): boolean => {
    if (!warehouseScope) return true
    const wc = poInfoFor(p)?.warehouseCode
    if (!wc) return true
    return wc === warehouseScope
  }
  const beforeScope = orderRows(skus as Sku[]).filter(p =>
    p.status !== 'DRAFT' &&
    (filterExportOrderId === undefined || p.exportOrderId === filterExportOrderId) &&
    activePiIds.has(poInfoFor(p)?.productionInvoiceId ?? ''),
  )
  const active = beforeScope.filter(inWarehouseScope)
  // Lệnh bị ẩn vì thuộc kho TP khác - màn ghi rõ (Quản lý báo 05/12/2026).
  const otherWarehouseRows = beforeScope.map(p => ({ productionInvoiceId: poInfoFor(p)?.productionInvoiceId, warehouseCode: poInfoFor(p)?.warehouseCode }))

  // Drill-down từ bảng tổng hợp SX (qlsx@) truyền sẵn filterExportOrderId → nhảy thẳng vào chi
  // tiết đúng lệnh đó thay vì bắt bấm lại vào 1 danh sách chỉ có 1 dòng.
  const autoSelectedRef = useRef(false)
  useEffect(() => {
    if (!autoSelectedRef.current && filterExportOrderId !== undefined && active.length > 0) {
      setSelectedPf(active[0])
      autoSelectedRef.current = true
    }
  }, [active, filterExportOrderId])

  const openPopup = () => { setPopupQty(''); setSaveError(''); setUnknownNote(''); setWorkerId(''); setConfirming(false); setPopupOpen(true); void refetchProgress() }

  const handleConfirm = () => {
    if (!canConfirm) return
    if (fg.mode === 'pick') { setSaveError(''); setConfirming(true); return }
    void doSave()
  }

  const doSave = async () => {
    if (!selectedPf || saving) return
    const qty = Math.max(0, Number(popupQty) || 0)
    if (qty <= 0) return

    setSaving(true)
    setSaveError('')
    setUnknownNote('')
    try {
      await api.recordPackaging(selectedPf, { boxesPacked: qty, workerId: fgWorkerIdToSend(fg.mode, workerId) })
      setPopupOpen(false)
      setConfirming(false)
      setRecentKey(k => k + 1)
      await refetchProgress()
    } catch (e) {
      if (isUnknownOutcome(e)) {
        const before = progress?.packedQty ?? 0
        setPopupOpen(false)
        setConfirming(false)
        setRecentKey(k => k + 1)
        let saved = false
        try {
          const fresh = await api.getPackaging(selectedPf)
          saved = fresh.packedQty - before === qty
        } catch { /* không tải lại được: coi là chưa rõ */ }
        if (!saved) setUnknownNote(UNKNOWN_SAVED_TEXT)
        await refetchProgress()
      } else {
        setSaveError(e instanceof Error ? e.message : 'Không lưu được số lượng đóng gói')
      }
    } finally {
      setSaving(false)
    }
  }

  // Vấn đề #12 audit 26/08 - trước đây ô này chỉ chặn <=0, không chặn vượt phần còn lại, khiến
  // "Đã đóng gói" có thể hiện âm/vượt 100% nếu lỡ tay nhập quá.
  // 23/12/2026: chặn theo số đóng được NGAY (KCS chuyền kiểm đã duyệt tới đâu), không phải số còn lại của lệnh.
  const packable = packableNow(progress)
  const limitReason = packLimitReason(progress)
  const popupQtyNum = Number(popupQty)
  const overRemaining = !!popupQty && popupQtyNum > packable
  // KCS có thể vừa duyệt thêm lúc ô nhập đang mở (chuyền kiểm chưa có kênh realtime): nhập quá thì tải lại số trước khi kết luận.
  useEffect(() => { if (popupOpen && overRemaining) void refetchProgress() }, [popupOpen, overRemaining, refetchProgress])
  const workerBlock = fgWorkerBlockReason(fg.mode, 'PACKAGING', fg.workers.length, workerId)
  const canConfirm = !!popupQty && popupQtyNum > 0 && !overRemaining && !saving && !workerBlock
  const selectedWorkerName = fg.workers.find(w => w.id === workerId)?.name ?? ''

  // ── Detail view ───────────────────────────────────────────────────────────────
  if (selectedPf) {
    const total   = progress?.totalQty ?? 0
    const daDong  = progress?.packedQty ?? 0
    const conLai  = progress?.remainingQty ?? 0

    return (
      <div>
        {/* Header */}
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
            </h2>
            <div style={{ fontSize: 13, color: 'var(--text3)', marginTop: 2 }}>
              PO: {poInfoFor(selectedPf)?.poCode ?? '—'} · Lệnh: <LenhCode piCode={poInfoFor(selectedPf)?.piCode} fallback="Chưa gắn đơn hàng" />
              {poInfoFor(selectedPf)?.deliveryDate && (
                <> · Hạn giao: {format(new Date(poInfoFor(selectedPf)!.deliveryDate!), 'dd/MM/yyyy')}</>
              )}
            </div>
          </div>
        </div>

        {unknownNote && <div role="alert" style={{ marginBottom: 12, padding: '8px 12px', borderRadius: 8, border: '1px solid var(--fg-d97706)', fontSize: 13, fontWeight: 600, color: 'var(--fg-d97706)' }}>{unknownNote}</div>}

        {/* Detail table */}
        {progressLoading ? <LoadingState /> : progressError ? <LoadErrorState error={progressError} onRetry={refetchProgress} /> : isMobile && total > 0 ? (
          // Điện thoại: bảng 6 cột phải vuốt ngang mới thấy số đóng được và nút - dùng thẻ gọn.
          <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, padding: 14 }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              {[
                { label: 'Tổng thùng', value: total, color: 'var(--text2)' },
                { label: 'Đã đóng gói', value: daDong, color: daDong > 0 ? 'var(--fg-16a34a)' : 'var(--text)' },
                { label: 'Còn lại', value: conLai, color: conLai > 0 ? 'var(--fg-d97706)' : 'var(--fg-16a34a)' },
                { label: 'Đóng được ngay', value: packable, color: 'var(--text)' },
              ].map(x => (
                <div key={x.label}>
                  <div style={{ fontSize: 12, color: 'var(--text3)' }}>{x.label}</div>
                  <div style={{ fontSize: 18, fontWeight: 700, color: x.color }}>{x.value}</div>
                </div>
              ))}
            </div>
            {!readOnly && (
              <button
                onClick={openPopup}
                style={{ marginTop: 14, width: '100%', minHeight: 44, fontSize: 14, fontWeight: 600, border: 'none', borderRadius: 8, background: 'var(--module-accent-solid, var(--bg-2563eb))', color: '#fff', cursor: 'pointer' }}
              >
                Đóng gói
              </button>
            )}
          </div>
        ) : (
          <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, overflowX: 'auto' }}>
            <table style={{ width: '100%', minWidth: 600, borderCollapse: 'collapse', fontSize: 13, tableLayout: 'fixed' }}>
              <colgroup>
                <col />
                <col style={{ width: 100 }} />
                <col style={{ width: 100 }} />
                <col style={{ width: 90 }} />
                <col style={{ width: 120 }} />
                <col style={{ width: 100 }} />
              </colgroup>
              <thead>
                <tr style={{ background: 'var(--surface2)', textAlign: 'left' }}>
                  <th style={th}>Hạng mục</th>
                  <th style={{ ...th, textAlign: 'right' }}>Tổng thùng</th>
                  <th style={{ ...th, textAlign: 'right' }}>Đã đóng gói</th>
                  <th style={{ ...th, textAlign: 'right' }}>Còn lại</th>
                  <th style={{ ...th, textAlign: 'right' }}>Đóng được ngay</th>
                  <th style={th}></th>
                </tr>
              </thead>
              <tbody>
                {total === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ padding: 32, textAlign: 'center', color: 'var(--text3)' }}><div className="table-empty-msg">Chưa có gì để đóng gói (SKU chưa được Sếp duyệt lệnh sản xuất)</div></td>
                  </tr>
                ) : (
                  <tr style={{ borderTop: '1px solid var(--border)' }}>
                    <td style={{ ...td, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      Thùng thành phẩm
                    </td>
                    <td style={{ ...td, textAlign: 'right', color: 'var(--text2)' }}>{total}</td>
                    <td style={{ ...td, textAlign: 'right', fontWeight: 700, color: daDong > 0 ? 'var(--fg-16a34a)' : 'var(--text)' }}>{daDong}</td>
                    <td style={{ ...td, textAlign: 'right', fontWeight: 700, color: conLai > 0 ? 'var(--fg-d97706)' : 'var(--fg-16a34a)' }}>{conLai}</td>
                    <td style={{ ...td, textAlign: 'right', fontWeight: 700 }}>{packable}</td>
                    <td style={td}>
                      {readOnly ? (
                        <span style={{ color: 'var(--text3)', fontSize: 12 }}>—</span>
                      ) : (
                        <button
                          onClick={openPopup}
                          style={{ padding: '4px 12px', fontSize: 12, fontWeight: 600, border: 'none', borderRadius: 6, background: 'var(--module-accent-solid, var(--bg-2563eb))', color: '#fff', cursor: 'pointer', whiteSpace: 'nowrap' }}
                        >
                          Đóng gói
                        </button>
                      )}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {!progressLoading && !progressError && limitReason && (
          <div style={{ marginTop: 8, fontSize: 12, color: 'var(--text2)' }}>Chưa đóng được hết phần còn lại: {limitReason}</div>
        )}

        {/* Popup */}
        {popupOpen && (
          <DialogOverlay
            onClose={saving ? undefined : () => setPopupOpen(false)}
            style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.45)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
          >
            <div style={{ background: 'var(--surface)', borderRadius: 14, width: 'min(380px, calc(100vw - 32px))', boxShadow: '0 8px 40px rgba(0,0,0,.2)' }}>
              <div style={{ padding: '14px 18px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div style={{ fontSize: 15, fontWeight: 700 }}>Nhập số lượng đã đóng</div>
                <button onClick={() => !saving && setPopupOpen(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 4, display: 'flex' }}>
                  <X size={16} color="var(--text3)" />
                </button>
              </div>

              <div style={{ padding: '16px 18px' }}>
                <FgWorkerPicker kind="PACKAGING" mode={fg.mode} workers={fg.workers} workerId={workerId} onChange={setWorkerId} />
                <label style={lbl}>Số thùng đã đóng * <span style={{ fontWeight: 400, color: 'var(--text3)' }}>(đóng được ngay {packable}, lệnh còn {conLai})</span></label>
                <input
                  type="number" min={1} max={packable}
                  value={popupQty}
                  onChange={e => setPopupQty(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && canConfirm && handleConfirm()}
                  placeholder="Nhập số thùng"
                  style={{ ...inp, borderColor: overRemaining ? 'var(--fg-dc2626)' : undefined }}
                  autoFocus
                />
                {overRemaining && (
                  <div style={{ color: 'var(--fg-dc2626)', fontSize: 12, marginTop: 4 }}>
                    Chỉ đóng được {packable} thùng{limitReason ? ` - ${limitReason}` : ' (hết phần còn lại của lệnh)'}
                  </div>
                )}
                {saveError && !confirming && <div style={{ color: 'var(--fg-c62828)', fontSize: 12, marginTop: 12 }}>{saveError}</div>}
                {workerBlock && !!popupQty && <div style={{ color: 'var(--text3)', fontSize: 12, marginTop: 10 }}>{workerBlock}</div>}
              </div>

              <div style={{ padding: '12px 18px', borderTop: '1px solid var(--border)', display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button
                  onClick={() => setPopupOpen(false)}
                  disabled={saving}
                  style={{ padding: '7px 18px', fontSize: 13, fontWeight: 600, border: '1px solid var(--border)', borderRadius: 8, background: 'var(--surface2)', color: 'var(--text)', cursor: saving ? 'not-allowed' : 'pointer' }}
                >Hủy</button>
                <button
                  onClick={handleConfirm}
                  disabled={!canConfirm}
                  style={{ padding: '7px 18px', fontSize: 13, fontWeight: 600, border: 'none', borderRadius: 8, background: canConfirm ? 'var(--module-accent-solid, var(--bg-2563eb))' : 'var(--surface2)', color: canConfirm ? '#fff' : 'var(--text3)', cursor: canConfirm ? 'pointer' : 'not-allowed' }}
                >{saving ? 'Đang lưu...' : fgSaveLabel(fg.mode, selectedWorkerName)}</button>
              </div>
            </div>
          </DialogOverlay>
        )}

        {confirming && popupOpen && selectedPf && (
          <FgConfirmDialog
            input={{ workerName: selectedWorkerName, piCode: poInfoFor(selectedPf)?.piCode ?? '', sku: selectedPf.mfgProduct?.factoryCode ?? '', qty: popupQtyNum, unit: 'thùng' }}
            busy={saving} error={saveError}
            onConfirm={() => { void doSave() }} onBack={() => { setConfirming(false); setSaveError('') }}
          />
        )}

        {!readOnly && <FgRecentList kind="PACKAGING" reloadKey={recentKey} />}
      </div>
    )
  }

  // ── List view ─────────────────────────────────────────────────────────────────
  // Chỉ liệt kê PO/SKU/hạn giao - số liệu tiến độ (tổng/đã đóng/còn lại) cần gọi API riêng cho
  // từng SKU nên chỉ tải khi bấm vào xem chi tiết, tránh N lần gọi API cho mỗi dòng trong danh sách
  // (cùng pattern với KhoChuyenKiemPage).
  return (
    <div>
      <BossPageHeader title="Đóng gói" subtitle={readOnly ? 'Nhấn vào dòng để xem số đã đóng của lệnh (chỉ xem)' : 'Nhấn vào dòng để cập nhật số lượng đóng gói'} />
      <OtherWarehouseLenhNote scope={warehouseScope} rows={otherWarehouseRows} />

      {isLoading ? <LoadingState /> : skusError ? <LoadErrorState error={skusError} onRetry={refetchSkus} /> : isMobile ? (
        <MobileListCards emptyText="Không có lệnh nào" metaInline items={active.map(pf => ({ key: productionOrderRowKey(pf), onClick: () => setSelectedPf(pf), title: <><b>{pf.mfgProduct?.factoryCode}</b>{pf.mfgProduct?.name && pf.mfgProduct.name !== pf.mfgProduct.factoryCode && <span style={{ color: 'var(--text2)' }}> — {pf.mfgProduct.name}</span>} <MaterialChoiceTags wire={pf.wireMaterial} cushion={pf.cushionMaterial} /></>, meta: [{ label: 'PO', value: poInfoFor(pf)?.poCode ?? '—' }, { label: 'Lệnh', value: <LenhCode piCode={poInfoFor(pf)?.piCode} fallback="Chưa gắn đơn hàng" /> }, { label: 'Hạn giao', value: poInfoFor(pf)?.deliveryDate ? format(new Date(poInfoFor(pf)!.deliveryDate!), 'dd/MM/yyyy') : '—' }] }))} />
      ) : active.length === 0 ? (
        <EmptyState message="Không có lệnh nào" />
      ) : (
        <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, overflow: 'hidden' }}>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', minWidth: 600, borderCollapse: 'collapse', fontSize: 13, tableLayout: 'fixed' }}>
              <colgroup>
                <col style={{ width: 170 }} />
                <col style={{ width: 120 }} />
                <col />
                <col style={{ width: 130 }} />
              </colgroup>
              <thead>
                <tr style={{ background: 'var(--surface2)', textAlign: 'left' }}>
                  <th style={th}>PO</th>
                  <th style={th}>Lệnh</th>
                  <th style={th}>SKU</th>
                  <th style={th}>Hạn giao</th>
                </tr>
              </thead>
              <tbody>
                {active.map(pf => (
                  <tr
                    key={productionOrderRowKey(pf)}
                    onClick={() => setSelectedPf(pf)}
                    style={{ borderTop: '1px solid var(--border)', cursor: 'pointer' }}
                    onMouseEnter={e => (e.currentTarget.style.background = 'var(--surface2)')}
                    onMouseLeave={e => (e.currentTarget.style.background = '')}
                  >
                    <td style={{ ...td, fontWeight: 600, color: poInfoFor(pf)?.poCode ? 'var(--text2)' : 'var(--text3)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {poInfoFor(pf)?.poCode ?? '—'}
                    </td>
                    <td style={{ ...td, fontWeight: 600, color: 'var(--text2)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      <LenhCode piCode={poInfoFor(pf)?.piCode} fallback="Chưa gắn đơn hàng" />
                    </td>
                    <td style={{ ...td, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      <span style={{ fontWeight: 600 }}>{pf.mfgProduct?.factoryCode}</span>
                      {pf.mfgProduct?.name && pf.mfgProduct.name !== pf.mfgProduct.factoryCode && (
                        <><span style={{ color: 'var(--text3)', margin: '0 4px' }}>—</span>{pf.mfgProduct.name}</>
                      )}
                    <span style={{ marginLeft: 6 }}><MaterialChoiceTags wire={pf.wireMaterial} cushion={pf.cushionMaterial} /></span>
                    </td>
                    <td style={{ ...td, whiteSpace: 'nowrap', color: 'var(--text2)' }}>
                      {poInfoFor(pf)?.deliveryDate
                        ? format(new Date(poInfoFor(pf)!.deliveryDate!), 'dd/MM/yyyy')
                        : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {!readOnly && <FgRecentList kind="PACKAGING" reloadKey={recentKey} />}
    </div>
  )
}

const th:  React.CSSProperties = { padding: '9px 12px', fontWeight: 600, fontSize: 12, color: 'var(--text2)' }
const td:  React.CSSProperties = { padding: '8px 12px', color: 'var(--text)' }
const lbl: React.CSSProperties = { display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text2)', marginBottom: 4 }
const inp: React.CSSProperties = { width: '100%', padding: '8px 10px', border: '1px solid var(--border)', borderRadius: 8, fontSize: 13, background: 'var(--surface)', color: 'var(--text)', boxSizing: 'border-box' }
