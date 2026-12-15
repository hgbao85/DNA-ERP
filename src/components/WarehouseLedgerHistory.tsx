'use client'

/**
 * Lịch sử nhập xuất kho (sổ kho) của ĐÚNG 1 kho - đọc thẳng `stock_ledger`, sổ cái bút toán kép
 * duy nhất của hệ thống (mọi luồng nghiệp vụ đều ghi vào đây qua StockLedgerService.postEntry:
 * mua hàng, xuất sắt cho Phôi, xuất vật tư hàn/sơn, chuyển kho nội bộ, KCS phế, điều chỉnh tay...).
 *
 * KHÔNG tự gom lịch sử từ từng màn nghiệp vụ riêng lẻ (warehouse-transfers/packaging-issues/...) -
 * làm vậy vừa sót luồng vừa lệch số; sổ cái là nguồn duy nhất đúng.
 *
 * Cột: Thời gian · Lệnh sản xuất · Mã đơn hàng (PO) · Từ · Đến · Mặt hàng · Số lượng · Ghi chú.
 * Cặp Từ/Đến cũng chính là "vì việc gì" nhờ 4 kho ẢO - SUPPLIER→kho = mua về, kho→PRODUCTION =
 * xuất cho sản xuất, kho→SCRAP = phế liệu, OPENING_BALANCE↔kho = tồn đầu kỳ/sửa tay, kho↔kho vật
 * lý = chuyển kho nội bộ.
 *
 * KHÔNG có cột "Người thực hiện" (bỏ hẳn 2026-09-12, theo yêu cầu người dùng - thấy thừa vì phần
 * lớn trùng lặp với chính tên kho đang xem ở cột Từ/Đến). Riêng dòng điều chỉnh / kiểm kê / tồn đầu kỳ (18/11/2026) hiện
 * "Người sửa: <tên>" ngay trong ô Ghi chú (`createdByName`, xem warehouseLedgerModel.nguoiSuaCuaDong); dòng không có
 * người (tồn đầu kỳ do hệ thống ghi, bút toán cũ) hiện "Người sửa: —". Dòng nhập / xuất / chuyển / KCS không hiện tên.
 *
 * KHÔNG có cột "Trạng thái" và KHÔNG gộp phiếu chuyển kho bị TỪ CHỐI vào đây (bỏ hẳn 2026-09-12,
 * theo phản hồi trực tiếp của Sếp qua quản lý: "lịch sử chỉ ghi lại những lần xuất, nhập
 * được chấp nhận - nếu từ chối thì không cần thêm vào lịch sử"). Trước đó có 1 bản đã gộp cả phiếu
 * bị từ chối kèm cột Trạng thái riêng theo yêu cầu người dùng lúc đó - Sếp duyệt lại và chốt bỏ,
 * quay về đúng ý nghĩa sổ CÁI: chỉ ghi bút toán đã THẬT SỰ xảy ra. Phiếu bị từ chối (không sinh
 * bút toán, xem WarehouseTransfersService.confirm()/reject()) xem lại ở "Nhập nội bộ" (hộp thư
 * PENDING) - không có màn lịch sử riêng cho từ chối nữa, đúng ý Sếp.
 *
 * Cột "Lệnh sản xuất"/"Mã đơn hàng (PO)" (2026-09-12, theo yêu cầu Sếp qua quản lý) - 2 mã
 * KHÁC NHAU, đừng nhầm:
 *  - "Lệnh sản xuất" = `refCode` (mã phiếu chuyển kho, chỉ WAREHOUSE_TRANSFER) hoặc `piCode`
 *    (ProductionInvoice.code, vd "PI-2026-005" - "Lệnh sản xuất" TRONG TOÀN HỆ THỐNG LÀ PI, xem
 *    nhãn "Lệnh sản xuất (PI)" ở Admin). KHÔNG phải `ProductionOrder.poNumber` - mã đó chỉ dùng
 *    nội bộ tra cứu, KHÔNG hiển thị cho người dùng (quy ước toàn hệ thống, xem
 *    InspectionContext.tsx). Ban đầu cột này chỉ ĐỔI TÊN nhãn mà giữ nguyên nội dung cũ (hiện loại
 *    Nghiệp vụ như "Tiêu hao đoạn sắt"/"Mua hàng"...) - Sếp phản hồi lại đúng là SAI vì nhìn giống
 *    dữ liệu rác, nên sửa lại hiện `piCode` thật.
 *  - "Mã đơn hàng (PO)" = `poCode` (SalesOrder.orderCode) của Lệnh sản xuất đó.
 * Cả 2 đều tra được cho bút toán xuất phát từ 1 Lệnh sản xuất cụ thể (xuất vật tư, tiêu hao đoạn
 * sắt, xuất bao bì, tiêu hao vật tư TP, xuất đan, xuất sắt) - xem BE
 * StockLedgerService.fetchPiCodes()/fetchPoCodes(). KHÔNG kèm nhãn loại nghiệp vụ (vd "Tiêu hao
 * đoạn sắt") dưới mã - có ở bản sửa (e) nhưng bỏ hẳn ngay sau đó (2026-09-12, theo yêu cầu người
 * dùng - thấy không cần thiết); ô "Lệnh sản xuất" giờ CHỈ hiện đúng 1 dòng mã (hoặc "—").
 * null cho bút toán không gắn đơn hàng/Lệnh sản
 * xuất nào (mua hàng, chuyển kho nội bộ, KCS phế, điều chỉnh tay) - riêng `poCode` còn null thêm
 * khi PI nguồn là PI gộp nhiều đơn (`piCode` vẫn có vì PI luôn có `code` bất kể gộp hay không).
 */

import { useState } from 'react'
import { useFetch } from '../hooks/useFetch'
import { getStockLedger, type BeStockLedgerEntry } from '../services/stock-api'
import { segmentStepsLabel } from '../services/segment-stock-api'
import LoadingState from './LoadingState'
import { tableWrap, tbl, compactTh as th, compactTd as td, emptyBox, tableScrollBox, stickyHeaderRow } from '../styles/table'
import LenhCode from './LenhCode'
import MobileListCards from './MobileListCards'
import { chuNguoiSuaHienThi } from './warehouseLedgerModel'
import { useIsMobile } from '../hooks/useMediaQuery'
import { fmtQty } from '../utils/numberFormat'
import { Segmented, mutedText } from '../modules/pages/Boss/bossUi'

type Dir = 'ALL' | 'IN' | 'OUT'

/**
 * Tên hiển thị cho 4 kho ẢO (không có tồn vật lý, chỉ là điểm đối ứng bút toán). Tên thật trong DB
 * mang chữ "(ảo)" + cách gọi kỹ thuật ("Đối ứng tồn kho ban đầu/điều chỉnh (ảo)") - đúng cho Admin
 * nhưng vô nghĩa với thủ kho đang đọc sổ, nên đổi sang cách gọi theo NGHIỆP VỤ. Kho vật lý giữ
 * nguyên tên thật.
 */
const VIRTUAL_WAREHOUSE_LABEL: Record<string, string> = {
  SUPPLIER: 'Nhà cung cấp',
  PRODUCTION: 'Xưởng sản xuất',
  SCRAP: 'Phế liệu',
  OPENING_BALANCE: 'Cân đối tồn kho',
}

/** Kho ảo PRODUCTION gom mọi luồng "vào/ra xưởng" - nói rõ ĐÚNG TỔ nào thì đọc mới có nghĩa
 *  ("Đến: Tổ Phôi" thay vì "Đến: Xưởng sản xuất"). Ưu tiên `refStage` BE tra được từ bản ghi nguồn;
 *  refType không có cột stage thì tổ là cố định theo nghiệp vụ (bảng dưới). */
const TEAM_BY_STAGE: Record<string, string> = {
  PHOI: 'Tổ Phôi',
  HAN: 'Tổ Hàn',
  SON: 'Tổ Sơn',
  DAN: 'Điểm đan',
}

const TEAM_BY_REF_TYPE: Record<string, string> = {
  STEEL_ISSUE: 'Tổ Phôi',
  MATERIAL_YIELD_CONSUME: 'Tổ Phôi',
  WEAVING_ISSUE_MATERIAL: 'Điểm đan',
  WEAVING_ISSUE: 'Điểm đan',
  PACKAGING_ISSUE: 'Tổ đóng gói',
  FRAME_OUTPUT: 'Tổ Phôi',
  // Tồn đoạn theo lệnh (13/11/2026): đoạn đủ công đoạn + KCS đạt từ Tổ Phôi vào kho (âm = tính lại giảm).
  SEGMENT_PRODUCE: 'Tổ Phôi',
  // Huỷ lệnh đợt 2 - Q3 (24/11/2026): tổ cắt trả cây chưa cắt của SKU đã huỷ về kho Phôi.
  STEEL_RETURN: 'Tổ Phôi',
}

function whLabel(code: string, name: string, e: BeStockLedgerEntry): string {
  if (code !== 'PRODUCTION') return VIRTUAL_WAREHOUSE_LABEL[code] ?? name
  return (e.refStage ? TEAM_BY_STAGE[e.refStage] : undefined)
    ?? TEAM_BY_REF_TYPE[e.refType]
    ?? VIRTUAL_WAREHOUSE_LABEL.PRODUCTION
}

const DIR_OPTIONS: { value: Dir; label: string }[] = [
  { value: 'ALL', label: 'Tất cả' },
  { value: 'IN',  label: 'Nhập kho' },
  { value: 'OUT', label: 'Xuất kho' },
]

/** Mặt hàng của 1 bút toán - đúng 1 trong 4 chân hàng (XOR ở DB). Kho phôi sơn hàn còn có dòng
 *  "đoạn sắt" (sắt đã cắt); kho thành phẩm mới có dòng mảnh/thành phẩm. */
function itemOf(e: BeStockLedgerEntry): { code: string; name: string; unit: string } {
  if (e.materialId) {
    return {
      code: e.materialCode ?? '—',
      // Sắt cây cùng mã nhưng khác chiều dài là 2 lô tồn RIÊNG - phải hiện chiều dài mới đọc đúng.
      // Nệm cùng màu khác quy cách cũng là các lô riêng - ghi quy cách để đọc đúng lần nhập/xuất nào là quy cách nào.
      name: [
        e.materialName ?? '',
        e.stockLengthMm > 0 ? `cây ${e.stockLengthMm.toLocaleString('vi-VN')}mm` : null,
        e.spec ? e.spec : null,
      ].filter(Boolean).join(' · '),
      unit: e.materialUnit ?? '',
    }
  }
  if (e.segmentSpecId) {
    const code = e.segmentSpecLabel ?? '—'
    // Mã đoạn = cỡ đoạn + bộ công đoạn: "SAT-005 @ 460mm · Dập" (dòng trơn cũ không ghi thêm gì).
    return { code: e.segmentSteps ? `${code} · ${segmentStepsLabel(e.segmentSteps)}` : code, name: 'Đoạn sắt đã cắt', unit: 'đoạn' }
  }
  if (e.pieceId) return { code: e.pieceCode ?? '—', name: 'Mảnh', unit: 'cái' }
  if (e.productVariantId) return { code: e.productVariantLabel ?? '—', name: 'Thành phẩm', unit: 'cái' }
  return { code: '—', name: '', unit: '' }
}

type Row = { key: string; date: string; isIn: boolean; e: BeStockLedgerEntry }

export default function WarehouseLedgerHistory({ warehouseId, warehouseCode }: {
  warehouseId: string
  /** Dùng để biết bút toán là NHẬP hay XUẤT của chính kho này (kho đích === mình → nhập). */
  warehouseCode: string
}) {
  const { data: entries, isLoading, error } = useFetch<BeStockLedgerEntry[]>(
    () => getStockLedger({ warehouseId }), [warehouseId],
  )
  const [dir, setDir] = useState<Dir>('ALL')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const isMobile = useIsMobile()

  const rows: Row[] = (entries ?? []).map(e => ({
    key: `l-${e.id}`, date: e.createdAt, isIn: e.toWarehouseCode === warehouseCode, e,
  }))
  const filtered = rows.filter(r => {
    if (dir === 'IN' && !r.isIn) return false
    if (dir === 'OUT' && r.isIn) return false
    if (dateFrom && r.date < dateFrom) return false
    if (dateTo && r.date > dateTo + 'T23:59:59') return false
    return true
  })
  const hasFilter = dir !== 'ALL' || !!dateFrom || !!dateTo

  if (isLoading) return <LoadingState />
  if (error) return <div style={{ ...emptyBox, color: 'var(--fg-dc2626)' }}>Lỗi tải sổ kho: {error}</div>

  return (
    <div>
      <div style={{
        display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14, padding: '10px 14px',
        background: 'var(--surface2)', border: '1px solid var(--border)', borderRadius: 10, flexWrap: 'wrap',
      }}>
        {/* Lọc cấp 2 = Segmented ở cả máy tính lẫn điện thoại (gói 4, 11/12/2026). */}
        <Segmented ariaLabel="Lọc nhập / xuất" value={dir} onChange={setDir}
          items={DIR_OPTIONS.map(o => ({ key: o.value, label: o.label }))} />
        {isMobile ? (
          <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8 }}>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0, ...mutedText, fontWeight: 600 }}>
                Từ ngày
                <input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)}
                  style={{ padding: '5px 8px', fontSize: 13, height: 36, boxSizing: 'border-box', width: '100%', minWidth: 0, border: '1px solid var(--border)', borderRadius: 6, background: 'var(--surface)', color: 'var(--text)' }} />
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0, ...mutedText, fontWeight: 600 }}>
                đến
                <input type="date" value={dateTo} onChange={e => setDateTo(e.target.value)}
                  style={{ padding: '5px 8px', fontSize: 13, height: 36, boxSizing: 'border-box', width: '100%', minWidth: 0, border: '1px solid var(--border)', borderRadius: 6, background: 'var(--surface)', color: 'var(--text)' }} />
              </label>
            </div>
            {hasFilter && (
              <button onClick={() => { setDir('ALL'); setDateFrom(''); setDateTo('') }}
                style={{ fontSize: 12, fontWeight: 600, minHeight: 36, padding: '3px 10px', borderRadius: 6, border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--fg-dc2626)', cursor: 'pointer' }}>
                ✕ Xóa bộ lọc
              </button>
            )}
          </div>
        ) : (
        <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          {hasFilter && (
            <button onClick={() => { setDir('ALL'); setDateFrom(''); setDateTo('') }}
              style={{ fontSize: 12, fontWeight: 600, minHeight: 32, padding: '3px 10px', borderRadius: 6, border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--fg-dc2626)', cursor: 'pointer' }}>
              ✕ Xóa bộ lọc
            </button>
          )}
          <span style={{ fontSize: 11, color: 'var(--text3)', fontWeight: 600 }}>Từ ngày</span>
          <input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)}
            style={{ padding: '5px 8px', fontSize: 13, height: 36, boxSizing: 'border-box', border: '1px solid var(--border)', borderRadius: 6, background: 'var(--surface)', color: 'var(--text)', width: 'auto', minWidth: 0, flex: '1 1 120px' }} />

          <span style={{ fontSize: 11, color: 'var(--text3)', fontWeight: 600 }}>đến</span>
          <input type="date" value={dateTo} onChange={e => setDateTo(e.target.value)}
            style={{ padding: '5px 8px', fontSize: 13, height: 36, boxSizing: 'border-box', border: '1px solid var(--border)', borderRadius: 6, background: 'var(--surface)', color: 'var(--text)', width: 'auto', minWidth: 0, flex: '1 1 120px' }} />

        </div>
        )}
      </div>

      {isMobile ? (
        <MobileListCards
          emptyText={rows.length === 0 ? 'Kho này chưa có giao dịch nhập xuất nào.' : 'Không có giao dịch khớp bộ lọc.'}
          items={filtered.map(r => {
            const { e, isIn } = r
            const item = itemOf(e)
            const lenh = e.refCode ?? e.piCode
            const nguoiSua = chuNguoiSuaHienThi(e)
            const gio = new Date(e.createdAt).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' })
            return {
              key: r.key,
              title: (
                <>
                  <div style={{ fontWeight: 700 }}>{item.code}</div>
                  {item.name && <div style={{ ...mutedText, fontWeight: 400 }}>{item.name}</div>}
                </>
              ),
              aside: (
                <span style={{ color: isIn ? 'var(--fg-15803d)' : 'var(--fg-c2410c)', fontWeight: 700 }}>
                  {isIn ? '+' : '−'}{fmtQty(e.qty)}
                  {item.unit && <span style={{ fontWeight: 400, color: 'var(--text3)', fontSize: 12 }}> {item.unit}</span>}
                </span>
              ),
              subtitle: (
                <>
                  {gio}
                  {lenh && <> · <span style={{ fontWeight: 600, color: 'var(--text2)' }}>{e.refCode ?? <LenhCode piCode={e.piCode} />}</span></>}
                  {e.poCode && <> · <span style={{ fontWeight: 600 }}>{e.poCode}</span></>}
                </>
              ),
              // Từ → Đến và Ghi chú mỗi thứ một hàng rộng 100% (không bó trong nửa cột).
              footer: (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12.5 }}>
                  <div><span style={mutedText}>Từ → Đến: </span>{whLabel(e.fromWarehouseCode, e.fromWarehouseName, e)} → {whLabel(e.toWarehouseCode, e.toWarehouseName, e)}</div>
                  {(e.note || nguoiSua) && (
                    <div><span style={mutedText}>Ghi chú: </span>{e.note || '—'}{nguoiSua && <div style={{ fontSize: 12, color: 'var(--text2)' }}>{nguoiSua}</div>}</div>
                  )}
                </div>
              ),
            }
          })}
        />
      ) : (
      <div style={{ ...tableWrap, ...tableScrollBox }}>
        <table style={{ ...tbl, minWidth: 1080, tableLayout: 'fixed' }}>
          <colgroup>
            <col style={{ width: 120 }} />
            <col style={{ width: 140 }} />
            <col style={{ width: 160 }} />
            <col style={{ width: 120 }} />
            <col style={{ width: 120 }} />
            <col style={{ width: 170 }} />
            <col style={{ width: 100 }} />
            <col style={{ minWidth: 200 }} />
          </colgroup>
          <thead>
            <tr style={{ ...stickyHeaderRow, textAlign: 'left' }}>
              <th style={th}>Thời gian</th>
              <th style={{ ...th, whiteSpace: 'nowrap' }}>Lệnh sản xuất</th>
              <th style={{ ...th, whiteSpace: 'nowrap' }}>Mã đơn hàng (PO)</th>
              <th style={th}>Từ</th>
              <th style={th}>Đến</th>
              <th style={th}>Mặt hàng</th>
              <th style={{ ...th, textAlign: 'right' }}>Số lượng</th>
              <th style={th}>Ghi chú</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map(r => {
              const { e, isIn } = r
              const item = itemOf(e)
              return (
                <tr key={r.key} style={{ borderTop: '1px solid var(--border)' }}>
                  <td style={{ ...td, whiteSpace: 'nowrap', color: 'var(--text3)', fontSize: 12 }}>
                    {new Date(e.createdAt).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' })}
                  </td>
                  {/* Mã THẬT khi có: mã phiếu chuyển kho (refCode) hoặc mã Lệnh sản xuất/PI
                      (piCode, KHÁC ProductionOrder.poNumber - mã đó chỉ tra cứu nội bộ, không
                      hiển thị) - "—" khi bút toán không gắn Lệnh sản xuất/phiếu nào (mua hàng,
                      điều chỉnh tay...). KHÔNG kèm nhãn loại nghiệp vụ (bỏ hẳn 2026-09-12, theo
                      yêu cầu người dùng - thấy không cần thiết). */}
                  <td style={{ ...td, fontWeight: 600, whiteSpace: 'nowrap', color: (e.refCode ?? e.piCode) ? undefined : 'var(--text3)' }}>
                    {e.refCode ?? <LenhCode piCode={e.piCode} />}
                  </td>
                  <td style={{ ...td, fontWeight: e.poCode ? 600 : undefined, whiteSpace: 'nowrap', color: e.poCode ? undefined : 'var(--text3)' }}>
                    {e.poCode ?? '—'}
                  </td>
                  <td style={{ ...td, fontSize: 12, color: 'var(--text2)' }}>
                    {whLabel(e.fromWarehouseCode, e.fromWarehouseName, e)}
                  </td>
                  <td style={{ ...td, fontSize: 12, color: 'var(--text2)' }}>
                    {whLabel(e.toWarehouseCode, e.toWarehouseName, e)}
                  </td>
                  <td style={td}>
                    <div style={{ fontWeight: 600 }}>{item.code}</div>
                    {item.name && <div style={{ fontSize: 11, color: 'var(--text3)' }}>{item.name}</div>}
                  </td>
                  <td style={{ ...td, textAlign: 'right', fontWeight: 700, whiteSpace: 'nowrap', color: isIn ? 'var(--fg-15803d)' : 'var(--fg-c2410c)' }}>
                    {isIn ? '+' : '−'}{fmtQty(e.qty)}
                    {item.unit && <span style={{ fontWeight: 400, color: 'var(--text3)', fontSize: 11 }}> {item.unit}</span>}
                  </td>
                  <td style={{ ...td, fontSize: 12, color: 'var(--text2)' }} title={e.note || undefined}>
                    <div style={{ display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden', overflowWrap: 'anywhere' }}>{e.note || '—'}</div>
                    {chuNguoiSuaHienThi(e) && <div style={{ fontSize: 11 }}>{chuNguoiSuaHienThi(e)}</div>}
                  </td>
                </tr>
              )
            })}
            {filtered.length === 0 && (
              <tr><td colSpan={8} style={{ ...td, textAlign: 'center', color: 'var(--text3)', padding: 28 }}>
                {rows.length === 0 ? 'Kho này chưa có giao dịch nhập xuất nào.' : 'Không có giao dịch khớp bộ lọc.'}
              </td></tr>
            )}
          </tbody>
        </table>
      </div>
      )}
    </div>
  )
}
