'use client'

/**
 * Chọn lệnh và sản phẩm của "Nhập theo máy". Khác bộ chọn của màn quét: lệnh / sản phẩm làm được xếp trước, cái tạm dừng hoặc
 * chưa cho làm xếp cuối, xám, ghi "Tạm dừng" / "Chưa cho làm".
 */

import type { ReactNode } from 'react'
import { useLenhCodeLookup } from '../../../components/LenhCode'
import type { BeScanContext, BeScanOrder } from '../../../services/floor-api'
import { deadlineInfo, DEADLINE_COLOR } from '../Floor/stageOutputModel'
import { missingPiecesText, pickablePis } from '../Floor/scan/scanModel'
import { chipRow, hint, label, pickChip } from '../Floor/scan/scanUi'
import { orderStateLabel, sortOrders, sortPis } from './entryFlowModel'

const strong: React.CSSProperties = { color: 'var(--text)' }

function PickChip({ on, dim, onClick, title, children }: {
  on: boolean; dim?: boolean; onClick: () => void; title?: string; children: ReactNode
}) {
  return (
    <button type="button" aria-pressed={on} style={{ ...pickChip(on), opacity: dim && !on ? 0.6 : 1 }} onClick={onClick} title={title}>
      {on && <span aria-hidden style={{ fontSize: 18, fontWeight: 800 }}>✓</span>}
      <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', minWidth: 0 }}>{children}</span>
    </button>
  )
}

function Tag({ text, on }: { text: string; on: boolean }) {
  return <span style={{ fontSize: 12, fontWeight: 700, color: on ? '#fff' : 'var(--amber)' }}>{text}</span>
}

function DeadlineLine({ deadline, on }: { deadline?: string | null; on: boolean }) {
  const dl = deadlineInfo(deadline)
  if (!dl) return null
  return (
    <span style={{ fontSize: 12, fontWeight: dl.tone === 'normal' ? 400 : 700, color: on ? '#fff' : DEADLINE_COLOR[dl.tone] }}>
      hạn {dl.date}{dl.tone === 'late' ? ' · quá hạn' : ''}
    </span>
  )
}

/** Ô chọn lệnh. `blocked` = lệnh đã biết chưa làm được (mã lệnh -> chữ "Tạm dừng" / "Chưa cho làm"). */
export function EntryPiPicker({ ctx, selectedPi, blocked, onSelect }: {
  ctx: BeScanContext; selectedPi: string | null; blocked: Readonly<Record<string, string>>; onSelect: (id: string) => void
}) {
  const list = sortPis(pickablePis(ctx), blocked)
  const lenhOf = useLenhCodeLookup(list.map((a) => a.code))
  if (list.length === 0) return null
  const byStage = (ctx.stagePis ?? []).length > 0
  return (
    <div>
      <div style={label}>{byStage ? 'Lệnh sản xuất' : 'Lệnh trong bảng chia'}</div>
      <div style={chipRow}>
        {list.map((a) => {
          const on = selectedPi === a.productionInvoiceId
          const state = blocked[a.productionInvoiceId]
          return (
            <PickChip key={a.productionInvoiceId} on={on} dim={!!state} onClick={() => onSelect(a.productionInvoiceId)}>
              <span>{lenhOf(a.code)}{a.missingPieces != null && <> · {missingPiecesText(a.missingPieces)}</>}</span>
              {state && <Tag text={state} on={on} />}
              <DeadlineLine deadline={a.deadline} on={on} />
            </PickChip>
          )
        })}
      </div>
    </div>
  )
}

/** Ô chọn sản phẩm (nhiều sản phẩm) hoặc 1 dòng chữ (1 sản phẩm). */
export function EntrySkuPicker({ orders, value, onChange }: {
  orders: BeScanOrder[]; value: string | null; onChange: (id: string) => void
}) {
  const sorted = sortOrders(orders)
  if (sorted.length <= 1) {
    const o = sorted[0]
    if (!o) return null
    const state = orderStateLabel(o)
    return (
      <div style={hint}>
        Sản phẩm <b style={strong}>{o.productName}</b> ({o.sku}) · {o.quantity} cái
        {state && <b style={{ color: 'var(--amber)' }}> · {state}</b>}
      </div>
    )
  }
  return (
    <div>
      <div style={label}>Sản phẩm</div>
      <div style={chipRow}>
        {sorted.map((o) => {
          const state = orderStateLabel(o)
          return (
            <PickChip key={o.productionOrderId} on={value === o.productionOrderId} dim={!!state} title={o.sku}
              onClick={() => onChange(o.productionOrderId)}>
              <span>{o.productName} · {o.quantity} cái</span>
              {state && <Tag text={state} on={value === o.productionOrderId} />}
            </PickChip>
          )
        })}
      </div>
    </div>
  )
}
