'use client'

import { useCallback, useEffect, useState } from 'react'
import { PauseCircle } from 'lucide-react'
import { getAllPages } from '../services/core/getAllPages'
import { useRealtimeRefetch } from '../realtime/hooks'
import { STOPPED_EXPLAIN, stoppedSummary, stoppedViewLabel } from './floorStoppedSummary'

interface OrderRow {
  productionInvoiceId: string
  piCode: string
  /** 05/12 (V05): số LSX của dòng SKU - BE chưa trả trong /production-orders (chờ Lead quyết); có thì hiện LSX thay mã PI. */
  lsxCode?: string | null
  floorStage: 'PENDING' | 'ACTIVE' | 'PAUSED' | 'FINISHED'
  status: string
}

/**
 * Báo cho tổ xưởng/thủ kho biết PI nào đang bị QLSX TẠM DỪNG (P1 mục 31 changelog notification). Màn xưởng chỉ liệt kê PI
 * có ít nhất 1 SKU `floorStage = ACTIVE` nên PI bị tạm dừng chỉ BIẾN MẤT khỏi danh sách - người làm không biết vì sao.
 * "Tạm dừng" theo PI = có SKU PAUSED và KHÔNG còn SKU nào ACTIVE (cùng quy tắc gộp theo PI của listProductionOrdersForStage).
 * Tự làm mới theo realtime `production-orders` (không có ô nhập nào bị ảnh hưởng nên không cần banner "Tải lại").
 * PI đã KẾT THÚC không liệt kê (lịch sử dài, đã có thông báo riêng).
 */
export default function FloorStoppedBanner() {
  const [paused, setPaused] = useState<string[]>([])
  const [open, setOpen] = useState(false)

  const load = useCallback(async () => {
    try {
      // Đủ mọi trang - lệnh đang tạm dừng mà cũ hơn 100 lệnh mới nhất trước đây không hiện banner.
      const list = await getAllPages<OrderRow>('/production-orders')
      const live = list.filter((o) => o.status === 'RELEASED' || o.status === 'IN_PROGRESS')
      const activePi = new Set(live.filter((o) => o.floorStage === 'ACTIVE').map((o) => o.productionInvoiceId))
      // 05/12 (V05): hiện số LSX (các dòng khác nhau của lệnh nối " + "); dữ liệu chưa có LSX thì rơi về mã PI như cũ.
      const codes = new Map<string, { pi: string; lsx: string[] }>()
      for (const o of live) {
        if (o.floorStage !== 'PAUSED' || activePi.has(o.productionInvoiceId)) continue
        const cur = codes.get(o.productionInvoiceId) ?? { pi: o.piCode, lsx: [] }
        const l = o.lsxCode?.trim()
        if (l && !cur.lsx.includes(l)) cur.lsx.push(l)
        codes.set(o.productionInvoiceId, cur)
      }
      setPaused([...codes.values()].map((c) => (c.lsx.length > 0 ? c.lsx.join(' + ') : c.pi)).sort())
    } catch {
      // Best-effort: banner chỉ là gợi ý, lỗi mạng thì không hiện.
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])
  useRealtimeRefetch(['production-orders'], () => {
    void load()
  })

  if (paused.length === 0) return null
  // 10/12/2026: 1 dòng ngắn + nút "Xem" (trước đây cả câu dài + danh sách chiếm màn đầu ở 375 px).
  return (
    <div
      role="status"
      style={{
        padding: '8px 12px', marginBottom: 14, borderRadius: 8, border: '1px solid #f59e0b',
        background: 'rgba(245, 158, 11, 0.12)', fontSize: 13,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
        <PauseCircle size={16} color="#f59e0b" style={{ flexShrink: 0 }} />
        <b style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{stoppedSummary(paused.length)}</b>
        <button
          type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open}
          style={{ flexShrink: 0, padding: '2px 10px', fontSize: 12, fontWeight: 600, border: '1px solid #f59e0b', borderRadius: 6, background: 'transparent', color: 'inherit', cursor: 'pointer' }}
        >
          {stoppedViewLabel(open)}
        </button>
      </div>
      {open && (
        <div style={{ marginTop: 6, overflowWrap: 'anywhere' }}>
          <div>{paused.join(', ')}</div>
          <div style={{ marginTop: 2, fontSize: 12, color: 'var(--text2)' }}>{STOPPED_EXPLAIN}</div>
        </div>
      )}
    </div>
  )
}
