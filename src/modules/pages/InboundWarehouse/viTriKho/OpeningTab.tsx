'use client'

/**
 * Tab "Đếm đầu kỳ" của thủ kho Thành phẩm (lượt 6c, 02/12/2026 - Quản lý 30/11 C17a, câu 10b; 02/12 câu 1-5):
 *  - quét ô -> chọn SKU -> chọn lệnh / PO nếu biết, không biết thì "Chưa rõ PO" -> số bộ -> Lưu;
 *  - hàng "chưa rõ PO" nằm riêng, Sales được báo để gán PO (chưa gán thì không load cont được);
 *  - nhập dần nhiều lần, xong bấm "Chốt đầu kỳ" (khoá kho; Admin mở lại).
 * Hàng đã đóng gói trong phần mềm mà chưa có ô vẫn cất ở tab "Tồn kho thùng" như cũ; đếm đầu kỳ dùng trước số đó, phần vượt ghi
 * "đóng gói đầu kỳ" để xuất được.
 */
import { useEffect, useState } from 'react'
import { format } from 'date-fns'
import { useFetch } from '../../../../hooks/useFetch'
import { useRetrySafeKey } from '../../../../hooks/useRetrySafeKey'
import { useAuth } from '../../../../context/AuthContext'
import { useConfirm } from '../../../../hooks/useConfirm'
import { getWarehouses, type BeWarehouse } from '../../../../services/warehouses-api'
import {
  closeOpening, countOpening, getOpening, getOpeningItems, lookupLocation, reopenOpening, searchOpeningSku,
  type FgItemOption, type FgSkuOption,
} from '../../../../services/vi-tri-kho-api'
import LoadingState from '../../../../components/LoadingState'
import LoadErrorState from '../../../../components/LoadErrorState'
import MobileListCards from '../../../../components/MobileListCards'
import { useIsMobile } from '../../../../hooks/useMediaQuery'
import { fmtNum } from '../../../../utils/numberFormat'
import { errMsg } from '../../../../utils/errors'
import { toQty } from './viTriKhoModel'
import { box, btn, inputStyle, note, numStyle, panel, ScanInput, sub, tabBtn, td, tdR, th, thR } from './vtkUi'

type Flash = { tone: 'ok' | 'err' | 'warn'; text: string } | null
const when = (iso: string) => format(new Date(iso), 'dd/MM HH:mm')
/** Lựa chọn lệnh: '' = chưa chọn, 'none' = chưa rõ PO, còn lại = itemId. */
type Pick = '' | 'none' | string

export default function OpeningTab() {
  const { user } = useAuth()
  const isAdmin = user?.role === 'ADMIN'
  const isMobile = useIsMobile()
  // Admin / Giám đốc không gắn kho: chọn kho Thành phẩm để xem (Admin "Mở lại" sau khi chốt). Đếm + chốt là việc thủ kho.
  const noScope = !user?.warehouseScope
  const [fgWhs, setFgWhs] = useState<BeWarehouse[]>([])
  const [whCode, setWhCode] = useState('')
  useEffect(() => {
    if (!noScope) return
    getWarehouses().then((ws) => {
      const fg = ws.filter((w) => w.kind === 'THANH_PHAM' && w.isActive)
        .sort((x, y) => x.name.localeCompare(y.name, 'vi', { numeric: true }))
      setFgWhs(fg)
      setWhCode((c) => c || fg[0]?.code || '')
    }).catch(() => setFgWhs([]))
  }, [noScope])
  const { data, isLoading, error, refetch } = useFetch(
    () => (noScope && !whCode ? new Promise<never>(() => {}) : getOpening(noScope ? whCode : undefined)),
    [noScope, whCode],
  )
  const [loc, setLoc] = useState<{ token: string; code: string } | null>(null)
  const [q, setQ] = useState('')
  const [skus, setSkus] = useState<FgSkuOption[]>([])
  const [sku, setSku] = useState<FgSkuOption | null>(null)
  const [items, setItems] = useState<FgItemOption[]>([])
  const [pick, setPick] = useState<Pick>('')
  const [qty, setQty] = useState('')
  const [busy, setBusy] = useState(false)
  const [flash, setFlash] = useState<Flash>(null)
  const retryKey = useRetrySafeKey()
  // Hộp xác nhận của app, không dùng confirm() của trình duyệt - trình duyệt có thể chặn (Quản lý báo 03/12 ở "Sửa gán").
  const { ask, confirmModal } = useConfirm()

  // Tìm SKU khi gõ >= 2 ký tự (trễ 300 ms).
  useEffect(() => {
    const s = q.trim()
    if (sku || s.length < 2) { setSkus([]); return }
    const t = setTimeout(() => {
      searchOpeningSku(s).then((r) => setSkus(r.skus)).catch(() => setSkus([]))
    }, 300)
    return () => clearTimeout(t)
  }, [q, sku])

  // Chọn SKU -> các lệnh / PO còn nhận hàng của SKU.
  useEffect(() => {
    setItems([]); setPick('')
    if (!sku) return
    getOpeningItems(sku.id).then((r) => setItems(r.items)).catch((e) => setFlash({ tone: 'err', text: errMsg(e) }))
  }, [sku])

  const picker = noScope && (
    <label style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
      <span>Kho thành phẩm</span>
      <select value={whCode} onChange={(e) => setWhCode(e.target.value)} style={inputStyle}>
        {fgWhs.length === 0 && <option value="">Không có kho thành phẩm</option>}
        {fgWhs.map((w) => <option key={w.code} value={w.code}>{w.name}</option>)}
      </select>
    </label>
  )
  if (isLoading && !data) return <>{picker}<LoadingState /></>
  if (error || !data) return <>{picker}<LoadErrorState error={error ?? 'Không rõ nguyên nhân'} onRetry={refetch} /></>
  if (!data.enabled) return <div style={note('warn')}>Vị trí kho chưa bật.</div>
  const closed = data.closedAt != null

  const scan = async (token: string) => {
    setFlash(null)
    try {
      const r = await lookupLocation(token)
      if (r.enabled) setLoc({ token, code: r.location.code })
    } catch (e) { setFlash({ tone: 'err', text: errMsg(e) }) }
  }
  const n = toQty(qty)
  const chosen = pick && pick !== 'none' ? items.find((i) => i.itemId === pick) : undefined
  const over = chosen ? n > chosen.roomQty : false
  const okToSave = !closed && !!loc && !!sku && pick !== '' && n > 0 && !over && !busy

  const save = async () => {
    if (!loc || !sku) return
    setBusy(true); setFlash(null)
    const body = {
      locationToken: loc.token,
      mfgProductId: sku.id,
      qty: n,
      ...(pick !== 'none' ? { itemId: pick } : {}),
    }
    try {
      await countOpening(body, retryKey.take(body))
      retryKey.settle()
      setFlash({
        tone: 'ok',
        text: pick === 'none'
          ? `Đã ghi ${n} bộ ${sku.sku} "chưa rõ PO" ở ô ${loc.code} - đã báo Sales gán PO`
          : `Đã ghi ${n} bộ ${sku.sku} vào ô ${loc.code} (lệnh ${chosen?.lenhCode})`,
      })
      setQty(''); setPick('')
      if (chosen) getOpeningItems(sku.id).then((r) => setItems(r.items)).catch(() => undefined)
      refetch()
    } catch (e) { retryKey.settle(e); setFlash({ tone: 'err', text: errMsg(e) }) } finally { setBusy(false) }
  }

  const close = () => {
    ask({
      title: 'Chốt đầu kỳ',
      message: `Chốt đầu kỳ ${data.warehouse.name}? Sau khi chốt không nhập đếm đầu kỳ được nữa (Admin mới mở lại được).`,
      confirmLabel: 'Chốt đầu kỳ',
    }, async () => {
      try { await closeOpening() } catch (e) { throw new Error(errMsg(e)) }
      refetch()
    })
  }
  const reopen = async () => {
    try { await reopenOpening(data.warehouse.code); refetch() } catch (e) { setFlash({ tone: 'err', text: errMsg(e) }) }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {confirmModal}
      {picker}
      <div style={note(closed ? 'ok' : 'warn')}>
        {closed
          ? <>Đã chốt đầu kỳ {data.warehouse.name} lúc {when(data.closedAt!)}{data.closedByName ? ` (${data.closedByName})` : ''}.
            {' '}Hàng mới vào ô qua đóng gói / cất hàng như thường.{isAdmin && <> <button type="button" onClick={() => void reopen()} style={{ ...btn(false), marginLeft: 8 }}>Mở lại</button></>}</>
          : noScope
            ? <>{data.warehouse.name} chưa chốt đầu kỳ. Thủ kho kho này đếm và bấm <b>Chốt đầu kỳ</b>; bạn chỉ xem.</>
            : <>Đếm thực tế từng ô của {data.warehouse.name}. Hàng không rõ thuộc lệnh / PO nào thì chọn <b>Chưa rõ PO</b> - Sales sẽ gán sau
            (chưa gán thì không load cont được). Đếm xong hết thì bấm <b>Chốt đầu kỳ</b>.</>}
      </div>

      {!closed && !noScope && (
        <div style={{ ...panel, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <ScanInput label="Quét ô" onToken={(t) => void scan(t)} />
            <span>{loc ? <>Ô <b>{loc.code}</b></> : 'Chưa quét ô'}</span>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            {sku
              ? <span>SKU <b>{sku.sku}</b> <span style={sub}>{sku.productName}</span>
                <button type="button" onClick={() => { setSku(null); setQ('') }} style={{ ...btn(false), marginLeft: 8 }}>Đổi SKU</button></span>
              : <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Gõ mã / tên SKU (ít nhất 2 ký tự)"
                aria-label="Tìm SKU" style={{ ...inputStyle, width: '100%', maxWidth: 320, minHeight: 36, boxSizing: 'border-box' }} />}
          </div>
          {!sku && skus.length > 0 && (
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {skus.map((s) => (
                <button key={s.id} type="button" onClick={() => setSku(s)} style={tabBtn(false)}>{s.sku} · {s.productName}</button>
              ))}
            </div>
          )}
          {sku && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span style={sub}>Hàng thuộc lệnh / PO nào?</span>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button type="button" onClick={() => setPick('none')} style={tabBtn(pick === 'none')}>Chưa rõ PO</button>
                {items.map((i) => (
                  <button key={i.itemId} type="button" onClick={() => setPick(i.itemId)} style={tabBtn(pick === i.itemId)}
                    title={i.sameWarehouse ? undefined : `Lệnh của kho ${i.warehouseCode ?? 'khác'}`}>
                    Lệnh {i.lenhCode} · PO {i.poCode ?? '—'} · còn nhận {i.roomQty} bộ{i.sameWarehouse ? '' : ' · kho khác'}
                  </button>
                ))}
              </div>
              {items.length === 0 && <span style={sub}>SKU này không có lệnh nào còn nhận hàng - chọn “Chưa rõ PO”.</span>}
            </div>
          )}
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <input value={qty} onChange={(e) => setQty(e.target.value)} inputMode="numeric" placeholder="Số bộ"
              aria-label="Số bộ đếm được" style={numStyle} />
            <button type="button" disabled={!okToSave} onClick={() => void save()} style={btn(true, !okToSave)}>
              {busy ? 'Đang lưu…' : 'Lưu'}
            </button>
            {over && chosen && <span style={{ fontSize: 12, color: 'var(--fg-c62828)' }}>Lệnh {chosen.lenhCode} chỉ còn nhận {chosen.roomQty} bộ</span>}
          </div>
        </div>
      )}
      {flash && <div style={note(flash.tone)}>{flash.text}</div>}

      <div>
        <b>Hàng “chưa rõ PO” ({data.unassigned.reduce((s, u) => s + u.qty, 0)} bộ)</b>
        <span style={{ ...sub, marginLeft: 8 }}>Sales gán PO ở màn “Hàng chưa rõ PO”</span>
        {isMobile ? (
          <div style={{ marginTop: 6 }}>
            <MobileListCards
              emptyText="Không có"
              items={data.unassigned.map((u) => ({
                key: u.id,
                title: <>{u.locationCode} · {u.sku}</>,
                subtitle: `${u.productName} · ${when(u.updatedAt)}`,
                aside: fmtNum(u.qty),
                asideLabel: 'Số bộ',
              }))}
            />
          </div>
        ) : (
        <div style={{ ...box, marginTop: 6 }}>
          <table style={{ width: '100%', minWidth: 520, borderCollapse: 'collapse' }}>
            <thead><tr><th style={th}>Ô</th><th style={th}>SKU</th><th style={thR}>Số bộ</th><th style={th}>Cập nhật</th></tr></thead>
            <tbody>
              {data.unassigned.length === 0 && <tr><td colSpan={4} style={{ ...td, color: 'var(--text3)' }}>Không có</td></tr>}
              {data.unassigned.map((u) => (
                <tr key={u.id} style={{ borderTop: '1px solid var(--border)' }}>
                  <td style={td}><b>{u.locationCode}</b></td>
                  <td style={td}>{u.sku} <span style={sub}>{u.productName}</span></td>
                  <td style={tdR}>{fmtNum(u.qty)}</td>
                  <td style={td}>{when(u.updatedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        )}
      </div>

      <div>
        <b>Đã đếm ({data.lines.length} lần)</b>
        {isMobile ? (
          <div style={{ marginTop: 6 }}>
            <MobileListCards
              emptyText="Chưa đếm ô nào"
              items={data.lines.map((l) => ({
                key: l.id,
                title: <>{l.locationCode} · {l.sku}</>,
                subtitle: `${when(l.createdAt)}${l.countedByName ? ` · ${l.countedByName}` : ''}`,
                aside: fmtNum(l.qty),
                asideLabel: 'Số bộ',
                meta: [
                  { label: 'Lệnh / PO', value: l.unassigned ? 'Chưa rõ PO' : `Lệnh ${l.lenhCode} · PO ${l.poCode ?? '—'}` },
                  { label: 'Đóng gói đầu kỳ', value: l.openingPackedQty > 0 ? fmtNum(l.openingPackedQty) : null },
                ],
              }))}
            />
          </div>
        ) : (
        <div style={{ ...box, marginTop: 6 }}>
          <table style={{ width: '100%', minWidth: 760, borderCollapse: 'collapse' }}>
            <thead>
              <tr>
                <th style={th}>Lúc</th><th style={th}>Ô</th><th style={th}>SKU</th><th style={th}>Lệnh / PO</th>
                <th style={thR}>Số bộ</th><th style={thR}>Đóng gói đầu kỳ</th><th style={th}>Người đếm</th>
              </tr>
            </thead>
            <tbody>
              {data.lines.length === 0 && <tr><td colSpan={7} style={{ ...td, color: 'var(--text3)' }}>Chưa đếm ô nào</td></tr>}
              {data.lines.map((l) => (
                <tr key={l.id} style={{ borderTop: '1px solid var(--border)' }}>
                  <td style={td}>{when(l.createdAt)}</td>
                  <td style={td}><b>{l.locationCode}</b></td>
                  <td style={td}>{l.sku}</td>
                  <td style={td}>{l.unassigned ? <i>Chưa rõ PO</i> : <>Lệnh {l.lenhCode} · PO {l.poCode ?? '—'}</>}</td>
                  <td style={tdR}>{fmtNum(l.qty)}</td>
                  <td style={tdR}>{l.openingPackedQty > 0 ? fmtNum(l.openingPackedQty) : '—'}</td>
                  <td style={td}>{l.countedByName ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        )}
      </div>

      {!closed && !noScope && (
        <div>
          <button type="button" onClick={() => void close()} style={btn(true)}>Chốt đầu kỳ</button>
        </div>
      )}
    </div>
  )
}
