'use client'

/**
 * Kho phôi: 2 mục, tồn đoạn đã cắt và cây lẻ chưa cắt.
 *
 * Đoạn - 13/11/2026 (nghiệp vụ trả lời 11 câu tồn đoạn): tồn đoạn quản theo MÃ ĐOẠN (cỡ đoạn + bộ công đoạn: trơn / dập / tán…), theo kho
 * Phôi của TỪNG XƯỞNG, và giữ theo LỆNH - đọc GET /segment-stock/balances:
 *  - Tồn = đoạn thật trong kho; Giữ cho lệnh = đoạn đủ công đoạn + KCS đạt của các lệnh đang chạy, chờ Hàn / Sơn dùng;
 *    Dư = tồn - giữ, đoạn cắt vượt chung của xưởng, chia cho lệnh sau.
 *  - Phôi KCS đạt thì đoạn tự vào tồn; Hàn / Sơn báo thì tự trừ phần giữ của lệnh (thủ kho không nhập tay, chỉ chỉnh khi kiểm kê).
 * Trước đây trang đọc /stock-quant và parse nhãn "{mã} @ {n}mm": cỡ có số lẻ (vd 452.5 mm) bị bỏ, dòng ≤ 0 bị ẩn (số âm cũ không
 * lộ ra), cùng cỡ khác công đoạn bị trộn - đã bỏ.
 *
 * Cây lẻ - 29/12/2026: cây khác chiều dài chuẩn (GET /phoi-offcuts), gồm khúc thừa thống kê Phôi nhập tay để phần cắt dùng tiếp.
 * Thay mục "Đoạn thừa (đầu mẩu)" cũ: mục đó chờ đoạn dài 0 mm, mà BE không nhận đoạn dài 0 nên luôn trống.
 */
import { useMemo, useState } from 'react'
import { useAuth } from '../../../context/AuthContext'
import { useFetch } from '../../../hooks/useFetch'
import * as api from '../../../services/api'
import type { BeSegmentBalance } from '../../../services/segment-stock-api'
import type { BePhoiOffcutRow, BePhoiOffcuts } from '../../../services/phoi-offcuts-api'
import type { BeWarehouse } from '../../../services/warehouses-api'
import LoadingState from '../../../components/LoadingState'
import Modal from '../../../components/Modal'
import { btnSecondary } from '../../../styles/buttons'
import Button, { buttonStyle } from '../../../components/ui/Button'
import { fmtQty } from '../../../utils/numberFormat'
import { useIsMobile } from '../../../hooks/useMediaQuery'
import { num, mutedText, wrapText, NoteList, Segmented, BossPageHeader } from '../Boss/bossUi'
import { errMsg } from '../../../utils/errors'
import LoadErrorState from '../../../components/LoadErrorState'
import EmptyState from '../../../components/EmptyState'
import { useRealtimeRefetch } from '../../../realtime/hooks'
import { warehouseKindOf } from '../../../utils/warehouseKinds'
import { canhBaoKhoPhoi, CANH_BAO_DU_AM, CANH_BAO_TON_AM, chonKhoMacDinh, khoPhoiThat, khoPhoiTuSoDu, trangThaiTaiKhoPhoi } from './khoPhoiModel'
import NhapKhucThuaModal from './NhapKhucThuaModal'

const th: React.CSSProperties = { padding: '10px 14px', fontSize: 12, fontWeight: 600, color: 'var(--text2)', textAlign: 'left', whiteSpace: 'nowrap' }
const thR: React.CSSProperties = { ...th, textAlign: 'right' }
const td: React.CSSProperties = { padding: '11px 14px', fontSize: 13 }
const tdR: React.CSSProperties = { ...td, textAlign: 'right', whiteSpace: 'nowrap' }
// overflowX (không cắt): bảng vừa điện thoại, khung chỉ cuộn nếu nội dung thật sự dài.
const card: React.CSSProperties = { background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, overflowX: 'auto' }

type Tab = 'doan' | 'cayLe'

const fmt = (n: number) => fmtQty(n, 4)
const fmtMm = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 1 })

/** 1 dòng tồn trên bảng: 1 mã đoạn, hoặc 1 loại cây lẻ (loại sắt + chiều dài). */
interface DongTon {
  key: string
  ten: string
  kho: string
  donVi: string
  ton: number
  giu: number
  du: number
  soLenhGiu: number
  /** Hiện khi số đếm ít hơn phần đang giữ. */
  neuThieu: string
  /** Có thì dòng có nút Kiểm kê: ghi SỐ ĐẾM, BE so với số đang thấy rồi tự tính phần chênh. */
  ghiSoDem?: (soDem: number, ghiChu: string) => Promise<unknown>
}

const dongDoan = (r: BeSegmentBalance, kiemKe: boolean): DongTon => ({
  key: `${r.segmentSpecId}|${r.segmentSteps}`,
  ten: `${r.materialCode} — đoạn ${fmtMm(r.cutLengthMm)}mm · ${r.segmentStepsLabel}`,
  kho: r.warehouseName,
  donVi: 'cái',
  ton: r.onHandQty,
  giu: r.heldQty,
  du: r.surplusQty,
  soLenhGiu: r.holdingOrderCount,
  neuThieu: 'Số đếm ít hơn phần đang giữ cho lệnh — Hàn / Sơn sẽ thiếu đoạn (ghi sổ báo vượt).',
  ghiSoDem: kiemKe ? (countedQty, note) => api.stocktakeSegment({
    warehouseId: r.warehouseId, segmentSpecId: r.segmentSpecId, segmentSteps: r.segmentSteps, countedQty, expectedCurrentQty: r.onHandQty, note,
  }) : undefined,
})

const dongCayLe = (r: BePhoiOffcutRow): DongTon => ({
  key: `${r.materialId}|${r.stockLengthMm}`,
  ten: `${r.label} — cây ${fmtMm(r.stockLengthMm)}mm`,
  kho: r.warehouseName,
  donVi: 'cây',
  ton: r.qty,
  giu: r.heldQty,
  du: r.qty - r.heldQty,
  soLenhGiu: 0,
  neuThieu: 'Số đếm ít hơn phần đang giữ cho lệnh, lệnh đó sẽ thiếu cây.',
  ghiSoDem: r.canCount ? (countedBarCount, note) => api.countPhoiOffcut({
    warehouseId: r.warehouseId, materialId: r.materialId, stockLengthMm: r.stockLengthMm, countedBarCount, expectedBarCount: r.qty, note,
  }) : undefined,
})

/**
 * canStocktake: thủ kho kho Phôi (InboundWarehouseApp, tab "Tồn đoạn") - mỗi dòng đoạn có nút Kiểm kê (nhập số đếm, ghi phần chênh).
 *   Cây lẻ không theo cờ này: ai nhập / kiểm kê được do BE trả (thống kê Phôi cũng nhập được khúc thừa).
 * lockedWarehouseCode: chỉ hiện đúng kho của thủ kho (không có ô chọn kho).
 * allPhoiWarehouses: màn Admin "Tồn đoạn kho Phôi" - ô chọn kho lấy mọi kho Phôi thật đang hoạt động (GET /warehouses), kể cả kho
 * chưa có dòng đoạn. Tắt (mặc định): danh sách kho lấy từ các dòng tồn đoạn như trước.
 */
export default function KhoPhoiPage({ canStocktake = false, lockedWarehouseCode, allPhoiWarehouses = false, embedded = false }: { canStocktake?: boolean; lockedWarehouseCode?: string; allPhoiWarehouses?: boolean; embedded?: boolean } = {}) {
  const { user } = useAuth()
  const [tab, setTab] = useState<Tab>('doan')
  const [pickedCode, setWarehouseCode] = useState<string | null>(null)

  const { data: balances, isLoading, error, refetch } = useFetch<BeSegmentBalance[]>(() => api.getSegmentBalances(), [])
  // Thủ kho Hàn (bật giao nhận giữa tổ, nghiệp vụ 27/11): cùng màn, đổi tiêu đề / lời dẫn; tổ Hàn không giữ cây lẻ.
  const laKhoHan = warehouseKindOf(lockedWarehouseCode) === 'HAN'
  const { data: offcuts, isLoading: offcutLoading, error: offcutError, refetch: refetchOffcuts } = useFetch<BePhoiOffcuts | null>(
    () => (laKhoHan ? Promise.resolve(null) : api.getPhoiOffcuts()), [laKhoHan])
  // Realtime: tồn kho đổi (KCS đạt, Hàn / Sơn báo, chuyển, kiểm kê) -> làm mới ngay.
  const taiLai = () => { refetch(); refetchOffcuts() }
  useRealtimeRefetch(['stock'], taiLai)
  const { data: allWh, isLoading: whLoading, error: whError, refetch: refetchWh } = useFetch<BeWarehouse[]>(
    () => (allPhoiWarehouses ? api.getWarehouses() : Promise.resolve([])), [allPhoiWarehouses])

  // Mặc định: kho duy nhất người xem được nhập (thống kê Phôi), rồi kho đang được gán, rồi kho đầu tiên.
  const warehouses = useMemo(
    () => (allPhoiWarehouses ? khoPhoiThat(allWh) : khoPhoiTuSoDu([
      ...(balances ?? []), ...(offcuts?.rows ?? []),
      ...(offcuts?.editableWarehouses ?? []).map(w => ({ warehouseCode: w.code, warehouseName: w.name })),
    ])),
    [allPhoiWarehouses, allWh, balances, offcuts])
  const [kiemKe, setKiemKe] = useState<DongTon | null>(null)
  const [dangNhap, setDangNhap] = useState(false)
  const nhapDuoc = offcuts?.editableWarehouses ?? []
  const warehouseCode = chonKhoMacDinh({
    locked: lockedWarehouseCode, picked: pickedCode, options: warehouses,
    userScope: nhapDuoc.length === 1 ? nhapDuoc[0].code : user?.warehouseScope,
  })

  const doan = useMemo(() => (balances ?? [])
    .filter(b => b.warehouseCode === warehouseCode && (b.onHandQty !== 0 || b.heldQty !== 0))
    .sort((a, b) => a.materialCode.localeCompare(b.materialCode) || b.cutLengthMm - a.cutLengthMm || a.segmentSteps.localeCompare(b.segmentSteps)),
  [balances, warehouseCode])
  const cayLe = useMemo(() => (offcuts?.rows ?? []).filter(r => r.warehouseCode === warehouseCode), [offcuts, warehouseCode])
  const khoNhap = nhapDuoc.find(w => w.code === warehouseCode)

  const tongDoan = doan.reduce((s, r) => s + r.onHandQty, 0)
  const tongCayLe = cayLe.reduce((s, r) => s + r.qty, 0)
  const canhBao = useMemo(() => canhBaoKhoPhoi(doan), [doan])

  const trangThai = trangThaiTaiKhoPhoi({
    allPhoiWarehouses,
    balances: { data: balances, isLoading, error },
    warehouses: { data: allWh, isLoading: whLoading, error: whError },
  })
  // Chờ cả cây lẻ để khỏi nhảy sang kho khác ngay sau khi mở màn.
  if (trangThai === 'loading' || offcutLoading) return <LoadingState />
  if (trangThai === 'error') {
    // Báo đúng lệnh gọi bị lỗi; thử lại cả hai để khỏi kẹt ở lệnh còn lại.
    const loi = error ?? whError ?? 'Không rõ nguyên nhân'
    return <LoadErrorState error={loi} onRetry={() => { refetch(); if (allPhoiWarehouses) refetchWh() }} />
  }

  const whName = warehouses.find(w => w.code === warehouseCode)?.name ?? warehouseCode ?? '—'
  // F-16 (11/12/2026): tiêu đề trang = nhãn menu đã bấm (kho đầu vào: "Tồn đoạn"; Quản trị: "Tồn đoạn kho Phôi"); chữ riêng của kho nằm ở phụ đề.
  const tieuDe = lockedWarehouseCode ? 'Tồn đoạn' : allPhoiWarehouses ? 'Tồn đoạn kho Phôi' : 'Kho phôi'

  const cauDau = laKhoHan ? <b>Thanh phôi tại kho Hàn.</b> : <>Sắt đang có ở <b>{whName}</b>: đoạn đã cắt và cây lẻ chưa cắt.</>
  const phanSau = laKhoHan ? (
    <> Đoạn sắt kho Phôi đã giao cho tổ Hàn tại <b>{whName}</b> (theo phiếu giao đoạn), tách theo mã đoạn. Hàn báo thì tự trừ phần
      giữ của lệnh. Kiểm kê: đếm thanh phôi còn ở tổ Hàn, chưa hàn vào mảnh.</>
  ) : (
    <NoteList items={[
      <>Phôi KCS đạt thì đoạn tự vào tồn và <b>giữ cho lệnh</b>; Hàn / Sơn báo thì tự trừ phần giữ của lệnh.</>,
      <>Phần cắt vượt vào cột <b>Dư</b> của xưởng, chia cho lệnh sau.</>,
    ]} />
  )
  const cachLam = (
    <details style={{ fontSize: 13, color: 'var(--text2)' }}>
      <summary style={{ cursor: 'pointer', fontWeight: 600, fontSize: 12, color: 'var(--text2)' }}>Cách làm</summary>
      <div style={{ maxWidth: 720, fontSize: 13, lineHeight: 1.5 }}>{embedded ? <>{cauDau}{phanSau}</> : phanSau}</div>
    </details>
  )

  return (
    <div>
      {embedded ? (
        <div style={{ marginBottom: 12 }}>{cachLam}</div>
      ) : (
        <BossPageHeader title={tieuDe} subtitle={<>{cauDau}{cachLam}</>} />
      )}

      <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 16, maxWidth: '100%' }}>
        {!lockedWarehouseCode && warehouses.length > 1 && (
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 12, fontWeight: 600, color: 'var(--text2)' }}>
            Kho
            <select aria-label="Chọn kho" value={warehouseCode ?? ''} onChange={e => setWarehouseCode(e.target.value)}
              style={{ width: 220, maxWidth: '100%', height: 36, padding: '0 10px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text)', fontSize: 13, fontFamily: 'inherit' }}>
              {warehouses.map(w => <option key={w.code} value={w.code}>{w.name}</option>)}
            </select>
          </label>
        )}
        {laKhoHan ? <span style={mutedText}>Tổng {fmt(tongDoan)} đoạn</span> : (
          <Segmented ariaLabel="Loại tồn" value={tab} onChange={setTab}
            items={[
              { key: 'doan', label: `Đoạn đã cắt · ${fmt(tongDoan)}` },
              { key: 'cayLe', label: `Cây lẻ · ${fmt(tongCayLe)}` },
            ]} />
        )}
        {tab === 'cayLe' && khoNhap && <Button variant="primary" onClick={() => setDangNhap(true)}>Nhập khúc thừa</Button>}
      </div>

      {tab === 'cayLe' ? (
        <>
          <p style={{ ...mutedText, margin: '0 0 12px' }}>Cây khác chiều dài chuẩn, gồm khúc thừa xưởng giữ lại để cắt tiếp.</p>
          {offcuts ? <KhoTable rows={cayLe.map(dongCayLe)} cot="Loại sắt" trong="Chưa có cây lẻ" onStocktake={setKiemKe} />
            : offcutError ? <LoadErrorState error={offcutError} onRetry={refetchOffcuts} /> : <LoadingState />}
        </>
      ) : (
        <>
          {canhBao.tonAm && (
            <div style={{ marginBottom: 12, padding: '10px 14px', borderRadius: 10, background: 'var(--bg-fef2f2)', color: 'var(--fg-b91c1c)', fontSize: 13 }}>
              {CANH_BAO_TON_AM}
            </div>
          )}
          {canhBao.duAm && (
            <div style={{ marginBottom: 12, padding: '10px 14px', borderRadius: 10, background: 'var(--bg-fffbeb)', color: 'var(--fg-d97706)', fontSize: 13 }}>
              {CANH_BAO_DU_AM}
            </div>
          )}
          <KhoTable rows={doan.map(r => dongDoan(r, canStocktake))} cot="Mã đoạn" trong="Chưa có đoạn nào trong kho" onStocktake={setKiemKe} />
        </>
      )}
      {kiemKe && <KiemKeModal row={kiemKe} onClose={() => setKiemKe(null)} onDone={() => { setKiemKe(null); taiLai() }} />}
      {dangNhap && khoNhap && (
        <NhapKhucThuaModal kho={khoNhap} steels={offcuts?.steels ?? []} onClose={() => setDangNhap(false)}
          onDone={() => { setDangNhap(false); taiLai() }} />
      )}
    </div>
  )
}

const qtyColor = (n: number, base: string) => (n < 0 ? 'var(--fg-b91c1c)' : n === 0 ? 'var(--text3)' : base)

// ── Bảng: tên · Tồn · Giữ cho lệnh · Dư ────────────────
function KhoTable({ rows, cot, trong, onStocktake }: { rows: DongTon[]; cot: string; trong: string; onStocktake: (r: DongTon) => void }) {
  const isMobile = useIsMobile()
  if (rows.length === 0) return <EmptyState message={trong} />
  const coKiemKe = rows.some(r => r.ghiSoDem)
  if (isMobile) {
    // Điện thoại: mỗi dòng 1 thẻ - tên 1 khối đậm, 3 số có nhãn, nút Kiểm kê thấy ngay (rà giao diện 11/12/2026).
    const stat = (label: string, value: React.ReactNode, color: string, bold?: boolean) => (
      <div style={{ minWidth: 0 }}>
        <div style={mutedText}>{label}</div>
        <div style={{ fontSize: 14, fontWeight: bold ? 700 : 600, color, ...num }}>{value}</div>
      </div>
    )
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {rows.map(r => (
          <div key={r.key} className="card" style={{ padding: '11px 13px' }}>
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
              <div style={{ fontSize: 13, fontWeight: 700, minWidth: 0, ...wrapText }}>{r.ten}</div>
              {r.ghiSoDem && (
                <button onClick={() => onStocktake(r)} style={{ ...buttonStyle('secondary', 'md'), flexShrink: 0 }}>Kiểm kê</button>
              )}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8, marginTop: 8 }}>
              {stat('Tồn', <>{fmt(r.ton)} <span style={{ ...mutedText, fontWeight: 400 }}>{r.donVi}</span></>, qtyColor(r.ton, 'var(--text)'), true)}
              {stat('Giữ cho lệnh', <>{fmt(r.giu)}{r.soLenhGiu > 0 && <span style={{ ...mutedText, fontWeight: 400 }}> ({r.soLenhGiu} lệnh)</span>}</>, qtyColor(r.giu, 'var(--text)'))}
              {stat('Dư', fmt(r.du), qtyColor(r.du, 'var(--text)'))}
            </div>
          </div>
        ))}
      </div>
    )
  }
  return (
    <div style={card}>
      <table style={{ width: '100%', minWidth: 520, borderCollapse: 'collapse', tableLayout: 'fixed' }}>
        <colgroup><col /><col style={{ width: 110 }} /><col style={{ width: 110 }} /><col style={{ width: 110 }} />{coKiemKe && <col style={{ width: 96 }} />}</colgroup>
        <thead>
          <tr style={{ background: 'var(--surface2)' }}>
            <th style={th}>{cot}</th>
            <th style={thR}>Tồn</th>
            <th style={thR}>Giữ cho lệnh</th>
            <th style={thR}>Dư</th>
            {coKiemKe && <th style={th} />}
          </tr>
        </thead>
        <tbody>
          {rows.map(r => (
            <tr key={r.key} style={{ borderTop: '1px solid var(--border)' }}>
              <td style={{ ...td, fontWeight: 600 }}>{r.ten}</td>
              <td style={{ ...tdR, ...num, fontWeight: 700, color: qtyColor(r.ton, 'var(--text)') }}>{fmt(r.ton)} <span style={{ ...mutedText, fontWeight: 400 }}>{r.donVi}</span></td>
              <td style={{ ...tdR, ...num, color: qtyColor(r.giu, 'var(--text)') }}
                title={r.soLenhGiu > 0 ? `${r.soLenhGiu} lệnh đang giữ` : undefined}>
                {fmt(r.giu)}{r.soLenhGiu > 0 && <span style={{ color: 'var(--text3)', fontSize: 11 }}> ({r.soLenhGiu} lệnh)</span>}
              </td>
              <td style={{ ...tdR, ...num, fontWeight: 600, color: qtyColor(r.du, 'var(--text)') }}>{fmt(r.du)}</td>
              {coKiemKe && (
                <td style={td}>
                  {r.ghiSoDem && <button onClick={() => onStocktake(r)} style={buttonStyle('secondary', 'sm')}>Kiểm kê</button>}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** Kiểm kê 1 dòng tồn: nhập SỐ ĐẾM (không phải số chênh) + ghi chú; BE so tồn lúc mở hộp, lệch thì báo tải lại. */
function KiemKeModal({ row, onClose, onDone }: { row: DongTon; onClose: () => void; onDone: () => void }) {
  const [counted, setCounted] = useState(String(Math.max(0, row.ton)))
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const n = Number(counted.replace(',', '.'))
  const valid = counted.trim() !== '' && Number.isFinite(n) && n >= 0 && note.trim().length >= 3
  const delta = valid ? Math.round((n - row.ton) * 1e4) / 1e4 : null

  const submit = async () => {
    if (!valid) return
    setBusy(true)
    setErr(null)
    try {
      await row.ghiSoDem?.(n, note.trim())
      onDone()
    } catch (e) {
      setErr(errMsg(e, 'Không ghi được kiểm kê'))
    } finally {
      setBusy(false)
    }
  }

  const input: React.CSSProperties = { width: '100%', padding: '8px 10px', borderRadius: 6, border: '1px solid var(--border)', fontSize: 13, boxSizing: 'border-box', fontFamily: 'inherit' }
  return (
    <Modal open onClose={busy ? undefined : onClose} maxWidth={420} zIndex={2000}>
      <h3 style={{ margin: '0 0 6px', fontSize: 16, fontWeight: 700 }}>Kiểm kê</h3>
      <p style={{ margin: '0 0 12px', fontSize: 13, color: 'var(--text3)' }}>
        {row.ten} · {row.kho}<br />
        Tồn hệ thống <b>{fmt(row.ton)}</b>, đang giữ cho lệnh <b>{fmt(row.giu)}</b>.
      </p>
      <label style={{ fontSize: 12, fontWeight: 600 }}>Số đếm được ({row.donVi})</label>
      <input value={counted} onChange={e => setCounted(e.target.value)} inputMode="decimal" autoFocus style={{ ...input, margin: '4px 0 10px' }} />
      <label style={{ fontSize: 12, fontWeight: 600 }}>Ghi chú (bắt buộc)</label>
      <textarea value={note} onChange={e => setNote(e.target.value)} rows={2} placeholder="vd Kiểm kê cuối tuần" style={{ ...input, marginTop: 4, resize: 'vertical' }} />
      {delta !== null && (
        <div style={{ marginTop: 10, fontSize: 13 }}>
          Chênh: <b style={{ color: delta < 0 ? 'var(--fg-b91c1c)' : delta > 0 ? 'var(--fg-15803d)' : 'var(--text3)' }}>{delta > 0 ? '+' : ''}{fmt(delta)}</b>
          {n < row.giu && <div style={{ color: 'var(--fg-d97706)', marginTop: 4 }}>{row.neuThieu}</div>}
        </div>
      )}
      {err && <div style={{ marginTop: 10, color: 'var(--fg-c62828)', fontSize: 12.5 }}>{err}</div>}
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 16 }}>
        <button onClick={onClose} disabled={busy} style={btnSecondary}>Hủy</button>
        <button onClick={submit} disabled={!valid || busy}
          style={{ ...btnSecondary, background: 'var(--module-accent-solid, var(--bg-2563eb))', color: '#fff', borderColor: 'var(--module-accent-solid, var(--bg-2563eb))', opacity: !valid || busy ? 0.6 : 1 }}>
          {busy ? 'Đang ghi...' : 'Ghi kiểm kê'}
        </button>
      </div>
    </Modal>
  )
}
