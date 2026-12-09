'use client'
import MaterialChoiceTags from '../../../components/MaterialChoiceTags'
import { Fragment, useEffect, useRef, useState } from 'react'
import { useFetch } from '../../../hooks/useFetch'
import { useConfirm } from '../../../hooks/useConfirm'
import * as api from '../../../services/api'
import type { BeTransferCheckPiece, BeTransferCheckDefect } from '../../../services/transfer-check-api'
import { resolveProductionInvoiceRef, productionOrderRowKey } from '../../../services/production-invoice-item'
import { usePoInfoFloorGate } from '../../../hooks/usePoInfoFloorGate'
import { format } from 'date-fns'
import { ChevronLeft, Plus, X, Image as ImageIcon, Upload, Trash2, ChevronDown, ChevronUp } from 'lucide-react'
import type { Sku } from '../../../types/sku'
import LoadingState from '../../../components/LoadingState'
import LoadErrorState from '../../../components/LoadErrorState'
import { pageTitle, pageSubtitle } from '../../../styles/typography'
import OtherWarehouseLenhNote from './OtherWarehouseLenhNote'
import { useIsMobile } from '../../../hooks/useMediaQuery'
import MobileListCards from '../../../components/MobileListCards'
import { useRealtimeRefetch } from '../../../realtime/hooks'
import LenhCode from '../../../components/LenhCode'
import { useCkDgEnabled } from '../../../hooks/useCkDgEnabled'
import { CkMonitorPanel, FoldPanel } from './CkDgKhoPanels'
import { FgConfirmDialog, FgRecentList, FgWorkerPicker, useFgWorkers } from './fgEntry/FgEntryParts'
import { fgWorkerBlockReason, fgWorkerIdToSend } from './fgEntry/fgEntryModel'
import { fgSaveLabel, isUnknownOutcome, UNKNOWN_SAVED_TEXT } from './fgEntry/fgBatchModel'
import FgBatchEntry from './fgEntry/FgBatchEntry'

interface LoiEntry { id: number; lyDo: string; file: File | null }

/**
 * Danh sách lỗi ĐÃ GHI của 1 mảnh, kèm sửa/xóa ảnh - 2026-09-11 lần 2 (theo quản lý:
 * "cho người nhập được sửa luôn"). Trước đây trang này chỉ hiện SỐ LƯỢNG lỗi (`defectCount`),
 * không có chỗ nào xem lại/sửa từng lỗi cụ thể - đây là UI MỚI hoàn toàn (không có sẵn để tái dùng
 * như KCS/Mua hàng). Lấy danh sách qua `getTransferCheckDefects()` (đã có sẵn cho trang Admin,
 * fetch phẳng toàn hệ thống) rồi lọc client theo `productionInvoiceItemId`+`pieceId` - danh sách
 * demo/thực tế chưa đủ lớn để cần endpoint lọc riêng.
 */
function DefectListPanel({ defects, onChanged }: {
  defects: BeTransferCheckDefect[]
  onChanged: () => void
}) {
  const { ask, confirmModal } = useConfirm()
  const [busyId, setBusyId] = useState<string | null>(null)
  const [errorFor, setErrorFor] = useState<{ id: string; message: string } | null>(null)

  const replace = async (id: string, file: File) => {
    setBusyId(id)
    setErrorFor(null)
    try {
      const url = await api.uploadImage(file)
      await api.updateTransferCheckDefectPhoto(id, url)
      onChanged()
    } catch (e) {
      setErrorFor({ id, message: e instanceof Error ? e.message : 'Không đổi được ảnh' })
    } finally {
      setBusyId(null)
    }
  }
  const remove = (id: string) => {
    ask({ message: 'Xóa hẳn ảnh lỗi này? Không thể hoàn tác.', danger: true, confirmLabel: 'Xóa ảnh' }, async () => {
      setBusyId(id)
      try {
        await api.updateTransferCheckDefectPhoto(id, null)
        onChanged()
      } finally {
        setBusyId(null)
      }
    })
  }

  return (
    <div style={{ padding: '10px 14px', background: 'var(--surface2)', borderTop: '1px dashed var(--border)' }}>
      {confirmModal}
      {defects.length === 0 ? (
        <div style={{ fontSize: 12, color: 'var(--text3)' }}>Không có lỗi nào ghi cho mảnh này (có thể do lệnh khác cùng loại mảnh).</div>
      ) : defects.map(d => (
        <div key={d.id} style={{ marginBottom: 6 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          {d.imageUrl ? (
            <a href={d.imageUrl} target="_blank" rel="noreferrer">
              <img src={d.imageUrl} alt="lỗi" style={{ height: 36, borderRadius: 4, border: '1px solid var(--border)', display: 'block' }} />
            </a>
          ) : <span style={{ width: 36 }} />}
          <span style={{ fontSize: 12, flex: 1, minWidth: 120 }}>{d.reason}</span>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 3, fontSize: 11, fontWeight: 600, color: 'var(--text2)', border: '1px solid var(--border)', borderRadius: 6, padding: '2px 7px', cursor: busyId === d.id ? 'not-allowed' : 'pointer', opacity: busyId === d.id ? 0.6 : 1 }}>
            <Upload size={10} /> {busyId === d.id ? '…' : (d.imageUrl ? 'Đổi ảnh' : 'Thêm ảnh')}
            <input type="file" accept="image/*" hidden disabled={busyId === d.id}
              onChange={e => { const f = e.target.files?.[0]; if (f) replace(d.id, f); e.target.value = '' }} />
          </label>
          {d.imageUrl && (
            <button onClick={() => remove(d.id)} disabled={busyId === d.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 3, fontSize: 11, fontWeight: 600, color: 'var(--fg-c62828)', border: '1px solid rgba(198,40,40,.35)', borderRadius: 6, padding: '2px 7px', background: 'none', cursor: busyId === d.id ? 'not-allowed' : 'pointer', opacity: busyId === d.id ? 0.6 : 1 }}>
              <Trash2 size={10} /> Xóa ảnh
            </button>
          )}
        </div>
        {errorFor?.id === d.id && (
          <div style={{ fontSize: 11, color: 'var(--fg-c62828)', marginTop: 3 }}>{errorFor.message}</div>
        )}
        </div>
      ))}
    </div>
  )
}

type KhoPageProps = {
  readOnly?: boolean
  filterExportOrderId?: string
  warehouseScope?: string | null
}

/**
 * 09/12/2026: màn luôn ở chế độ NHẬP (thủ kho thành phẩm nhập thay công nhân, công nhân không còn quét tem báo).
 * Cờ quét QR bật thì bảng theo dõi đợt quét / KCS chuyền kiểm vẫn có, nhưng là khối phụ gập sẵn ở dưới, không chặn nhập.
 */
export default function KhoChuyenKiemPage(props: KhoPageProps = {}) {
  const ckDg = useCkDgEnabled()
  return (
    <>
      <KhoChuyenKiemManual {...props} />
      {ckDg === true && (
        <FoldPanel title="Theo dõi đợt quét QR và KCS chuyền kiểm">
          <CkMonitorPanel warehouseScope={props.warehouseScope} />
        </FoldPanel>
      )}
    </>
  )
}

function KhoChuyenKiemManual({ readOnly = false, filterExportOrderId, warehouseScope }: KhoPageProps = {}) {
  // Điện thoại: danh sách PI/PO dạng thẻ (MobileListCards) thay bảng 4-5 cột chiều rộng cố định.
  const isMobile = useIsMobile()
  const { data: skus = [], isLoading, error: skusError, refetch: refetchSkus } = useFetch(() => api.getSkus(), [])
  // SKU mới/đổi từ phòng khác: tự tải lại NGẦM (2026-10-17) - banner cũ chỉ hiện ở màn DANH SÁCH
  // (không hiện khi đang mở 1 SKU để kiểm), nên tự refetch ở đây an toàn, không đụng gì đang nhập dở.
  useRealtimeRefetch(['skus'], () => { void refetchSkus() })
  const [selectedPf, setSelectedPf] = useState<Sku | null>(null)

  const { data: piecesData, isLoading: piecesLoading, refetch: refetchPieces } = useFetch<BeTransferCheckPiece[]>(
    () => (selectedPf ? api.getTransferCheckPieces(selectedPf) : Promise.resolve([])),
    [productionOrderRowKey(selectedPf)],
  )
  const pieces = piecesData ?? []

  // Sửa/xóa ảnh lỗi ĐÃ GHI (2026-09-11 lần 2, theo Sếp: "cho người nhập được sửa luôn") - xem
  // DefectListPanel. `itemRef` cần để lọc ĐÚNG lần kiểm của PI đang xem (pieceId lặp lại giữa
  // nhiều PI khác nhau - lọc riêng theo mảnh sẽ lẫn dữ liệu PI khác cùng loại mảnh).
  const { data: itemRef } = useFetch(
    () => (selectedPf ? resolveProductionInvoiceRef(selectedPf) : Promise.resolve(null)),
    [productionOrderRowKey(selectedPf)],
  )
  const { data: allDefects, refetch: refetchDefects } = useFetch(() => api.getTransferCheckDefects(), [])
  const [expandedPieceId, setExpandedPieceId] = useState<string | null>(null)
  const defectsForPiece = (pieceId: string) =>
    (allDefects ?? []).filter(d => d.productionInvoiceItemId === itemRef?.itemId && d.pieceId === pieceId)

  // Popup state
  const [checkingPiece, setCheckingPiece] = useState<BeTransferCheckPiece | null>(null)
  const [popupQty, setPopupQty]           = useState('')
  const [loiEntries, setLoiEntries]       = useState<LoiEntry[]>([])
  const [saving, setSaving]               = useState(false)
  const [saveError, setSaveError]         = useState('')
  // Kho bật "nhập thay công nhân": chọn công nhân đã làm + hộp xác nhận trước khi lưu (09/12/2026).
  const [workerId, setWorkerId]           = useState('')
  const [confirming, setConfirming]       = useState(false)
  const [recentKey, setRecentKey]         = useState(0)
  // Lỗi mạng / 5xx: không rõ đã lưu chưa - BE không chống trùng nên không cho bấm lại ngay.
  const [unknownNote, setUnknownNote]     = useState('')
  const fg = useFgWorkers(itemRef, 'TRANSFER_CHECK', !!checkingPiece && !readOnly)

  // QLSX phải bấm "Bắt đầu" cho ÍT NHẤT 1 SKU trong PI trước khi kho ghi nhận chuyền kiểm cho BẤT
  // KỲ SKU nào cùng PI đó (2026-08-31) - cùng quy tắc/gate ở KhoXuatDanPage/ProductionInvoicesService.
  const { poInfoFor, activePiIds, orderRows } = usePoInfoFloorGate()
  // Lọc đúng instance kho thành phẩm (2026-09-05) - trước đây mọi thủ kho cùng "gia đình" thanh-pham
  // (vd "thanh-pham" và "thanh-pham-2") đều thấy chung 1 danh sách toàn bộ SKU active, phát hiện qua
  // browser thật với 2 tài khoản khác instance cùng thấy y hệt PO-50/40/42. warehouseCode (kho QLSX
  // đã chọn khi gửi Sếp duyệt) chưa gán thì vẫn hiện cho mọi thủ kho - không "mồ côi", cùng nguyên
  // tắc itemInScope() ở NhapKhoPage.tsx.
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
  // Lệnh bị ẩn vì thuộc kho TP khác - màn ghi rõ (Nhân báo 05/12/2026).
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

  const openPopup = (piece: BeTransferCheckPiece) => {
    setCheckingPiece(piece)
    setPopupQty('')
    setLoiEntries([{ id: Date.now(), lyDo: '', file: null }])
    setSaveError('')
    setUnknownNote('')
    setWorkerId('')
    setConfirming(false)
  }

  const addLoi    = () => setLoiEntries(prev => [...prev, { id: Date.now(), lyDo: '', file: null }])
  const removeLoi = (id: number) => setLoiEntries(prev => prev.filter(e => e.id !== id))

  const handleConfirm = () => {
    if (!canConfirm) return
    if (fg.mode === 'pick') { setSaveError(''); setConfirming(true); return }
    void doSave()
  }

  const doSave = async () => {
    if (!checkingPiece || !selectedPf || saving) return
    const qty      = Math.max(0, Number(popupQty) || 0)
    if (qty <= 0) return
    const validLoi = loiEntries.filter(e => e.lyDo.trim())

    setSaving(true)
    setSaveError('')
    setUnknownNote('')
    try {
      // Ảnh lỗi upload thật lên Cloudinary trước khi ghi kết quả kiểm - cùng pattern với
      // AdminEntityPage (upload lúc Lưu, không phải lúc chọn file).
      const defects = await Promise.all(validLoi.map(async (e) => ({
        reason: e.lyDo.trim(),
        imageUrl: e.file ? await api.uploadImage(e.file) : undefined,
      })))

      await api.recordTransferCheck(selectedPf, {
        pieceId: checkingPiece.pieceId,
        checkedQty: qty,
        defects: defects.length > 0 ? defects : undefined,
        workerId: fgWorkerIdToSend(fg.mode, workerId),
      })
      setCheckingPiece(null)
      setConfirming(false)
      setRecentKey(k => k + 1)
      await refetchPieces()
    } catch (e) {
      if (isUnknownOutcome(e)) {
        const before = checkingPiece.checkedQty
        const pieceId = checkingPiece.pieceId
        setCheckingPiece(null)
        setConfirming(false)
        setRecentKey(k => k + 1)
        let saved = false
        try {
          const fresh = await api.getTransferCheckPieces(selectedPf)
          saved = (fresh.find(p => p.pieceId === pieceId)?.checkedQty ?? before) - before === qty
        } catch { /* không tải lại được: coi là chưa rõ */ }
        if (!saved) setUnknownNote(`${checkingPiece.pieceName}: ${UNKNOWN_SAVED_TEXT}`)
        await refetchPieces()
      } else {
        setSaveError(e instanceof Error ? e.message : 'Không lưu được kết quả kiểm')
      }
    } finally {
      setSaving(false)
    }
  }

  // Phần còn lại cần kiểm (Vấn đề #12 audit 26/08 - trước đây ô này chỉ chặn <=0, không chặn vượt
  // phần còn lại, khiến "Đã kiểm" có thể hiện âm/vượt 100% nếu lỡ tay nhập quá).
  // Bị chặn bởi "Hiện có" (đã nhập đan/nhập nội bộ về) - không kiểm vượt số thực tế đã về.
  const remainingToCheck = checkingPiece
    ? Math.min(checkingPiece.totalQty, checkingPiece.readyQty) - checkingPiece.checkedQty
    : 0
  const popupQtyNum = Number(popupQty)
  const overRemaining = !!popupQty && popupQtyNum > remainingToCheck
  const workerBlock = fgWorkerBlockReason(fg.mode, 'TRANSFER_CHECK', fg.workers.length, workerId)
  const canConfirm = !!popupQty && popupQtyNum > 0 && !overRemaining && !saving && !workerBlock
  const selectedWorkerName = fg.workers.find(w => w.id === workerId)?.name ?? ''

  // ── Detail view ───────────────────────────────────────────────────────────────
  if (selectedPf) {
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

        {!readOnly && (
          <FgBatchEntry sku={selectedPf} itemRef={itemRef} pieces={pieces}
            onSaved={async () => { setRecentKey(k => k + 1); await refetchPieces() }} />
        )}

        {/* Detail table */}
        {piecesLoading ? <LoadingState /> : (
          <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, overflowX: 'auto' }}>
            <table style={{ width: '100%', minWidth: 600, borderCollapse: 'collapse', fontSize: 13, tableLayout: 'fixed' }}>
              <colgroup>
                <col />
                <col style={{ width: 80 }} />
                <col style={{ width: 80 }} />
                <col style={{ width: 72 }} />
                <col style={{ width: 60 }} />
                <col style={{ width: 100 }} />
              </colgroup>
              <thead>
                <tr style={{ background: 'var(--surface2)', textAlign: 'left' }}>
                  <th style={th}>Mảnh</th>
                  <th style={{ ...th, textAlign: 'right' }}>Tổng cần</th>
                  <th style={{ ...th, textAlign: 'right' }}>Hiện có</th>
                  <th style={{ ...th, textAlign: 'right' }}>Đã kiểm</th>
                  <th style={{ ...th, textAlign: 'right' }}>Lỗi</th>
                  <th style={th}></th>
                </tr>
              </thead>
              <tbody>
                {pieces.map(piece => {
                  const expanded = expandedPieceId === piece.pieceId
                  return (
                  <Fragment key={piece.pieceId}>
                  <tr style={{ borderTop: '1px solid var(--border)' }}>
                    <td style={{ ...td, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {piece.pieceName}
                    </td>
                    <td style={{ ...td, textAlign: 'right', color: 'var(--text2)' }}>{piece.totalQty}</td>
                    <td style={{ ...td, textAlign: 'right', color: 'var(--text2)' }}>{piece.readyQty}</td>
                    <td style={{ ...td, textAlign: 'right', fontWeight: 700, color: piece.checkedQty > 0 ? 'var(--fg-16a34a)' : 'var(--text)' }}>{piece.checkedQty}</td>
                    <td style={{ ...td, textAlign: 'right' }}>
                      {piece.defectCount > 0 ? (
                        <button onClick={() => setExpandedPieceId(expanded ? null : piece.pieceId)}
                          style={{ display: 'inline-flex', alignItems: 'center', gap: 3, fontWeight: 700, color: 'var(--fg-dc2626)', background: 'none', border: 'none', cursor: 'pointer', fontSize: 13 }}>
                          {piece.defectCount} {expanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                        </button>
                      ) : <span style={{ color: 'var(--text3)' }}>{piece.defectCount}</span>}
                    </td>
                    <td style={td}>
                      {readOnly ? (
                        <span style={{ color: 'var(--text3)', fontSize: 12 }}>—</span>
                      ) : piece.totalQty > 0 && piece.checkedQty >= piece.totalQty ? (
                        // Đã kiểm đủ toàn bộ số cần - không còn gì để kiểm, thay nút bằng nhãn thay vì để nút "Kiểm" mờ.
                        <span style={{ color: 'var(--fg-16a34a)', fontSize: 12, fontWeight: 600, whiteSpace: 'nowrap' }}>Đã kiểm đủ</span>
                      ) : (
                        <button
                          onClick={() => openPopup(piece)}
                          disabled={piece.checkedQty >= piece.readyQty}
                          title={piece.checkedQty >= piece.readyQty ? 'Chưa có hàng về để kiểm' : undefined}
                          style={{ opacity: piece.checkedQty >= piece.readyQty ? 0.45 : 1, padding: '4px 12px', fontSize: 12, fontWeight: 600, border: 'none', borderRadius: 6, background: 'var(--bg-e65100)', color: '#fff', cursor: 'pointer', whiteSpace: 'nowrap' }}
                        >
                          Kiểm
                        </button>
                      )}
                    </td>
                  </tr>
                  {expanded && (
                    <tr>
                      <td colSpan={6} style={{ padding: 0 }}>
                        <DefectListPanel defects={defectsForPiece(piece.pieceId)} onChanged={refetchDefects} />
                      </td>
                    </tr>
                  )}
                  </Fragment>
                  )
                })}
                {pieces.length === 0 && (
                  <tr>
                    <td colSpan={6} style={{ padding: 32, textAlign: 'center', color: 'var(--text3)' }}><div className="table-empty-msg">Chưa có mảnh nào để kiểm (SKU chưa được Sếp duyệt lệnh sản xuất)</div></td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Popup */}
        {checkingPiece && (
          <div
            onClick={e => { if (e.target === e.currentTarget && !saving) setCheckingPiece(null) }}
            style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.45)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
          >
            <div style={{ background: 'var(--surface)', borderRadius: 14, width: 'min(480px, calc(100vw - 32px))', maxHeight: '85vh', overflow: 'auto', boxShadow: '0 8px 40px rgba(0,0,0,.2)' }}>
              <div style={{ padding: '14px 18px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div style={{ fontSize: 15, fontWeight: 700 }}>Nhập kết quả kiểm - {checkingPiece.pieceName}</div>
                <button onClick={() => !saving && setCheckingPiece(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 4, display: 'flex' }}>
                  <X size={16} color="var(--text3)" />
                </button>
              </div>

              <div style={{ padding: '16px 18px' }}>
                <FgWorkerPicker kind="TRANSFER_CHECK" mode={fg.mode} workers={fg.workers} workerId={workerId} onChange={setWorkerId} />
                <label style={lbl}>Số lượng đã kiểm * <span style={{ fontWeight: 400, color: 'var(--text3)' }}>(còn lại {remainingToCheck})</span></label>
                <input
                  type="number" min={1} max={remainingToCheck}
                  value={popupQty}
                  onChange={e => setPopupQty(e.target.value)}
                  placeholder="Nhập số lượng"
                  style={{ ...inp, borderColor: overRemaining ? 'var(--fg-dc2626)' : undefined }}
                  autoFocus
                />
                {overRemaining && (
                  <div style={{ color: 'var(--fg-dc2626)', fontSize: 12, marginTop: 4 }}>
                    Vượt quá số lượng còn lại có thể kiểm ({remainingToCheck})
                  </div>
                )}

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 18, marginBottom: 10 }}>
                  <span style={lbl}>Lỗi phát hiện</span>
                  <button
                    onClick={addLoi}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '4px 10px', fontSize: 12, fontWeight: 600, border: '1px solid var(--border)', borderRadius: 6, background: 'var(--surface2)', color: 'var(--text2)', cursor: 'pointer' }}
                  >
                    <Plus size={13} /> Thêm lỗi
                  </button>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {loiEntries.map((entry, idx) => (
                    <div key={entry.id} style={{ border: '1px solid var(--border)', borderRadius: 8, padding: '10px 12px', background: 'var(--surface2)' }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                        <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--text3)' }}>Lỗi #{idx + 1}</span>
                        {loiEntries.length > 1 && (
                          <button onClick={() => removeLoi(entry.id)} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 2, display: 'flex' }}>
                            <X size={13} color="var(--text3)" />
                          </button>
                        )}
                      </div>
                      <input
                        value={entry.lyDo}
                        onChange={e => setLoiEntries(prev => prev.map(en => en.id === entry.id ? { ...en, lyDo: e.target.value } : en))}
                        placeholder="Lý do lỗi..."
                        style={{ ...inp, marginBottom: 8 }}
                      />
                      <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, color: entry.file ? 'var(--text)' : 'var(--text3)', cursor: 'pointer', padding: '5px 0' }}>
                        <ImageIcon size={14} />
                        <span style={{ textDecoration: 'underline', textDecorationStyle: 'dashed' }}>
                          {entry.file ? entry.file.name : 'Đính kèm ảnh lỗi'}
                        </span>
                        <input
                          type="file" accept="image/*"
                          onChange={e => setLoiEntries(prev => prev.map(en => en.id === entry.id ? { ...en, file: e.target.files?.[0] ?? null } : en))}
                          style={{ display: 'none' }}
                        />
                      </label>
                    </div>
                  ))}
                </div>

                {saveError && !confirming && <div style={{ color: 'var(--fg-c62828)', fontSize: 12, marginTop: 12 }}>{saveError}</div>}
                {workerBlock && !!popupQty && <div style={{ color: 'var(--text3)', fontSize: 12, marginTop: 10 }}>{workerBlock}</div>}
              </div>

              <div style={{ padding: '12px 18px', borderTop: '1px solid var(--border)', display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button
                  onClick={() => setCheckingPiece(null)}
                  disabled={saving}
                  style={{ padding: '7px 18px', fontSize: 13, fontWeight: 600, border: '1px solid var(--border)', borderRadius: 8, background: 'var(--surface2)', color: 'var(--text)', cursor: saving ? 'not-allowed' : 'pointer' }}
                >Hủy</button>
                <button
                  onClick={handleConfirm}
                  disabled={!canConfirm}
                  style={{ padding: '7px 18px', fontSize: 13, fontWeight: 600, border: 'none', borderRadius: 8, background: canConfirm ? 'var(--bg-e65100)' : 'var(--surface2)', color: canConfirm ? '#fff' : 'var(--text3)', cursor: canConfirm ? 'pointer' : 'not-allowed' }}
                >{saving ? 'Đang lưu...' : fgSaveLabel(fg.mode, selectedWorkerName)}</button>
              </div>
            </div>
          </div>
        )}

        {confirming && checkingPiece && selectedPf && (
          <FgConfirmDialog
            input={{ workerName: selectedWorkerName, piCode: poInfoFor(selectedPf)?.piCode ?? '', sku: selectedPf.mfgProduct?.factoryCode ?? '', pieceName: checkingPiece.pieceName, qty: popupQtyNum, unit: 'mảnh', defectCount: loiEntries.filter(e => e.lyDo.trim()).length }}
            busy={saving} error={saveError}
            onConfirm={() => { void doSave() }} onBack={() => { setConfirming(false); setSaveError('') }}
          />
        )}

        {!readOnly && <FgRecentList kind="TRANSFER_CHECK" reloadKey={recentKey} />}
      </div>
    )
  }

  // ── List view ─────────────────────────────────────────────────────────────────
  // Chỉ liệt kê PO/SKU/hạn giao - số liệu tiến độ (tổng/đã kiểm/lỗi) cần gọi API riêng cho từng
  // SKU nên chỉ tải khi bấm vào xem chi tiết, tránh N lần gọi API cho mỗi dòng trong danh sách.
  return (
    <div>
      <h2 style={{ ...pageTitle, margin: 0 }}>Chuyền kiểm</h2>
      <p style={{ ...pageSubtitle, marginBottom: 'var(--space-5)' }}>
        {readOnly ? 'Nhấn vào dòng để xem chi tiết mảnh (chỉ xem)' : 'Nhấn vào dòng để xem chi tiết mảnh và nhập kết quả kiểm'}
      </p>
      <OtherWarehouseLenhNote scope={warehouseScope} rows={otherWarehouseRows} />

      {isLoading ? <LoadingState /> : skusError ? <LoadErrorState error={skusError} onRetry={refetchSkus} /> : isMobile ? (
        <MobileListCards emptyText="Không có lệnh nào" items={active.map(pf => ({ key: productionOrderRowKey(pf), onClick: () => setSelectedPf(pf), title: <><b>{pf.mfgProduct?.factoryCode}</b>{pf.mfgProduct?.name && <span style={{ color: 'var(--text3)' }}> — {pf.mfgProduct.name}</span>} <MaterialChoiceTags wire={pf.wireMaterial} cushion={pf.cushionMaterial} /></>, meta: [{ label: 'PO', value: poInfoFor(pf)?.poCode ?? '—' }, { label: 'Lệnh', value: <LenhCode piCode={poInfoFor(pf)?.piCode} fallback="Chưa gắn đơn hàng" /> }, { label: 'Hạn giao', value: poInfoFor(pf)?.deliveryDate ? format(new Date(poInfoFor(pf)!.deliveryDate!), 'dd/MM/yyyy') : '—' }] }))} />
      ) : (
        <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, overflow: 'hidden' }}>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', minWidth: 600, borderCollapse: 'collapse', fontSize: 13, tableLayout: 'fixed' }}>
              <colgroup>
                <col style={{ width: 100 }} />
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
                    <td style={{ ...td, color: 'var(--text3)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {poInfoFor(pf)?.poCode ?? '—'}
                    </td>
                    <td style={{ ...td, fontWeight: 600, color: 'var(--text3)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      <LenhCode piCode={poInfoFor(pf)?.piCode} fallback="Chưa gắn đơn hàng" />
                    </td>
                    <td style={{ ...td, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      <span style={{ fontWeight: 600 }}>{pf.mfgProduct?.factoryCode}</span>
                      {pf.mfgProduct?.name && (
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
                {active.length === 0 && (
                  <tr>
                    <td colSpan={4} style={{ padding: 32, textAlign: 'center', color: 'var(--text3)' }}><div className="table-empty-msg">Không có lệnh nào</div></td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {!readOnly && <FgRecentList kind="TRANSFER_CHECK" reloadKey={recentKey} />}
    </div>
  )
}

const th:  React.CSSProperties = { padding: '9px 12px', fontWeight: 600, fontSize: 12, color: 'var(--text2)' }
const td:  React.CSSProperties = { padding: '8px 12px', color: 'var(--text)' }
const lbl: React.CSSProperties = { display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text2)', marginBottom: 4 }
const inp: React.CSSProperties = { width: '100%', padding: '8px 10px', border: '1px solid var(--border)', borderRadius: 8, fontSize: 13, background: 'var(--surface)', color: 'var(--text)', boxSizing: 'border-box' }
