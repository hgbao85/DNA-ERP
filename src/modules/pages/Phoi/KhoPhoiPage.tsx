'use client'

/**
 * Kho phôi (Phôi) — READ-ONLY.
 *
 * 13/11/2026 (nghiệp vụ trả lời 11 câu tồn đoạn): tồn đoạn quản theo MÃ ĐOẠN (cỡ đoạn + bộ công đoạn: trơn / dập / tán…), theo kho
 * Phôi của TỪNG XƯỞNG, và giữ theo LỆNH - đọc GET /segment-stock/balances:
 *  - Tồn = đoạn thật trong kho; Giữ cho lệnh = đoạn đủ công đoạn + KCS đạt của các lệnh đang chạy, chờ Hàn / Sơn dùng;
 *    Dư = tồn - giữ, đoạn cắt vượt chung của xưởng, chia cho lệnh sau.
 *  - Phôi KCS đạt thì đoạn tự vào tồn; Hàn / Sơn báo thì tự trừ phần giữ của lệnh (thủ kho không nhập tay, chỉ chỉnh khi kiểm kê).
 * Trước đây trang đọc /stock-quant và parse nhãn "{mã} @ {n}mm": cỡ có số lẻ (vd 452.5 mm) bị bỏ, dòng ≤ 0 bị ẩn (số âm cũ không
 * lộ ra), cùng cỡ khác công đoạn bị trộn - đã bỏ.
 *
 * 2 tab theo quy ước cutLengthMm = 0 = "đầu mẩu" (SegmentSpec riêng KHSX khai cho mỗi sắt) - xem docs/quy-doi-doan-phoi.md.
 */
import { useMemo, useState } from 'react'
import { useAuth } from '../../../context/AuthContext'
import { useFetch } from '../../../hooks/useFetch'
import * as api from '../../../services/api'
import type { BeSegmentBalance } from '../../../services/segment-stock-api'
import type { BeWarehouse } from '../../../services/warehouses-api'
import LoadingState from '../../../components/LoadingState'
import Modal from '../../../components/Modal'
import { btnSecondary } from '../../../styles/buttons'
import { buttonStyle } from '../../../components/ui/Button'
import { fmtQty } from '../../../utils/numberFormat'
import { useIsMobile } from '../../../hooks/useMediaQuery'
import { num, mutedText, wrapText, Segmented, BossPageHeader } from '../Boss/bossUi'
import { errMsg } from '../../../utils/errors'
import LoadErrorState from '../../../components/LoadErrorState'
import EmptyState from '../../../components/EmptyState'
import { useRealtimeRefetch } from '../../../realtime/hooks'
import { warehouseKindOf } from '../../../utils/warehouseKinds'
import { canhBaoKhoPhoi, CANH_BAO_DU_AM, CANH_BAO_TON_AM, chonKhoMacDinh, khoPhoiThat, khoPhoiTuSoDu, trangThaiTaiKhoPhoi } from './khoPhoiModel'

const th: React.CSSProperties = { padding: '10px 14px', fontSize: 12, fontWeight: 600, color: 'var(--text2)', textAlign: 'left', whiteSpace: 'nowrap' }
const thR: React.CSSProperties = { ...th, textAlign: 'right' }
const td: React.CSSProperties = { padding: '11px 14px', fontSize: 13 }
const tdR: React.CSSProperties = { ...td, textAlign: 'right', whiteSpace: 'nowrap' }
// overflowX (không cắt): bảng vừa điện thoại, khung chỉ cuộn nếu nội dung thật sự dài.
const card: React.CSSProperties = { background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, overflowX: 'auto' }

type Tab = 'duyet' | 'thua'

const fmt = (n: number) => fmtQty(n, 4)
const fmtMm = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 1 })

function tenDoan(r: BeSegmentBalance): string {
  if (r.cutLengthMm === 0) return `${r.materialCode} — đoạn thừa (đầu mẩu)`
  return `${r.materialCode} — đoạn ${fmtMm(r.cutLengthMm)}mm · ${r.segmentStepsLabel}`
}

/**
 * canStocktake: thủ kho kho Phôi (InboundWarehouseApp, tab "Tồn đoạn") - mỗi dòng có nút Kiểm kê (nhập số đếm, ghi phần chênh).
 * lockedWarehouseCode: chỉ hiện đúng kho của thủ kho (không có ô chọn kho).
 * allPhoiWarehouses: màn Admin "Tồn đoạn kho Phôi" - ô chọn kho lấy mọi kho Phôi thật đang hoạt động (GET /warehouses), kể cả kho
 * chưa có dòng đoạn. Tắt (mặc định): danh sách kho lấy từ các dòng tồn đoạn như trước.
 */
export default function KhoPhoiPage({ canStocktake = false, lockedWarehouseCode, allPhoiWarehouses = false, embedded = false }: { canStocktake?: boolean; lockedWarehouseCode?: string; allPhoiWarehouses?: boolean; embedded?: boolean } = {}) {
  const { user } = useAuth()
  const [tab, setTab] = useState<Tab>('duyet')
  const [pickedCode, setWarehouseCode] = useState<string | null>(null)

  const { data: balances, isLoading, error, refetch } = useFetch<BeSegmentBalance[]>(() => api.getSegmentBalances(), [])
  // Realtime: tồn kho đổi (KCS đạt, Hàn / Sơn báo, chuyển, kiểm kê) -> làm mới ngay.
  useRealtimeRefetch(['stock'], refetch)
  const { data: allWh, isLoading: whLoading, error: whError, refetch: refetchWh } = useFetch<BeWarehouse[]>(
    () => (allPhoiWarehouses ? api.getWarehouses() : Promise.resolve([])), [allPhoiWarehouses])

  // Mặc định: kho người xem đang được gán, không có thì kho đầu tiên.
  const warehouses = useMemo(
    () => (allPhoiWarehouses ? khoPhoiThat(allWh) : khoPhoiTuSoDu(balances)),
    [allPhoiWarehouses, allWh, balances])
  const [kiemKe, setKiemKe] = useState<BeSegmentBalance | null>(null)
  const warehouseCode = chonKhoMacDinh({ locked: lockedWarehouseCode, picked: pickedCode, options: warehouses, userScope: user?.warehouseScope })

  const { duyet, thua } = useMemo(() => {
    const rows = (balances ?? []).filter(b =>
      b.warehouseCode === warehouseCode && (b.onHandQty !== 0 || b.heldQty !== 0))
    const byName = (a: BeSegmentBalance, b: BeSegmentBalance) =>
      a.materialCode.localeCompare(b.materialCode) || b.cutLengthMm - a.cutLengthMm || a.segmentSteps.localeCompare(b.segmentSteps)
    return {
      duyet: rows.filter(r => r.cutLengthMm !== 0).sort(byName),
      thua: rows.filter(r => r.cutLengthMm === 0).sort(byName),
    }
  }, [balances, warehouseCode])

  const tongDuyet = useMemo(() => duyet.reduce((s, i) => s + i.onHandQty, 0), [duyet])
  const tongThua = useMemo(() => thua.reduce((s, i) => s + i.onHandQty, 0), [thua])
  const canhBao = useMemo(() => canhBaoKhoPhoi([...duyet, ...thua]), [duyet, thua])

  const rows = tab === 'duyet' ? duyet : thua

  const trangThai = trangThaiTaiKhoPhoi({
    allPhoiWarehouses,
    balances: { data: balances, isLoading, error },
    warehouses: { data: allWh, isLoading: whLoading, error: whError },
  })
  if (trangThai === 'loading') return <LoadingState />
  if (trangThai === 'error') {
    // Báo đúng lệnh gọi bị lỗi; thử lại cả hai để khỏi kẹt ở lệnh còn lại.
    const loi = error ?? whError ?? 'Không rõ nguyên nhân'
    return <LoadErrorState error={loi} onRetry={() => { refetch(); if (allPhoiWarehouses) refetchWh() }} />
  }

  const whName = warehouses.find(w => w.code === warehouseCode)?.name ?? warehouseCode ?? '—'
  // Thủ kho Hàn (bật giao nhận giữa tổ, nghiệp vụ 27/11): cùng màn, đổi tiêu đề / lời dẫn.
  const laKhoHan = warehouseKindOf(lockedWarehouseCode) === 'HAN'
  // F-16 (11/12/2026): tiêu đề trang = nhãn menu đã bấm (kho đầu vào: "Tồn đoạn"; Quản trị: "Tồn đoạn kho Phôi"); chữ riêng của kho nằm ở phụ đề.
  const tieuDe = lockedWarehouseCode ? 'Tồn đoạn' : allPhoiWarehouses ? 'Tồn đoạn kho Phôi' : 'Kho phôi'

  const cauDau = laKhoHan ? <b>Thanh phôi tại kho Hàn.</b> : <>Đoạn sắt tồn tại <b>{whName}</b>, tách theo mã đoạn (cỡ + công đoạn).</>
  const phanSau = laKhoHan ? (
    <> Đoạn sắt kho Phôi đã giao cho tổ Hàn tại <b>{whName}</b> (theo phiếu giao đoạn), tách theo mã đoạn. Hàn báo thì tự trừ phần
      giữ của lệnh. Kiểm kê: đếm thanh phôi còn ở tổ Hàn, chưa hàn vào mảnh.</>
  ) : (
    <> Phôi KCS đạt thì đoạn tự vào tồn và <b>giữ cho lệnh</b>;
      Hàn / Sơn báo thì tự trừ phần giữ của lệnh. Phần cắt vượt vào cột <b>Dư</b> của xưởng, chia cho lệnh sau.</>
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
        <Segmented ariaLabel="Loại đoạn" value={tab} onChange={setTab}
          items={[
            { key: 'duyet', label: `Đoạn chuẩn · ${fmt(tongDuyet)}` },
            { key: 'thua', label: `Đoạn thừa (chờ xử lý) · ${fmt(tongThua)}` },
          ]} />
      </div>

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

      <KhoTable rows={rows} thua={tab === 'thua'} onStocktake={canStocktake ? setKiemKe : undefined} />
      {canStocktake && (
        <KiemKeModal row={kiemKe} onClose={() => setKiemKe(null)} onDone={() => { setKiemKe(null); refetch() }} />
      )}
    </div>
  )
}

const qtyColor = (n: number, base: string) => (n < 0 ? 'var(--fg-b91c1c)' : n === 0 ? 'var(--text3)' : base)

// ── Bảng: Mã đoạn · Tồn · Giữ cho lệnh · Dư · ĐVT ────────────────
function KhoTable({ rows, thua, onStocktake }: { rows: BeSegmentBalance[]; thua: boolean; onStocktake?: (r: BeSegmentBalance) => void }) {
  const isMobile = useIsMobile()
  if (rows.length === 0) {
    return <EmptyState message={thua ? 'Chưa có đoạn thừa' : 'Chưa có đoạn nào trong kho'} />
  }
  if (isMobile) {
    // Điện thoại: mỗi mã đoạn 1 thẻ - tên đoạn 1 khối đậm, 3 số có nhãn, nút Kiểm kê thấy ngay (rà giao diện 11/12/2026).
    const stat = (label: string, value: React.ReactNode, color: string, bold?: boolean) => (
      <div style={{ minWidth: 0 }}>
        <div style={mutedText}>{label}</div>
        <div style={{ fontSize: 14, fontWeight: bold ? 700 : 600, color, ...num }}>{value}</div>
      </div>
    )
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {rows.map(r => (
          <div key={`${r.segmentSpecId}|${r.segmentSteps}`} className="card" style={{ padding: '11px 13px' }}>
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
              <div style={{ fontSize: 13, fontWeight: 700, minWidth: 0, ...wrapText }}>{tenDoan(r)}</div>
              {onStocktake && (
                <button onClick={() => onStocktake(r)} style={{ ...buttonStyle('secondary', 'md'), flexShrink: 0 }}>Kiểm kê</button>
              )}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8, marginTop: 8 }}>
              {stat('Tồn', <>{fmt(r.onHandQty)} <span style={{ ...mutedText, fontWeight: 400 }}>cái</span></>, qtyColor(r.onHandQty, 'var(--text)'), true)}
              {stat('Giữ cho lệnh', <>{fmt(r.heldQty)}{r.holdingOrderCount > 0 && <span style={{ ...mutedText, fontWeight: 400 }}> ({r.holdingOrderCount} lệnh)</span>}</>, qtyColor(r.heldQty, 'var(--text)'))}
              {stat('Dư', fmt(r.surplusQty), qtyColor(r.surplusQty, 'var(--text)'))}
            </div>
          </div>
        ))}
      </div>
    )
  }
  return (
    <div style={card}>
      <table style={{ width: '100%', minWidth: 520, borderCollapse: 'collapse', tableLayout: 'fixed' }}>
        <colgroup><col /><col style={{ width: 110 }} /><col style={{ width: 110 }} /><col style={{ width: 110 }} />{onStocktake && <col style={{ width: 96 }} />}</colgroup>
        <thead>
          <tr style={{ background: 'var(--surface2)' }}>
            <th style={th}>Mã đoạn</th>
            <th style={thR}>Tồn</th>
            <th style={thR}>Giữ cho lệnh</th>
            <th style={thR}>Dư</th>
            {onStocktake && <th style={th} />}
          </tr>
        </thead>
        <tbody>
          {rows.map(r => (
            <tr key={`${r.segmentSpecId}|${r.segmentSteps}`} style={{ borderTop: '1px solid var(--border)' }}>
              <td style={{ ...td, fontWeight: 600 }}>{tenDoan(r)}</td>
              <td style={{ ...tdR, ...num, fontWeight: 700, color: qtyColor(r.onHandQty, 'var(--text)') }}>{fmt(r.onHandQty)} <span style={{ ...mutedText, fontWeight: 400 }}>cái</span></td>
              <td style={{ ...tdR, ...num, color: qtyColor(r.heldQty, 'var(--text)') }}
                title={r.holdingOrderCount > 0 ? `${r.holdingOrderCount} lệnh đang giữ` : undefined}>
                {fmt(r.heldQty)}{r.holdingOrderCount > 0 && <span style={{ color: 'var(--text3)', fontSize: 11 }}> ({r.holdingOrderCount} lệnh)</span>}
              </td>
              <td style={{ ...tdR, ...num, fontWeight: 600, color: qtyColor(r.surplusQty, 'var(--text)') }}>{fmt(r.surplusQty)}</td>
              {onStocktake && (
                <td style={td}>
                  <button onClick={() => onStocktake(r)} style={buttonStyle('secondary', 'sm')}>Kiểm kê</button>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** Kiểm kê 1 mã đoạn: thủ kho nhập SỐ ĐẾM (không phải số chênh) + ghi chú; BE so tồn lúc mở hộp, lệch thì báo tải lại. */
function KiemKeModal({ row, onClose, onDone }: { row: BeSegmentBalance | null; onClose: () => void; onDone: () => void }) {
  const [counted, setCounted] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [openedFor, setOpenedFor] = useState<BeSegmentBalance | null>(null)
  if (row !== openedFor) {
    // Mở cho dòng khác: đặt lại số (đặt state lúc render thay vì effect).
    setOpenedFor(row)
    setCounted(row ? String(row.onHandQty > 0 ? row.onHandQty : 0) : '')
    setNote('')
    setErr(null)
  }
  if (!row) return null
  const n = Number(counted.replace(',', '.'))
  const valid = counted.trim() !== '' && Number.isFinite(n) && n >= 0 && note.trim().length >= 3
  const delta = valid ? Math.round((n - row.onHandQty) * 1e4) / 1e4 : null

  const submit = async () => {
    if (!valid) return
    setBusy(true)
    setErr(null)
    try {
      await api.stocktakeSegment({
        warehouseId: row.warehouseId,
        segmentSpecId: row.segmentSpecId,
        segmentSteps: row.segmentSteps,
        countedQty: n,
        expectedCurrentQty: row.onHandQty,
        note: note.trim(),
      })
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
      <h3 style={{ margin: '0 0 6px', fontSize: 16, fontWeight: 700 }}>Kiểm kê đoạn</h3>
      <p style={{ margin: '0 0 12px', fontSize: 13, color: 'var(--text3)' }}>
        {tenDoan(row)} · {row.warehouseName}<br />
        Tồn hệ thống <b>{fmt(row.onHandQty)}</b>, đang giữ cho lệnh <b>{fmt(row.heldQty)}</b>.
      </p>
      <label style={{ fontSize: 12, fontWeight: 600 }}>Số đếm được (đoạn)</label>
      <input value={counted} onChange={e => setCounted(e.target.value)} inputMode="decimal" autoFocus style={{ ...input, margin: '4px 0 10px' }} />
      <label style={{ fontSize: 12, fontWeight: 600 }}>Ghi chú (bắt buộc)</label>
      <textarea value={note} onChange={e => setNote(e.target.value)} rows={2} placeholder="vd Kiểm kê cuối tuần" style={{ ...input, marginTop: 4, resize: 'vertical' }} />
      {delta !== null && (
        <div style={{ marginTop: 10, fontSize: 13 }}>
          Chênh: <b style={{ color: delta < 0 ? 'var(--fg-b91c1c)' : delta > 0 ? 'var(--fg-15803d)' : 'var(--text3)' }}>{delta > 0 ? '+' : ''}{fmt(delta)}</b>
          {n < row.heldQty && <div style={{ color: 'var(--fg-d97706)', marginTop: 4 }}>Số đếm ít hơn phần đang giữ cho lệnh — Hàn / Sơn sẽ thiếu đoạn (ghi sổ báo vượt).</div>}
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
