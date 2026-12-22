'use client'

/**
 * Gói 1 đổi cách làm (Quản lý 08/12/2026, câu 2 hỏi lại): KCS chuyền kiểm ghi mảnh lỗi ở màn riêng khi phần công nhân quét (CK_DG_QR)
 * đang tắt; thủ kho thành phẩm chỉ nhập số đạt. Chốt: số lỗi tách riêng số đạt (1a), "trả về làm lại" chỉ ghi số theo dõi - xưởng tự xử lý
 * (2a), ghi lúc nào cũng được (3a), bắt buộc ≥1 ảnh, ghi nhầm thì KCS tự huỷ dòng kèm lý do. Mảnh có đan tách lỗi khung / đan / cả hai
 * (chốt 30/11); mảnh không đan chỉ có lỗi khung.
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import { Camera, X } from 'lucide-react'
import {
  addKcsCkDefectReason, cancelKcsCkDefect, getKcsCkDefects, getKcsCkItems, recordKcsCkDefect,
  type CkDefectReason, type KcsCkDefect, type KcsCkHandling, type KcsCkItem, type KcsCkPiece,
} from '../../../../services/ck-dg-api'
import { ApiError } from '../../../../services/core/apiError'
import { uploadImage } from '../../../../services/uploads-api'
import { describeError, hhmm } from '../floorUi'
import { errText, fmtQty } from '../scan/scanModel'
import EmptyState from '../../../../components/EmptyState'
import { Banner, ConfirmSheet } from '../scan/ScanParts'
import { btn, card, chipRow, column, fieldInput, hint, label, loadingText, numInput, pickChip, tabColumn } from '../scan/scanUi'
import { kcsDefectOverText, toQty } from './ckDgModel'
import { LoadError } from './KcsLoadError'

const HANDLING: [KcsCkHandling, string][] = [
  ['FIX_IN_PLACE', 'Sửa tại chỗ'],
  ['REWORK', 'Trả về làm lại'],
]
const handlingText = (h: KcsCkHandling) => (h === 'REWORK' ? 'Trả về làm lại' : 'Sửa tại chỗ')

const dayTime = (iso: string) =>
  new Date(iso).toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })

/** Gõ nguyên nhân mới -> lưu vào danh mục chuyền kiểm, chọn luôn. */
function AddReason({ onAdded }: { onAdded: (r: CkDefectReason, all: CkDefectReason[]) => void }) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const ok = text.trim().length >= 2
  if (!open) return <button type="button" style={pickChip(false)} onClick={() => setOpen(true)}>+ Thêm nguyên nhân mới</button>
  const save = async () => {
    setBusy(true); setErr(null)
    try {
      const r = await addKcsCkDefectReason(text.trim())
      onAdded(r.reason, r.defectReasons)
      setText(''); setOpen(false)
    } catch (e) { setErr(describeError(e).text) } finally { setBusy(false) }
  }
  return (
    <div style={column(6)}>
      <input aria-label="Nguyên nhân lỗi mới" value={text} maxLength={100} placeholder="Vd: Đan lỏng, khung cong…"
        style={fieldInput} onChange={(e) => setText(e.target.value)} />
      {err && <Banner tone="err">{err}</Banner>}
      <div style={chipRow}>
        <button type="button" disabled={!ok || busy} style={pickChip(true)} onClick={() => void save()}>{busy ? 'Đang lưu…' : 'Lưu nguyên nhân'}</button>
        <button type="button" disabled={busy} style={pickChip(false)} onClick={() => { setOpen(false); setText(''); setErr(null) }}>Huỷ</button>
      </div>
    </div>
  )
}

/** 1 dòng lỗi đã ghi + nút huỷ (bắt buộc lý do). */
function DefectRow({ d, onCancelled }: { d: KcsCkDefect; onCancelled: () => void }) {
  const [open, setOpen] = useState(false)
  const [why, setWhy] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const split = d.weaveQty || d.bothQty ? ` (khung ${d.frameQty}, đan ${d.weaveQty}, cả hai ${d.bothQty})` : ''
  const cancel = async () => {
    setBusy(true); setErr(null)
    try { await cancelKcsCkDefect(d.id, why.trim()); onCancelled() } catch (e) { setErr(describeError(e).text); setBusy(false) }
  }
  return (
    <div style={{ ...card, ...column(6), opacity: d.cancelledAt ? 0.6 : 1 }}>
      <div style={{ fontWeight: 700 }}>
        {d.pieceName}: {fmtQty(d.qty)} lỗi{split} · {handlingText(d.handling)}
      </div>
      <div style={hint}>{d.reason}{d.note ? ` · ${d.note}` : ''}</div>
      <div style={hint}>{d.recordedBy ?? '—'} · {dayTime(d.recordedAt)}</div>
      {d.photoUrls.length > 0 && (
        <div style={chipRow}>
          {d.photoUrls.map((u) => (
            <a key={u} href={u} target="_blank" rel="noreferrer" aria-label="Xem ảnh lỗi">
              {/* eslint-disable-next-line @next/next/no-img-element -- ảnh Cloudinary KCS chụp */}
              <img src={u} alt="Ảnh lỗi" width={56} height={56} style={{ objectFit: 'cover', borderRadius: 8, border: '1px solid var(--border)' }} />
            </a>
          ))}
        </div>
      )}
      {d.cancelledAt ? (
        <div style={{ ...hint, fontWeight: 600 }}>Đã huỷ ({d.cancelledBy ?? '—'}, {dayTime(d.cancelledAt)}): {d.cancelReason}</div>
      ) : open ? (
        <div style={column(6)}>
          <input aria-label="Lý do huỷ dòng lỗi" value={why} maxLength={300} placeholder="Vd: ghi nhầm mảnh, nhầm số"
            style={fieldInput} onChange={(e) => setWhy(e.target.value)} />
          {err && <Banner tone="err">{err}</Banner>}
          <div style={chipRow}>
            <button type="button" disabled={!why.trim() || busy} style={pickChip(true)} onClick={() => void cancel()}>{busy ? 'Đang huỷ…' : 'Huỷ dòng này'}</button>
            <button type="button" disabled={busy} style={pickChip(false)} onClick={() => { setOpen(false); setWhy(''); setErr(null) }}>Thôi</button>
          </div>
        </div>
      ) : (
        <div style={chipRow}>
          <button type="button" style={pickChip(false)} onClick={() => setOpen(true)}>Ghi nhầm - huỷ dòng</button>
        </div>
      )}
    </div>
  )
}

function DefectForm({ item, piece, reasons, onReasons, onDone, onBack }: {
  item: KcsCkItem
  piece: KcsCkPiece
  reasons: CkDefectReason[]
  onReasons: (all: CkDefectReason[]) => void
  onDone: (text: string) => void
  onBack: () => void
}) {
  const [frame, setFrame] = useState(0)
  const [weave, setWeave] = useState(0)
  const [both, setBoth] = useState(0)
  const [handling, setHandling] = useState<KcsCkHandling | null>(null)
  const [reasonId, setReasonId] = useState('')
  const [photos, setPhotos] = useState<string[]>([])
  const [note, setNote] = useState('')
  const [uploading, setUploading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const qty = piece.isWoven ? frame + weave + both : frame
  // Câu 2 (Quản lý 21/12/2026): ghi lỗi nhiều lần vẫn được, nhưng tổng đã ghi + lần này vượt số chờ nhập đạt thì phải xác nhận lại.
  const [overFromServer, setOverFromServer] = useState<{ qty: number; text: string } | null>(null)
  const over = (overFromServer?.qty === qty ? overFromServer.text : null) ?? kcsDefectOverText(piece.kcsDefectQty ?? 0, qty, piece.uncheckedQty)
  const block =
    qty <= 0 ? 'Nhập số mảnh lỗi.'
      : qty > piece.uncheckedQty ? `Chỉ còn ${fmtQty(piece.uncheckedQty)} mảnh đã về mà chưa qua kiểm.`
      : !handling ? 'Chọn sửa tại chỗ hay trả về làm lại.'
      : !reasonId ? 'Chọn nguyên nhân lỗi.'
      : photos.length === 0 ? 'Chụp ít nhất 1 ảnh lỗi.'
      : null
  const addPhoto = async (f: File) => {
    setUploading(true); setErr(null)
    try { const u = await uploadImage(f); setPhotos((p) => [...p, u].slice(0, 10)) } catch (e) { setErr(errText(e)) } finally { setUploading(false) }
  }
  const save = async () => {
    if (!handling) return
    setBusy(true); setErr(null)
    try {
      await recordKcsCkDefect({
        productionInvoiceItemId: item.productionInvoiceItemId, pieceId: piece.pieceId,
        frameQty: frame, weaveQty: piece.isWoven ? weave : 0, bothQty: piece.isWoven ? both : 0,
        handling, defectReasonId: reasonId, photoUrls: photos, ...(note.trim() ? { note: note.trim() } : {}),
        ...(over ? { confirmOver: true } : {}),
      })
      onDone(`Đã ghi ${fmtQty(qty)} lỗi ${piece.pieceName} · ${item.lenhCode} · ${handlingText(handling)} · ${hhmm()}`)
    } catch (e) {
      setBusy(false)
      // Người khác vừa ghi lỗi mảnh này: số trên màn đã cũ, BE đòi xác nhận - giữ hộp xác nhận, hiện câu cảnh báo của BE.
      if (!over && e instanceof ApiError && e.statusCode === 409 && e.message.includes('chờ nhập đạt')) {
        setOverFromServer({ qty, text: e.message })
        return
      }
      setErr(describeError(e).text); setConfirming(false)
    }
  }
  const qtyInput = (aria: string, v: number, set: (n: number) => void) => (
    <input aria-label={aria} inputMode="numeric" value={String(v)} style={{ ...numInput, width: '100%' }}
      onChange={(e) => set(toQty(e.target.value))} />
  )

  return (
    <div style={tabColumn}>
      <div style={{ ...card, ...column(4) }}>
        <div style={{ fontSize: 17, fontWeight: 700 }}>{item.lenhCode} · {item.skuCode}</div>
        <div style={hint}>{piece.pieceName} · đã về {fmtQty(piece.readyQty)}, thủ kho nhập đạt {fmtQty(piece.checkedQty)}, chưa qua kiểm {fmtQty(piece.uncheckedQty)}</div>
      </div>
      <div style={{ ...card, ...column(14) }}>
        {piece.isWoven ? (
          <div style={column(6)}>
            <span style={label}>Số mảnh lỗi theo loại</span>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
              <label style={column(4)}><span style={hint}>Lỗi khung</span>{qtyInput('Lỗi khung', frame, setFrame)}</label>
              <label style={column(4)}><span style={hint}>Lỗi đan</span>{qtyInput('Lỗi đan', weave, setWeave)}</label>
              <label style={column(4)}><span style={hint}>Lỗi cả hai</span>{qtyInput('Lỗi cả hai', both, setBoth)}</label>
            </div>
            <div style={hint}>Tổng {fmtQty(qty)} mảnh. Lỗi cả hai = hỏng cả khung lẫn đan.</div>
          </div>
        ) : (
          <label style={column(6)}><span style={label}>Số mảnh lỗi (mảnh không đan - lỗi khung)</span>{qtyInput('Số mảnh lỗi', frame, setFrame)}</label>
        )}
        <div style={column(6)}>
          <span style={label}>Xử lý</span>
          <div style={chipRow}>
            {HANDLING.map(([h, t]) => (
              <button key={h} type="button" aria-pressed={handling === h} style={pickChip(handling === h)} onClick={() => setHandling(h)}>{t}</button>
            ))}
          </div>
          <div style={hint}>Sửa xong / làm lại xong quay về chuyền kiểm thì thủ kho nhập đạt như mảnh thường. Trả về làm lại: xưởng tự đưa mảnh về tổ.</div>
        </div>
        <label style={column(6)}><span style={label}>Nguyên nhân</span>
          <select value={reasonId} onChange={(e) => setReasonId(e.target.value)} style={fieldInput} aria-label="Nguyên nhân lỗi">
            <option value="">- Chọn nguyên nhân -</option>
            {reasons.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
          </select></label>
        <AddReason onAdded={(r, all) => { onReasons(all); setReasonId(r.id) }} />
        <div style={column(6)}>
          <span style={label}>Ảnh lỗi (bắt buộc)</span>
          <div style={{ ...chipRow, alignItems: 'center' }}>
            {photos.map((u) => (
              <span key={u} style={{ position: 'relative' }}>
                {/* eslint-disable-next-line @next/next/no-img-element -- ảnh KCS vừa chụp */}
                <img src={u} alt="Ảnh lỗi" width={64} height={64} style={{ objectFit: 'cover', borderRadius: 8 }} />
                <button type="button" aria-label="Bỏ ảnh này" onClick={() => setPhotos((p) => p.filter((x) => x !== u))}
                  style={{ position: 'absolute', top: -6, right: -6, width: 24, height: 24, borderRadius: 12, border: 'none', background: 'var(--text)', color: 'var(--surface)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
                  <X size={14} aria-hidden />
                </button>
              </span>
            ))}
            <button type="button" disabled={uploading || photos.length >= 10} style={pickChip(false)} onClick={() => fileRef.current?.click()}>
              <Camera size={18} aria-hidden /> {uploading ? 'Đang tải ảnh…' : photos.length ? 'Chụp thêm' : 'Chụp ảnh'}
            </button>
            <input ref={fileRef} type="file" accept="image/*" capture="environment" hidden
              onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void addPhoto(f) }} />
          </div>
        </div>
        <label style={column(6)}><span style={label}>Ghi chú (tuỳ chọn)</span>
          <input aria-label="Ghi chú" value={note} maxLength={500} style={fieldInput} onChange={(e) => setNote(e.target.value)} /></label>
        {err && <Banner tone="err">{err}</Banner>}
        {block && <div style={{ ...hint, fontWeight: 600 }}>{block}</div>}
        {!block && over && <Banner tone="warn">{over}</Banner>}
        <button type="button" disabled={!!block || busy || uploading} style={btn(true, !!block || busy || uploading)} onClick={() => setConfirming(true)}>Lưu lỗi</button>
        <button type="button" style={btn(false)} onClick={onBack}>Quay lại</button>
      </div>
      {confirming && handling && (
        <ConfirmSheet title="Xác nhận ghi lỗi chuyền kiểm" context={`${item.lenhCode} · ${item.skuCode} · ${piece.pieceName}`}
          rows={[
            ...(piece.isWoven
              ? [
                { label: 'Lỗi khung', value: fmtQty(frame) },
                { label: 'Lỗi đan', value: fmtQty(weave) },
                { label: 'Lỗi cả hai', value: fmtQty(both) },
              ]
              : [{ label: 'Số mảnh lỗi', value: fmtQty(qty) }]),
            { label: 'Xử lý', value: handlingText(handling) },
          ]}
          notes={over ? [over] : undefined}
          confirmLabel={over ? 'Vẫn ghi thêm lỗi' : 'Đúng, lưu'} busy={busy} onConfirm={() => void save()} onCancel={() => setConfirming(false)} />
      )}
    </div>
  )
}

export default function KcsGhiLoiPanel() {
  const [data, setData] = useState<{ items: KcsCkItem[]; defectReasons: CkDefectReason[] } | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [flash, setFlash] = useState<string | null>(null)
  const [itemId, setItemId] = useState<string | null>(null)
  const [pieceId, setPieceId] = useState<string | null>(null)
  const [defects, setDefects] = useState<KcsCkDefect[]>([])

  const load = useCallback(async () => {
    try { setData(await getKcsCkItems()); setErr(null) } catch (e) { setErr(errText(e)) }
  }, [])
  const loadDefects = useCallback(async (id: string | null) => {
    try { setDefects(await getKcsCkDefects(id ?? undefined)) } catch (e) { setErr(errText(e)) }
  }, [])
  // Tải danh sách khi mở - setState chỉ xảy ra sau khi request trả về.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load() }, [load])
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void loadDefects(itemId) }, [loadDefects, itemId])

  // Rà soát 18/12/2026: lỗi khi đã có dữ liệu chỉ hiện băng nhỏ, giữ form đang nhập; lần đầu lỗi thì có nút thử lại.
  if (err && !data) return <LoadError err={err} onRetry={() => { setErr(null); void load(); void loadDefects(itemId) }} />
  if (!data) return <div style={{ marginTop: 24, ...loadingText }}>Đang tải…</div>
  const errBanner = err ? <Banner tone="err">{err}</Banner> : null
  const item = data.items.find((i) => i.productionInvoiceItemId === itemId) ?? null
  const piece = item?.pieces.find((p) => p.pieceId === pieceId) ?? null

  if (item && piece) {
    return (
      <>{errBanner}<DefectForm item={item} piece={piece} reasons={data.defectReasons}
        onReasons={(all) => setData((d) => (d ? { ...d, defectReasons: all } : d))}
        onBack={() => setPieceId(null)}
        onDone={(text) => { setPieceId(null); setFlash(text); void load(); void loadDefects(itemId) }} /></>
    )
  }
  return (
    <div style={tabColumn}>
      <div>
        <h2 style={{ fontSize: 18, fontWeight: 700 }}>KCS chuyền kiểm - ghi lỗi</h2>
        <div style={hint}>Chọn lệnh, rồi chọn mảnh để ghi mảnh lỗi. Số đạt do thủ kho thành phẩm nhập; lỗi bạn ghi tách riêng, không trừ số đạt.</div>
      </div>
      {errBanner}
      {flash && <Banner tone="ok">{flash}</Banner>}
      {item ? (
        <>
          <div style={{ ...card, ...column(10) }}>
            <div style={{ fontSize: 17, fontWeight: 700 }}>{item.lenhCode} · {item.skuCode}</div>
            {item.skuName && <div style={hint}>{item.skuName}{item.workshopName ? ` · ${item.workshopName}` : ''}</div>}
            {item.pieces.map((p) => (
              <button key={p.pieceId} type="button" disabled={p.uncheckedQty <= 0} style={{ ...btn(false, p.uncheckedQty <= 0), textAlign: 'left', display: 'flex', justifyContent: 'space-between', gap: 8 }}
                onClick={() => { setFlash(null); setPieceId(p.pieceId) }}>
                <span>{p.pieceName}{p.isWoven ? ' (có đan)' : ''}</span>
                <span style={{ fontWeight: 400 }}>chưa qua kiểm {fmtQty(p.uncheckedQty)}{p.kcsDefectQty ? ` · đã ghi lỗi ${fmtQty(p.kcsDefectQty)}` : ''}</span>
              </button>
            ))}
            <button type="button" style={btn(false)} onClick={() => { setItemId(null); setFlash(null) }}>Chọn lệnh khác</button>
          </div>
          <div style={{ ...label, marginTop: 4 }}>Lỗi đã ghi của SKU này</div>
          {defects.length === 0
            ? <EmptyState message="Chưa ghi lỗi nào." />
            : defects.map((d) => <DefectRow key={d.id} d={d} onCancelled={() => { setFlash('Đã huỷ dòng lỗi.'); void load(); void loadDefects(itemId) }} />)}
        </>
      ) : data.items.length === 0 ? (
        <EmptyState message="Chưa có lệnh nào có mảnh đã về chuyền kiểm mà chưa qua kiểm." />
      ) : (
        data.items.map((i) => (
          <button key={i.productionInvoiceItemId} type="button" style={{ ...card, ...column(4), textAlign: 'left', cursor: 'pointer', color: 'var(--text)' }}
            onClick={() => { setFlash(null); setItemId(i.productionInvoiceItemId) }}>
            <span style={{ fontSize: 17, fontWeight: 700 }}>{i.lenhCode} · {i.skuCode}</span>
            <span style={hint}>{[i.skuName, i.salesOrderCode, i.workshopName].filter(Boolean).join(' · ')}</span>
            <span style={hint}>Chưa qua kiểm: {fmtQty(i.pieces.reduce((s, p) => s + p.uncheckedQty, 0))} mảnh</span>
          </button>
        ))
      )}
    </div>
  )
}
