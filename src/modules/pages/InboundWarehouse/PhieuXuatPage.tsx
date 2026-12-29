'use client'

/**
 * Tab "Phiếu xuất" của Phân phối nội bộ (Đợt 6, bản v8 YC4 4.1-4.4, 4.8, 4.9): lập phiếu xuất XK nhiều dòng, in, người nhận ký,
 * thủ kho tải ảnh phiếu đã ký rồi "Xác nhận xuất" - lúc đó hệ thống mới trừ tồn. Không có ảnh thì không xuất được (khoá cứng).
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { format } from 'date-fns'
import { FileText, Paperclip, Printer, Trash2, X } from 'lucide-react'
import { useAuth } from '../../../context/AuthContext'
import { useFetch } from '../../../hooks/useFetch'
import { useRealtimeRefetch } from '../../../realtime/hooks'
import { getMaterials } from '../../../services/materials-api'
import { getWarehouses } from '../../../services/warehouses-api'
import { getStockQuants } from '../../../services/stock-api'
import { uploadDocument } from '../../../services/uploads-api'
import { newUuid } from '../../../services/core/uuid'
import {
  cancelIssueSlip,
  confirmIssueSlip,
  createIssueSlip,
  getIssueSlips,
  type IssueSlip,
} from '../../../services/issue-slips-api'
import { errMsg } from '../../../utils/errors'
import { useIssueSlipCart } from './IssueSlipCart'
import { printIssueSlip } from './printIssueSlip'
import EmptyState from '../../../components/EmptyState'
import LenhCode from '../../../components/LenhCode'
import { getMaterialYieldRecipes } from '../../../services/material-yield-recipes-api'
import { sharedLineOptions, sharedPoolInputIds, type SharedLineMaterial } from './sharedLineOptions'
import { normalizeIssueInput, packsText } from './issueQtyModel'
import { handoverStagesOf, recipientPlaceholder, slipKindLabel } from './handoverModel'
import { getShippedBookings } from '../../../services/booking-shipments-api'
import { BOOKING_SHIPPED_EVENT, gopPhieuDaXuat } from './chonKhoModel'
import { fmtQty } from '../../../utils/numberFormat'
import { useIsMobile } from '../../../hooks/useMediaQuery'
import MobileListCards from '../../../components/MobileListCards'
import { AllClear, Chip } from '../Boss/bossUi'
import { buttonStyle } from '../../../components/ui/Button'

const th: React.CSSProperties = { padding: '8px 12px', fontSize: 12, fontWeight: 600, color: 'var(--text2)', textAlign: 'left', whiteSpace: 'nowrap' }
const td: React.CSSProperties = { padding: '8px 12px', fontSize: 13, verticalAlign: 'middle' }
const card: React.CSSProperties = { background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, overflow: 'hidden', marginBottom: 16 }
const head: React.CSSProperties = { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', padding: '10px 14px', background: 'var(--surface2)', borderBottom: '1px solid var(--border)' }
const input: React.CSSProperties = { padding: '6px 8px', border: '1px solid var(--border)', borderRadius: 6, fontSize: 13, background: 'var(--surface)', color: 'var(--text)' }
// Ô / nút cùng cao 36 px (điện thoại 44 px) - rà giao diện 14/12/2026, F-10.
const fieldH: React.CSSProperties = { boxSizing: 'border-box', minHeight: 36 }
const ghost: React.CSSProperties = { display: 'inline-flex', alignItems: 'center', gap: 6, padding: '6px 12px', fontSize: 12, fontWeight: 600, border: '1px solid var(--border)', borderRadius: 8, background: 'var(--surface)', color: 'var(--text2)', cursor: 'pointer' }


// G-10 (11/12/2026): "Nội dung" phiếu đã xuất là chuỗi dài nối bằng "; " -> mỗi vật tư một dòng, hiện tối đa 3 dòng + "+N vật tư" bấm mở hết.
const CONTENT_PREVIEW = 3
function SlipContent({ text }: { text: string }) {
  const [open, setOpen] = useState(false)
  const items = text.split('; ').filter(Boolean)
  const extra = items.length - CONTENT_PREVIEW
  const shown = open || extra <= 0 ? items : items.slice(0, CONTENT_PREVIEW)
  return (
    <div style={{ minWidth: 0 }}>
      {shown.map((it, i) => <div key={i} style={{ overflowWrap: 'anywhere' }}>{it}</div>)}
      {extra > 0 && (
        <button
          type="button"
          onClick={() => setOpen(o => !o)}
          aria-expanded={open}
          style={{ marginTop: 2, padding: '6px 0', minHeight: 32, border: 'none', background: 'none', cursor: 'pointer', fontSize: 12, fontWeight: 600, color: 'var(--module-accent, var(--blue))' }}
        >
          {open ? 'Thu gọn' : `+${extra} vật tư`}
        </button>
      )}
    </div>
  )
}

// Hai tiêu đề con (Phiếu chờ ký / Đã xuất gần đây) nhỏ hơn tiêu đề khối "Phiếu xuất của kho" để có thứ bậc.
const subHeading: React.CSSProperties = { fontSize: 14, fontWeight: 650, color: 'var(--text)', display: 'flex', alignItems: 'center', gap: 8 }

/** `listOnly`: chỉ danh sách phiếu chờ ký / đã xuất, không có giỏ lập phiếu (kho Phụ kiện - phiếu vật tư kèm đan lập ở màn
 *  Vật tư kèm đan). `sharedOnly` (28/12/2026): kho Thành phẩm / Phụ kiện lập phiếu chỉ gồm dòng dùng chung, vật tư theo lệnh vẫn lập ở
 *  chi tiết từng lệnh. */
export default function PhieuXuatPage({ listOnly = false, sharedOnly = false }: { listOnly?: boolean; sharedOnly?: boolean } = {}) {
  const { user } = useAuth()
  const isMobile = useIsMobile()
  const cart = useIssueSlipCart()
  const { data: drafts, refetch: refetchDrafts } = useFetch(() => getIssueSlips('DRAFT'), [])
  const { data: issued, refetch: refetchIssued } = useFetch(() => getIssueSlips('ISSUED'), [])
  // V15: phiếu xuất của booking gộp chung vào "đã xuất gần đây". Route lỗi thì bỏ qua (null) - vẫn hiện phiếu vật tư.
  const { data: shippedBookings, refetch: refetchShipped } = useFetch(
    () => getShippedBookings(30).catch(() => null),
    [],
  )
  useRealtimeRefetch(['issue-slips'], () => { void refetchDrafts(); void refetchIssued() })
  useRealtimeRefetch(['sales-orders', 'packaging-issues'], () => { void refetchShipped() })
  // Khối "Xuất hàng theo booking" cùng màn báo vừa xuất xong -> làm mới ngay, không chờ realtime.
  useEffect(() => {
    const h = () => { void refetchShipped(); void refetchIssued() }
    window.addEventListener(BOOKING_SHIPPED_EVENT, h)
    return () => window.removeEventListener(BOOKING_SHIPPED_EVENT, h)
  }, [refetchShipped, refetchIssued])
  const issuedRows = useMemo(() => gopPhieuDaXuat(issued, shippedBookings, 30), [issued, shippedBookings])
  const { data: materials } = useFetch(getMaterials, [])

  const [recipient, setRecipient] = useState('')
  const [note, setNote] = useState('')
  const [creating, setCreating] = useState(false)
  const [createErr, setCreateErr] = useState('')
  const [sharedMaterialId, setSharedMaterialId] = useState('')
  const [sharedQty, setSharedQty] = useState('')
  const [sharedNote, setSharedNote] = useState('')

  const scope = user?.warehouseScope ?? null
  // Giao nhận giữa tổ: phiếu có dòng giao đoạn / giao mảnh thì công nhân tổ nhận ký ("Tổ Hàn – <tên>").
  const hasHandover = handoverStagesOf(cart.lines).length > 0
  // Dòng "Dùng chung": vật tư không phải sắt, nằm ở kho mình phụ trách. Đợt 7: kho Phôi/Hàn Phước An lấy cả vật tư có kho
  // mặc định là kho CÙNG LOẠI ở Phú An (vật tư chỉ khai 1 kho mặc định, BE tự đổi sang kho của xưởng thủ kho).
  // Thêm (nghiệp vụ 07/11): vật tư kho khác đang CÓ TỒN ở kho mình (đá cắt kho Phôi đã chuyển sang kho Hàn) - BE xuất từ
  // chính kho của thủ kho.
  const { data: warehouses } = useFetch(getWarehouses, [])
  const myWarehouseId = scope ? (warehouses ?? []).find(w => w.code === scope)?.id ?? null : null
  const { data: myQuants } = useFetch(
    () => (myWarehouseId ? getStockQuants({ warehouseId: myWarehouseId }) : Promise.resolve([])),
    [myWarehouseId],
  )
  // Lỗi C: sắt phi / la tấm là vật tư vào của công thức đã bật tồn chung cũng xuất được bằng dòng "Dùng chung".
  const { data: recipes } = useFetch(getMaterialYieldRecipes, [])
  const sharedOptions = useMemo(() => sharedLineOptions({
    materials,
    scope,
    stockedHereIds: new Set((myQuants ?? []).filter(q => q.materialId && q.qty > 0).map(q => String(q.materialId))),
    sharedPoolInputIds: sharedPoolInputIds(recipes),
    markedOnly: sharedOnly,
  }), [materials, scope, myQuants, recipes, sharedOnly])
  const sharedPicked = sharedOptions.find(x => String(x.id) === sharedMaterialId)
  const sharedOnHand = sharedPicked && myQuants
    ? myQuants.filter(q => String(q.materialId) === sharedMaterialId).reduce((s, q) => s + q.qty, 0)
    : null

  // 22/12/2026: vật tư dùng chung tính theo đơn vị đếm thì ô SL chỉ nhận số nguyên (BE chặn số lẻ khi lập phiếu).
  const sharedCountable = !!(sharedOptions.find(x => String(x.id) === sharedMaterialId) as SharedLineMaterial | undefined)?.countable
  const addShared = () => {
    const m = sharedOptions.find(x => String(x.id) === sharedMaterialId)
    const q = Number(sharedQty)
    if (!m || !(q > 0)) return
    cart.add({
      kind: 'SHARED', materialId: String(m.id), qty: q, note: sharedNote.trim() || undefined,
      materialName: `${m.code} ${m.name}`, unit: m.unit, lenhLabel: 'Dùng chung',
    })
    setSharedMaterialId(''); setSharedQty(''); setSharedNote('')
  }

  // K6 16/11: khoá đồng bộ chống bấm 2 lần - `creating` là state, lần bấm thứ 2 tới trước khi nút kịp disable vẫn tạo phiếu thứ 2.
  const creatingRef = useRef(false)
  const canCreate = cart.lines.length > 0 && !!recipient.trim() && !creating
  const create = async () => {
    if (creatingRef.current || !recipient.trim()) return
    creatingRef.current = true
    setCreating(true); setCreateErr('')
    try {
      await createIssueSlip({
        lines: cart.lines.map(l => ({
          kind: l.kind, materialId: l.materialId, productionInvoiceId: l.productionInvoiceId, productionOrderId: l.productionOrderId,
          stage: l.stage, barLengthMm: l.barLengthMm, recipeId: l.recipeId, qty: l.qty, note: l.note,
          // Giao nhận giữa tổ (24/11/2026): dòng giao đoạn / giao mảnh.
          ...(l.kind === 'SEGMENT_HANDOVER' ? { segmentSpecId: l.segmentSpecId, segmentSteps: l.segmentSteps ?? '' } : {}),
          ...(l.kind === 'FRAME_HANDOVER' ? { pieceId: l.pieceId } : {}),
        })),
        recipientName: recipient.trim() || undefined,
        note: note.trim() || undefined,
      })
      cart.clear(); setRecipient(''); setNote('')
      await refetchDrafts()
    } catch (e) {
      setCreateErr(errMsg(e, 'Không tạo được phiếu xuất'))
    } finally {
      creatingRef.current = false
      setCreating(false)
    }
  }

  return (
    <div>
      {/* ── Phiếu đang lập ── */}
      {!listOnly && <div style={card}>
        <div style={head}>
          <FileText size={16} color="var(--module-accent, var(--blue))" />
          <b style={{ fontSize: 14 }}>{sharedOnly ? 'Xuất dùng chung' : 'Phiếu đang lập'}</b>
          <details style={{ flexBasis: '100%', fontSize: 12, color: 'var(--text2)' }}>
            <summary style={{ cursor: 'pointer', fontWeight: 600 }}>Cách làm</summary>
            {sharedOnly ? <div style={{ marginTop: 4 }}>Dùng cho vật tư xuất theo nhu cầu, không gắn lệnh. Chọn vật tư, nhập số lượng, bấm Thêm dòng, rồi nhập người nhận và tạo phiếu. Vật tư của từng lệnh vẫn lập phiếu ở danh sách lệnh phía trên.</div> : <div style={{ marginTop: 4 }}>Thêm dòng từ các tab xuất sắt / vật tư TP / vật tư hàn / vật tư sơn{hasHandover ? ' / giao đoạn, giao mảnh' : ''}, hoặc dòng dùng chung bên dưới. Mỗi phiếu chỉ cho một kho.{hasHandover ? ' Được gộp nhiều lệnh.' : ''}</div>}
          </details>
        </div>
        {cart.lines.length === 0 ? (
          <div style={{ padding: 14, fontSize: 13, color: 'var(--text3)' }}>Chưa có dòng nào.</div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead><tr><th style={th}>Loại</th><th style={th}>{hasHandover ? 'Vật tư / Mã đoạn / Mảnh' : 'Vật tư'}</th><th style={th}>Lệnh</th><th style={{ ...th, textAlign: 'right' }}>Số lượng</th><th style={th}>ĐVT</th><th style={th} /></tr></thead>
              <tbody>
                {cart.lines.map(l => (
                  <tr key={l.key} style={{ borderTop: '1px solid var(--border)' }}>
                    <td style={td}>{slipKindLabel(l.kind, l.stage)}</td>
                    <td style={{ ...td, fontWeight: 600 }}>{l.materialName}{l.barLengthMm ? <span style={{ fontWeight: 400, color: 'var(--text2)' }}> · cây {l.barLengthMm}mm</span> : null}</td>
                    <td style={{ ...td, fontWeight: 600, fontSize: 12, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}><LenhCode piCode={l.lenhLabel} /></td>
                    <td style={{ ...td, textAlign: 'right', fontWeight: 700 }}>{fmtQty(l.qty)}</td>
                    <td style={{ ...td, color: 'var(--text3)' }}>{l.unit}</td>
                    <td style={td}><button onClick={() => cart.remove(l.key)} aria-label={`Bỏ ${l.materialName}`} style={{ ...ghost, padding: 4 }}><X size={12} /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'flex-end', padding: '10px 14px', borderTop: '1px solid var(--border)' }}>
          <span style={{ flexBasis: '100%', fontSize: 12, color: 'var(--text2)' }}>{sharedOnly ? 'Vật tư dùng chung (không theo lệnh):' : 'Dòng dùng chung (không theo lệnh, lấy từ tồn chưa giữ):'}{sharedOnHand != null && sharedPicked && <> Kho đang có <b>{fmtQty(sharedOnHand)}</b> {sharedPicked.unit}.</>}</span>
          {sharedOnly && materials && sharedOptions.length === 0 && <span style={{ flexBasis: '100%', fontSize: 12, color: 'var(--text3)' }}>Chưa có vật tư nào của kho này được đánh dấu xuất dùng chung. Admin đánh dấu ở Quản trị &gt; Vật tư, ô &quot;Cách xuất kho&quot;.</span>}
          <label style={{ display: 'flex', flexDirection: 'column', gap: 2, fontSize: 12, fontWeight: 600, color: 'var(--text2)', ...(isMobile ? { flexBasis: '100%' } : { maxWidth: 280 }) }}>
            <select value={sharedMaterialId} onChange={e => setSharedMaterialId(e.target.value)} style={{ ...input, ...fieldH }} aria-label="Vật tư dùng chung">
              <option value="">Chọn vật tư…</option>
              {sharedOptions.map(m => <option key={m.id} value={m.id}>{m.code} · {m.name} ({m.unit})</option>)}
            </select>
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 2, fontSize: 12, fontWeight: 600, color: 'var(--text2)', ...(isMobile ? { flex: '1 1 0', minWidth: 0 } : { width: 80 }) }}>
            SL
            <input type="number" min={0} step={sharedCountable ? 1 : 'any'} inputMode={sharedCountable ? 'numeric' : 'decimal'} value={sharedQty} onChange={e => setSharedQty(sharedCountable ? (normalizeIssueInput(e.target.value, { countable: true }) ?? sharedQty) : e.target.value)} placeholder="SL" style={{ ...input, ...fieldH, textAlign: 'right', minWidth: 0 }} aria-label="Số lượng dùng chung" />
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 2, fontSize: 12, fontWeight: 600, color: 'var(--text2)', ...(isMobile ? { flex: '2 1 0', minWidth: 0 } : { width: 180 }) }}>
            Dùng cho việc gì
            <input value={sharedNote} onChange={e => setSharedNote(e.target.value)} placeholder="Dùng cho việc gì" style={{ ...input, ...fieldH, minWidth: 0 }} aria-label="Ghi chú dùng chung" />
          </label>
          <button onClick={addShared} disabled={!sharedMaterialId || !(Number(sharedQty) > 0)} style={{ ...ghost, ...fieldH, ...(isMobile ? { flexBasis: '100%', justifyContent: 'center' } : {}) }}>Thêm dòng</button>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'flex-end', padding: '10px 14px', borderTop: '1px solid var(--border)' }}>
          {/* Người nhận bắt buộc (chạy thử 04/12) - BE cũng chặn. */}
          <label style={{ display: 'flex', flexDirection: 'column', gap: 2, fontSize: 12, fontWeight: 600, color: 'var(--text2)', ...(isMobile ? { flexBasis: '100%' } : { width: 200 }) }}>
            Người nhận *
            <input value={recipient} onChange={e => setRecipient(e.target.value)} placeholder={`${recipientPlaceholder(cart.lines)} *`} required style={{ ...input, ...fieldH }} aria-label="Người nhận" aria-required="true" />
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 2, fontSize: 12, fontWeight: 600, color: 'var(--text2)', ...(isMobile ? { flexBasis: '100%' } : { flex: 1, minWidth: 160 }) }}>
            Ghi chú phiếu
            <input value={note} onChange={e => setNote(e.target.value)} placeholder="Ghi chú phiếu" style={{ ...input, ...fieldH }} aria-label="Ghi chú phiếu" />
          </label>
          {!isMobile && <div style={{ flex: 1 }} />}
          {cart.lines.length > 0 && <button onClick={cart.clear} disabled={creating} style={{ ...ghost, ...fieldH, ...(isMobile ? { flexBasis: '100%', justifyContent: 'center' } : {}) }}><Trash2 size={13} /> Xoá hết</button>}
          <button onClick={() => void create()} disabled={!canCreate} style={{ ...buttonStyle('primary', 'md', !canCreate), ...fieldH, ...(isMobile ? { flexBasis: '100%', justifyContent: 'center' } : {}) }}>
            {creating ? 'Đang tạo…' : 'Tạo phiếu xuất'}
          </button>
        </div>
        {cart.lines.length > 0 && !recipient.trim() && <div style={{ padding: '0 14px 10px', fontSize: 12, color: 'var(--text2)' }}>Nhập người nhận để tạo phiếu.</div>}
        {createErr && <div style={{ padding: '0 14px 12px', fontSize: 12, color: 'var(--fg-dc2626, #dc2626)' }}>{createErr}</div>}
      </div>}

      {/* ── Phiếu chờ ký ── */}
      <div style={{ ...subHeading, margin: '4px 0 10px' }}>Phiếu chờ ký <Chip tone="neutral">{drafts?.length ?? 0}</Chip></div>
      {(drafts ?? []).length === 0 && <div style={{ marginBottom: 16 }}><AllClear>Không có phiếu nào chờ ký.</AllClear></div>}
      {(drafts ?? []).map(s => (
        <DraftSlip key={s.id} slip={s} onChanged={() => { void refetchDrafts(); void refetchIssued() }} />
      ))}

      {/* ── Đã xuất ── */}
      <div style={{ ...subHeading, margin: '20px 0 10px' }}>Phiếu đã xuất gần đây <Chip tone="neutral">{issuedRows.length}</Chip></div>
      {issuedRows.length === 0 && <EmptyState bare message="Chưa có phiếu nào." />}
      {issuedRows.length > 0 && <div style={card}>
        {isMobile ? (
          <div style={{ padding: 10 }}>
            <MobileListCards
              emptyText="Chưa có phiếu nào."
              items={issuedRows.map(s => ({
                key: s.key,
                title: <span style={{ fontWeight: 600 }}>{s.code}</span>,
                badge: <span style={{ fontSize: 12, color: 'var(--text3)', whiteSpace: 'nowrap' }}>{s.at ? format(new Date(s.at), 'dd/MM HH:mm') : '—'}</span>,
                subtitle: <SlipContent text={s.content} />,
                meta: [
                  { label: 'Người nhận', value: s.recipient },
                  ...(s.signedUrls.length > 0 ? [{
                    label: 'Phiếu ký',
                    value: <>{s.signedUrls.map((u, i) => <a key={u} href={u} target="_blank" rel="noopener noreferrer" style={{ display: 'inline-flex', alignItems: 'center', minHeight: 36, color: 'var(--module-accent, var(--blue))', marginRight: 10 }}>ảnh {i + 1}</a>)}</>,
                  }] : []),
                ],
              }))}
            />
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            {/* 07/12 (V15): trên điện thoại cuộn ngang thay vì ép cột "Nội dung" xuống dòng từng chữ. */}
            <table style={{ width: '100%', minWidth: 600, borderCollapse: 'collapse' }}>
              <thead><tr><th style={th}>Số phiếu</th><th style={th}>Ngày xuất</th><th style={th}>Nội dung</th><th style={th}>Người nhận</th><th style={th}>Phiếu ký</th></tr></thead>
              <tbody>
                {issuedRows.map(s => (
                  <tr key={s.key} style={{ borderTop: '1px solid var(--border)' }}>
                    <td style={{ ...td, fontWeight: 600, whiteSpace: 'nowrap' }}>{s.code}</td>
                    <td style={{ ...td, whiteSpace: 'nowrap' }}>{s.at ? format(new Date(s.at), 'dd/MM HH:mm') : '—'}</td>
                    <td style={td}><SlipContent text={s.content} /></td>
                    <td style={td}>{s.recipient}</td>
                    <td style={td}>{s.signedUrls.map((u, i) => <a key={u} href={u} target="_blank" rel="noopener noreferrer" style={{ display: 'inline-block', padding: '6px 2px', color: 'var(--module-accent, var(--blue))', marginRight: 6 }}>ảnh {i + 1}</a>)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>}
    </div>
  )
}

function DraftSlip({ slip, onChanged }: { slip: IssueSlip; onChanged: () => void }) {
  const [files, setFiles] = useState<File[]>([])
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [cancelling, setCancelling] = useState(false)
  const [reason, setReason] = useState('')
  // Giữ key + ảnh đã tải giữa các lần bấm lại của cùng 1 lần xác nhận.
  const [confirmKey] = useState(() => newUuid())
  const uploaded = useRef(new WeakMap<File, string>())

  const confirm = async () => {
    setBusy(true); setErr('')
    try {
      const urls: string[] = []
      for (const f of files) {
        let u = uploaded.current.get(f)
        if (!u) { u = await uploadDocument(f); uploaded.current.set(f, u) }
        urls.push(u)
      }
      await confirmIssueSlip(slip.id, urls, confirmKey)
      onChanged()
    } catch (e) {
      setErr(errMsg(e, 'Không xuất được'))
    } finally {
      setBusy(false)
    }
  }

  const cancel = async () => {
    setBusy(true); setErr('')
    try {
      await cancelIssueSlip(slip.id, reason.trim())
      onChanged()
    } catch (e) {
      setErr(errMsg(e, 'Không huỷ được'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div style={card}>
      <div style={{ ...head, background: 'var(--bg-fffbeb)' }}>
        <b style={{ fontWeight: 600, fontSize: 14 }}>{slip.code}</b>
        <span style={{ fontSize: 12, color: 'var(--text3)' }}>{slip.warehouseName} · lập {format(new Date(slip.createdAt), 'dd/MM HH:mm')}{slip.createdByName ? ` · ${slip.createdByName}` : ''}{slip.weavingPointName ? ` · điểm đan ${slip.weavingPointName}` : slip.recipientName ? ` · người nhận ${slip.recipientName}` : ''}{slip.pairedSlipCode ? ` · đi cùng phiếu mảnh ${slip.pairedSlipCode}` : ''}</span>
        <div style={{ flex: 1 }} />
        <button onClick={() => printIssueSlip(slip)} style={ghost}><Printer size={13} /> In phiếu</button>
        <button onClick={() => setCancelling(c => !c)} disabled={busy} style={ghost}>Huỷ phiếu</button>
      </div>
      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead><tr><th style={th}>Loại</th><th style={th}>Mã hàng</th><th style={th}>Tên</th><th style={th}>Lệnh</th><th style={{ ...th, textAlign: 'right' }}>Số lượng</th><th style={th}>ĐVT</th></tr></thead>
          <tbody>
            {slip.lines.map(l => (
              <tr key={l.id} style={{ borderTop: '1px solid var(--border)' }}>
                <td style={td}>{slipKindLabel(l.kind, l.stage)}</td>
                <td style={{ ...td, fontWeight: 600, fontSize: 12, whiteSpace: 'nowrap' }}>{l.materialCode}</td>
                <td style={td}>{l.kind === 'SEGMENT_HANDOVER' ? (l.segmentLabel ?? l.materialName) : l.materialName}{l.barLengthMm ? ` · cây ${l.barLengthMm}mm` : ''}{l.kind === 'WEAVING_MATERIAL' && l.issuePackQty ? <span style={{ color: 'var(--text3)' }}> · {packsText(l.qty, l.issuePackQty)}, dùng chung cả lệnh</span> : l.kind === 'WEAVING_MATERIAL' && l.pieceName ? <span style={{ color: 'var(--text3)' }}> · kèm {l.pieceName}</span> : null}{l.note ? <span style={{ color: 'var(--text3)' }}> · {l.note}</span> : null}</td>
                <td style={{ ...td, fontWeight: 600, fontSize: 12, whiteSpace: 'nowrap' }}>{l.lenhCode ?? (l.kind === 'SHARED' ? 'Dùng chung' : '—')}{l.sku ? ` · ${l.sku}` : ''}</td>
                <td style={{ ...td, textAlign: 'right', fontWeight: 700 }}>{fmtQty(l.qty)}</td>
                <td style={{ ...td, color: 'var(--text3)' }}>{l.unit}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', padding: '10px 14px', borderTop: '1px solid var(--border)' }}>
        <label style={{ ...ghost, cursor: 'pointer' }}>
          <Paperclip size={13} /> Ảnh phiếu đã ký <span style={{ color: 'var(--fg-dc2626, #dc2626)' }}>*</span>
          <input type="file" accept="image/*,application/pdf" multiple hidden onChange={e => { const fl = Array.from(e.target.files ?? []); setFiles(prev => [...prev, ...fl]); e.target.value = '' }} />
        </label>
        {files.map((f, i) => (
          <span key={i} style={{ fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            {f.name}
            <button onClick={() => setFiles(prev => prev.filter((_, j) => j !== i))} aria-label={`Bỏ ${f.name}`} style={{ border: 'none', background: 'none', cursor: 'pointer', color: 'var(--text3)', padding: 0 }}><X size={12} /></button>
          </span>
        ))}
        <div style={{ flex: 1 }} />
        <button onClick={() => void confirm()} disabled={files.length === 0 || busy} style={buttonStyle('primary', 'md', !(files.length > 0 && !busy))}>
          {busy ? 'Đang ghi…' : 'Xác nhận xuất'}
        </button>
      </div>
      {files.length === 0 && <div style={{ padding: '0 14px 10px', fontSize: 12, color: 'var(--text3)' }}>In phiếu → người nhận ký → chụp tải lên rồi mới xác nhận xuất được. Tồn kho chỉ trừ lúc xác nhận.</div>}
      {slip.lines.some(l => l.kind === 'STEEL' || l.kind === 'MATERIAL_YIELD' || l.kind === 'MATERIAL_YIELD_RECIPE') && (
        <div style={{ padding: '0 14px 10px', fontSize: 12, color: 'var(--amber)' }}>
          Sắt cây / Sắt La / thanh nhôm: xác nhận xuất là tổ Phôi coi như đã nhận đủ và làm được ngay, không xác nhận nhận nữa. Người ký nhận trên phiếu chịu trách nhiệm nếu thiếu.
        </div>
      )}
      {cancelling && (
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', padding: '0 14px 12px' }}>
          <input value={reason} onChange={e => setReason(e.target.value)} placeholder="Lý do huỷ (vd in sai)" style={{ ...input, flex: 1, minWidth: 200 }} aria-label="Lý do huỷ phiếu" />
          <button onClick={() => void cancel()} disabled={busy || reason.trim().length < 3} style={buttonStyle('danger', 'md', !(!busy && reason.trim().length >= 3))}>Xác nhận huỷ</button>
        </div>
      )}
      {err && <div style={{ padding: '0 14px 12px', fontSize: 12, color: 'var(--fg-dc2626, #dc2626)' }}>{err}</div>}
    </div>
  )
}
