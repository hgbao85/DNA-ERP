'use client'

/**
 * Xuất đan - PHIẾU 2 (nghiệp vụ 09/11/2026): kho Phụ kiện cấp dây, gỗ, đinh, nút kèm mảnh cho CÙNG điểm đan, giao cùng chuyến.
 * Khi kho Sơn lập phiếu xuất mảnh, hệ thống tính số vật tư cần cấp kèm (định mức / mảnh × số mảnh trên phiếu) và báo kho Phụ kiện.
 * Thủ kho Phụ kiện mở phiếu mảnh ở đây, sửa số thực cấp nếu cần, "Lập phiếu vật tư kèm" -> phiếu XK có số, in, điểm đan ký,
 * tải ảnh rồi mới trừ tồn (phần "Phiếu chờ ký" bên dưới).
 */
import { useState } from 'react'
import { format } from 'date-fns'
import { Printer } from 'lucide-react'
import { useFetch } from '../../../hooks/useFetch'
import { useRealtimeRefetch } from '../../../realtime/hooks'
import {
  createIssueSlip,
  getWeavingMaterialDemand,
  type IssueSlip,
  type WeavingMaterialDemand,
} from '../../../services/issue-slips-api'
import { errMsg } from '../../../utils/errors'
import { fmtQty } from '../../../utils/numberFormat'
import LoadingState from '../../../components/LoadingState'
import LoadErrorState from '../../../components/LoadErrorState'
import LenhCode from '../../../components/LenhCode'
import EmptyState from '../../../components/EmptyState'
import { buttonStyle } from '../../../components/ui/Button'
import { useIsMobile } from '../../../hooks/useMediaQuery'
import { BossPageHeader, InfoNote, TONE, num, mutedText, wrapText } from '../Boss/bossUi'
import PhieuXuatPage from './PhieuXuatPage'
import { IssueSlipCartProvider } from './IssueSlipCart'
import { printIssueSlip } from './printIssueSlip'
import { normalizeIssueInput, packsText, packsToQty, suggestPacks } from './issueQtyModel'

const th: React.CSSProperties = { padding: '8px 12px', fontSize: 12, fontWeight: 600, color: 'var(--text2)', textAlign: 'left', whiteSpace: 'nowrap' }
const td: React.CSSProperties = { padding: '8px 12px', fontSize: 13, verticalAlign: 'middle' }
const card: React.CSSProperties = { background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, overflow: 'hidden', marginBottom: 16 }
const head: React.CSSProperties = { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', padding: '10px 14px', background: 'var(--surface2)', borderBottom: '1px solid var(--border)' }
type DemandLine = WeavingMaterialDemand['lines'][number]
const pieceText = (l: DemandLine) => (l.pieces?.length ? l.pieces : [{ name: l.pieceName, qty: l.pieceQty }]).map(p => `${p.name} ×${p.qty}`).join(', ')
const fmt = (n: number) => String(Math.round(n * 10_000) / 10_000)

export default function KhoVatTuKemDanPage() {
  const { data, isLoading, error, refetch } = useFetch(getWeavingMaterialDemand, [])
  useRealtimeRefetch(['issue-slips', 'weaving-issues', 'stock'], () => { void refetch() })
  const demand = data ?? []

  return (
    <div style={{ maxWidth: 1280, margin: '0 auto' }}>
      <BossPageHeader
        title="Vật tư kèm đan"
        subtitle={<>Kho Sơn xuất mảnh cho điểm đan; kho Phụ kiện lập phiếu riêng cấp <b>dây, gỗ, đinh, nút</b> cho cùng điểm đan, giao cùng chuyến.</>}
      />
      {demand.length > 0 && <InfoNote>Số gợi ý = định mức / mảnh × số mảnh trên phiếu, trừ phần đã lập. Sửa theo số thực cấp.{demand.some(d => d.lines.some(l => l.issuePackQty)) && ' Vật tư cấp theo hộp: nhập số hộp, hộp còn dư của chuyến trước đã trừ vào chuyến này.'}</InfoNote>}

      <div style={{ fontSize: 14, fontWeight: 700, margin: '4px 0 10px' }}>Phiếu mảnh cần cấp vật tư kèm ({demand.length})</div>
      {isLoading ? <LoadingState /> : error ? <LoadErrorState error={error} onRetry={refetch} /> : demand.length === 0 ? (
        <div style={{ marginBottom: 16 }}><EmptyState message="Không có phiếu mảnh nào đang chờ vật tư kèm." /></div>
      ) : demand.map(d => <DemandCard key={d.slipId} demand={d} onDone={() => void refetch()} />)}

      <div style={{ fontSize: 15, fontWeight: 700, margin: '24px 0 10px' }}>Phiếu xuất của kho</div>
      <IssueSlipCartProvider>
        <PhieuXuatPage listOnly />
      </IssueSlipCartProvider>
    </div>
  )
}

function DemandCard({ demand, onDone }: { demand: WeavingMaterialDemand; onDone: () => void }) {
  const keyOf = (l: WeavingMaterialDemand['lines'][number]) => `${l.productionOrderId}:${l.pieceId}:${l.materialId}`
  const [qty, setQty] = useState<Record<string, string>>(() =>
    // Hàng đếm (22/12/2026): số gợi ý làm tròn lên (BE cho cấp tới ceil phần còn lại), ô chỉ nhận số nguyên.
    Object.fromEntries(demand.lines.map(l => [keyOf(l), l.issuePackQty ? String(suggestPacks(l.remainingQty, l.issuePackQty)) : fmt(l.countable ? Math.ceil(Number(fmt(l.remainingQty))) : l.remainingQty)])),
  )
  const setQtyOf = (l: WeavingMaterialDemand['lines'][number], v: string) =>
    setQty(p => ({ ...p, [keyOf(l)]: l.countable && !l.issuePackQty ? (normalizeIssueInput(v, { countable: true }) ?? p[keyOf(l)] ?? '') : v }))
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [created, setCreated] = useState<IssueSlip | null>(null)
  const isMobile = useIsMobile()

  const lines = demand.lines
    .map(l => ({ l, q: l.issuePackQty ? packsToQty(qty[keyOf(l)] ?? '', l.issuePackQty) : Number(qty[keyOf(l)]) }))
    .filter(x => x.q > 0)

  const create = async () => {
    setBusy(true); setErr('')
    try {
      const slip = await createIssueSlip({
        pairedSlipId: demand.slipId,
        lines: lines.map(({ l, q }) => ({
          kind: 'WEAVING_MATERIAL',
          materialId: l.materialId,
          productionOrderId: l.productionOrderId,
          pieceId: l.pieceId,
          qty: q,
        })),
      })
      setCreated(slip)
      onDone()
    } catch (e) {
      setErr(errMsg(e, 'Không lập được phiếu vật tư kèm'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div style={card}>
      <div style={head}>
        <div style={{ minWidth: 0, ...wrapText }}>
          <div style={{ fontSize: 14, fontWeight: 700 }}>{demand.warehouseName} → {demand.weavingPointName ?? '—'}</div>
          <div style={{ fontSize: 12, color: 'var(--text2)' }}>
            <b style={{ fontWeight: 600 }}>{demand.slipCode}</b> · lập {format(new Date(demand.createdAt), 'dd/MM HH:mm')} · {demand.slipStatus === 'ISSUED' ? 'mảnh đã xuất' : 'mảnh chờ ký'}
            {demand.pairedSlipCodes.length > 0 && ` · đã có phiếu vật tư ${demand.pairedSlipCodes.join(', ')}`}
          </div>
        </div>
      </div>
      {isMobile ? (
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          {/* Điện thoại: mỗi vật tư 1 khối ngăn bằng dòng kẻ (không lồng viền), ô "Cấp lần này" thấy ngay. */}
          {demand.lines.map(l => {
            const thieu = l.onHandQty < l.remainingQty
            return (
              <div key={keyOf(l)} style={{ borderBottom: '1px solid var(--border)', padding: 12 }}>
                <div style={{ fontSize: 13, fontWeight: 700, ...wrapText }}>
                  {l.materialCode} <span style={{ fontWeight: 400, color: 'var(--text2)' }}>{l.materialName}</span>
                </div>
                <div style={{ ...mutedText, marginTop: 2, ...wrapText }}>
                  {pieceText(l)} · <span style={{ fontWeight: 600 }}><LenhCode piCode={l.lenhCode} /></span>{l.sku ? ` · ${l.sku}` : ''}
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8, marginTop: 8 }}>
                  <div><div style={mutedText}>Cần</div><div style={{ fontSize: 14, fontWeight: 600, ...num }}>{fmtQty(l.demandQty)}</div></div>
                  <div><div style={mutedText}>Đã lập</div><div style={{ fontSize: 14, fontWeight: 600, color: 'var(--text2)', ...num }}>{fmtQty(l.coveredQty)}</div></div>
                  <div><div style={mutedText}>Tồn</div><div style={{ fontSize: 14, fontWeight: 600, color: thieu ? TONE.danger.fg : 'var(--text2)', ...num }}>{fmtQty(l.onHandQty)}</div></div>
                </div>
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 10, fontSize: 12, fontWeight: 600, color: 'var(--text2)' }}>
                  <span style={{ whiteSpace: 'nowrap' }}>Cấp lần này</span>
                  <input
                    type="number" min={0} step={l.countable && !l.issuePackQty ? 1 : 'any'} inputMode={l.countable && !l.issuePackQty ? 'numeric' : 'decimal'}
                    value={qty[keyOf(l)] ?? ''}
                    onChange={e => setQtyOf(l, e.target.value)}
                    aria-label={`Cấp ${l.materialCode} cho ${pieceText(l)}`}
                    style={{ width: 110, minWidth: 96, height: 44, boxSizing: 'border-box', padding: '4px 8px', border: '1px solid var(--border)', borderRadius: 6, fontSize: 14, textAlign: 'right', background: 'var(--surface)', color: 'var(--text)', ...num }}
                  />
                  <span style={{ color: 'var(--text2)', fontWeight: 400 }}>{l.issuePackQty ? `hộp = ${fmtQty(packsToQty(qty[keyOf(l)] ?? '', l.issuePackQty))} ${l.unit}` : l.unit}</span>
                </label>
                {l.issuePackQty ? <div style={{ ...mutedText, marginTop: 4 }}>1 hộp = {fmtQty(l.issuePackQty)} {l.unit} · tồn {packsText(l.onHandQty, l.issuePackQty)}</div> : null}
              </div>
            )
          })}
        </div>
      ) : (
      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr>
              <th style={th}>Lệnh · SKU</th><th style={th}>Mảnh</th><th style={th}>Vật tư</th>
              <th style={{ ...th, textAlign: 'right' }}>Cần</th><th style={{ ...th, textAlign: 'right' }}>Đã lập</th>
              <th style={{ ...th, textAlign: 'right' }}>Tồn</th><th style={{ ...th, textAlign: 'right' }}>Cấp lần này</th><th style={th}>ĐVT</th>
            </tr>
          </thead>
          <tbody>
            {demand.lines.map(l => (
              <tr key={keyOf(l)} style={{ borderTop: '1px solid var(--border)' }}>
                <td style={{ ...td, fontSize: 12 }}><span style={{ fontFamily: 'monospace' }}><LenhCode piCode={l.lenhCode} /></span>{l.sku ? ` · ${l.sku}` : ''}</td>
                <td style={td}>{pieceText(l)}</td>
                <td style={{ ...td, fontWeight: 600 }}>{l.materialCode} <span style={{ fontWeight: 400, color: 'var(--text2)' }}>{l.materialName}</span>{l.issuePackQty ? <div style={mutedText}>1 hộp = {fmtQty(l.issuePackQty)} {l.unit}</div> : null}</td>
                <td style={{ ...td, textAlign: 'right', ...num }}>{fmtQty(l.demandQty)}</td>
                <td style={{ ...td, textAlign: 'right', color: 'var(--text2)', ...num }}>{fmtQty(l.coveredQty)}</td>
                <td style={{ ...td, textAlign: 'right', color: l.onHandQty < l.remainingQty ? 'var(--fg-dc2626)' : 'var(--text2)', ...num }}>{fmtQty(l.onHandQty)}</td>
                <td style={{ ...td, textAlign: 'right' }}>
                  <input
                    type="number" min={0} step={l.countable && !l.issuePackQty ? 1 : 'any'}
                    value={qty[keyOf(l)] ?? ''}
                    onChange={e => setQtyOf(l, e.target.value)}
                    aria-label={`Cấp ${l.materialCode} cho ${pieceText(l)}`}
                    style={{ width: 90, padding: '6px 8px', border: '1px solid var(--border)', borderRadius: 6, fontSize: 13, textAlign: 'right', background: 'var(--surface)', color: 'var(--text)' }}
                  />
                </td>
                <td style={{ ...td, color: 'var(--text2)' }}>{l.issuePackQty ? <>hộp<div style={{ ...mutedText, whiteSpace: 'nowrap' }}>= {fmtQty(packsToQty(qty[keyOf(l)] ?? '', l.issuePackQty))} {l.unit}</div></> : l.unit}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      )}
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', padding: '10px 14px', borderTop: '1px solid var(--border)' }}>
        <div style={{ flex: 1 }} />
        {created && (
          <button onClick={() => printIssueSlip(created)} style={{ ...buttonStyle('secondary', isMobile ? 'lg' : 'md'), ...(isMobile ? { width: '100%' } : null) }}>
            <Printer size={13} /> In {created.code}
          </button>
        )}
        <button
          onClick={() => void create()}
          disabled={busy || lines.length === 0}
          style={{ ...buttonStyle('primary', isMobile ? 'lg' : 'md', busy || lines.length === 0), ...(isMobile ? { width: '100%' } : null) }}
        >
          {busy ? 'Đang lập…' : 'Lập phiếu vật tư kèm'}
        </button>
      </div>
      {err && <div style={{ padding: '0 14px 12px', fontSize: 12, color: 'var(--fg-dc2626, #dc2626)' }}>{err}</div>}
    </div>
  )
}
