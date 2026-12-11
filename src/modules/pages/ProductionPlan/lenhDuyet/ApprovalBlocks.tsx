'use client'

/**
 * 2 khối của Giám đốc trong chi tiết lệnh chờ duyệt (gói màn Sếp, việc 1), đặt ngay sau phương án cắt:
 *  1. Vật tư ngoài sắt phải mua thêm nếu duyệt (GET /production-invoices/:id/approval-preview);
 *  2. Ngày Cắt / Đóng gói vượt 1,3 cont (POST /production-capacity/check, chia lô ≤ 50).
 * Lỗi khối nào chỉ hỏng khối đó; không khoá nút Duyệt. Chỉ render cho Giám đốc (nơi gọi quyết định).
 */

import { useEffect, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { getApprovalPreview, type ApprovalPreview } from '../../../../services/production-invoices-api'
import { checkCapacity, type CapacityCheckResult, type CapacityWarning } from '../../../../services/production-capacity-api'
import { errMsg } from '../../../../utils/errors'
import { fmtNum } from '../../../../utils/numberFormat'
import { useIsMobile } from '../../../../hooks/useMediaQuery'
import { AllClear, BlockError, Chip, InfoNote, Panel, TONE, mutedText, num, wrapText } from '../../Boss/bossUi'
import {
  TEXT, capacityErrorText, chunk, createTtlCache, estimateNote, mergeCapacityResults, missingLoadText,
  otherPendingText, previewState, rowKey, rowTitle, canCollapse, rowsSummaryText, toggleRowsText, visibleRows,
} from './approvalBlocksModel'

interface CapacityOutcome { warnings: CapacityWarning[]; missingSkuCodes: string[] }

const previewCache = createTtlCache<ApprovalPreview>()
const capacityCache = createTtlCache<CapacityOutcome>()

const muted = mutedText

type Load<T> = { loading: boolean; error: string | null; data: T | null }

function useCached<T>(key: string, enabled: boolean, cache: ReturnType<typeof createTtlCache<T>>, load: () => Promise<T>): Load<T> {
  // Kết quả gắn với khoá của lần gọi; khác khoá hiện tại thì coi là đang tải (không setState đồng bộ trong effect).
  const [res, setRes] = useState<{ key: string; error: string | null; data: T | null } | null>(null)
  useEffect(() => {
    if (!enabled) return
    let alive = true
    cache.get(key, load).then(
      (data) => { if (alive) setRes({ key, error: null, data }) },
      (e) => { if (alive) setRes({ key, error: errMsg(e, 'Lỗi không rõ'), data: null }) },
    )
    return () => { alive = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, enabled])
  if (!enabled) return { loading: false, error: null, data: null }
  if (!res || res.key !== key) return { loading: true, error: null, data: null }
  return { loading: false, error: res.error, data: res.data }
}

const Spinner = () => (
  <div style={{ ...muted, display: 'flex', alignItems: 'center', gap: 6, padding: '14px 16px' }}><Loader2 size={13} className="spin" /> Đang tải…</div>
)

const th = { padding: '9px 16px', fontSize: 12, fontWeight: 600, color: 'var(--text2)', background: 'var(--surface2)' } as const
const td = { padding: '10px 16px', fontSize: 13, verticalAlign: 'top' } as const

export default function ApprovalBlocks({ piId, itemIds }: { piId: string | number; itemIds: Array<string | number> }) {
  const idKey = String(piId)
  const itemsKey = itemIds.map(String).join(',')
  const isMobile = useIsMobile()

  const preview = useCached<ApprovalPreview>(idKey, true, previewCache, () => getApprovalPreview(idKey))
  const capacity = useCached<CapacityOutcome>(`${idKey}|${itemsKey}`, itemIds.length > 0, capacityCache, async () => {
    const results: CapacityCheckResult[] = []
    for (const lot of chunk(itemIds.map(String))) results.push(await checkCapacity(lot.map((itemId) => ({ itemId }))))
    return mergeCapacityResults(results)
  })

  const [expanded, setExpanded] = useState(false)
  const p = preview.data
  const st = p ? previewState(p) : null

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14, marginBottom: 14 }}>
      <Panel
        title={TEXT.nonSteelTitle}
        action={st?.hasRows && p ? <Chip tone="warn">{rowsSummaryText(p.nonSteel.rows.length)}</Chip> : undefined}
        footer={p ? <div style={{ ...muted, padding: '6px 8px' }}>{estimateNote(p.computedAt)}</div> : undefined}
      >
        {preview.loading && <Spinner />}
        {preview.error && <BlockError>{preview.error}</BlockError>}
        {p && (
          <>
            {p.recheckWorkshopNote && <div style={{ padding: '12px 16px 0' }}><InfoNote tone="neutral">{p.recheckWorkshopNote}</InfoNote></div>}
            {st?.showEnough && <AllClear>{TEXT.nonSteelEnough}</AllClear>}
            {st?.hasRows && (
              <div>
                {isMobile ? (
                  <div className="boss-row-list">
                    {visibleRows(p.nonSteel.rows, expanded).map((r, i) => {
                      const pending = otherPendingText(r)
                      return (
                        <div key={rowKey(r, i)} className="boss-row" style={{ padding: '12px 16px', borderBottom: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: 3, minWidth: 0 }}>
                          <div style={{ fontSize: 13, fontWeight: 600, ...wrapText }}>{rowTitle(r)}</div>
                          <div style={{ ...muted, ...wrapText }}>{r.materialCode} · {r.warehouseName} · đơn vị {r.unit}</div>
                          <div style={{ fontSize: 13, color: 'var(--text2)', ...num }}>
                            Cần {fmtNum(r.needQty)} · Có thể dùng {fmtNum(r.availableQty)} · <b style={{ color: TONE.warn.fg }}>Mua thêm {fmtNum(r.buyQty)}</b>
                          </div>
                          {r.note && <div style={{ ...muted, ...wrapText }}>{r.note}</div>}
                          {pending && <div style={{ fontSize: 12, color: TONE.warn.fg, ...wrapText }}>{pending}</div>}
                        </div>
                      )
                    })}
                  </div>
                ) : (
                  <div style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                      <thead>
                        <tr style={{ textAlign: 'left' }}>
                          <th style={th}>Vật tư</th>
                          <th style={{ ...th, textAlign: 'right' }}>Cần</th>
                          <th style={{ ...th, textAlign: 'right' }}>Có thể dùng</th>
                          <th style={{ ...th, textAlign: 'right' }}>Mua thêm</th>
                        </tr>
                      </thead>
                      <tbody>
                        {visibleRows(p.nonSteel.rows, expanded).map((r, i) => {
                          const pending = otherPendingText(r)
                          return (
                            <tr key={rowKey(r, i)} style={{ borderTop: '1px solid var(--border)' }}>
                              <td style={{ ...td, ...wrapText }}>
                                <div style={{ fontWeight: 600 }}>{rowTitle(r)}</div>
                                <div style={muted}>{r.materialCode} · {r.warehouseName} · {r.unit}</div>
                                {r.note && <div style={{ ...muted, marginTop: 4 }}>{r.note}</div>}
                                {pending && <div style={{ fontSize: 12, color: TONE.warn.fg, marginTop: 4 }}>{pending}</div>}
                              </td>
                              <td style={{ ...td, textAlign: 'right', ...num }}>{fmtNum(r.needQty)}</td>
                              <td style={{ ...td, textAlign: 'right', ...num }}>{fmtNum(r.availableQty)}</td>
                              <td style={{ ...td, textAlign: 'right', fontWeight: 700, color: TONE.warn.fg, ...num }}>{fmtNum(r.buyQty)}</td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
                {canCollapse(p.nonSteel.rows.length) && (
                  <div style={{ padding: '10px 16px', borderTop: '1px solid var(--border)' }}>
                    <button type="button" onClick={() => setExpanded((v) => !v)}
                      style={{ minHeight: 36, padding: '0 14px', background: 'transparent', border: '1px solid var(--border)', borderRadius: 8, fontSize: 13, fontWeight: 600, cursor: 'pointer', color: 'var(--text2)' }}>
                      {toggleRowsText(p.nonSteel.rows.length, expanded)}
                    </button>
                  </div>
                )}
              </div>
            )}
            {p.nonSteel.errors.length > 0 && (
              <div style={{ padding: '12px 16px 0' }}>{p.nonSteel.errors.map((e, i) => <InfoNote key={i} tone="warn">{e.message}</InfoNote>)}</div>
            )}
          </>
        )}
      </Panel>

      <Panel title={TEXT.capacityTitle}>
        {capacity.loading && <Spinner />}
        {capacity.error && <BlockError>{capacityErrorText(capacity.error)}</BlockError>}
        {capacity.data && (
          <>
            {capacity.data.warnings.length === 0 && capacity.data.missingSkuCodes.length === 0 && <AllClear>{TEXT.capacityNone}</AllClear>}
            {(capacity.data.warnings.length > 0 || capacity.data.missingSkuCodes.length > 0) && (
              <div className="boss-row-list">
                {capacity.data.warnings.map((w, i) => (
                  <div key={`${w.groupCode}|${w.stage}|${w.day}|${i}`} className="boss-row" style={{ display: 'flex', alignItems: 'flex-start', gap: 10, padding: '12px 16px', borderBottom: '1px solid var(--border)', fontSize: 13 }}>
                    <Chip tone="danger">Vượt</Chip>
                    <span style={{ ...wrapText, ...num }}>{w.message}</span>
                  </div>
                ))}
                {capacity.data.missingSkuCodes.map((c) => (
                  <div key={`m-${c}`} className="boss-row" style={{ display: 'flex', alignItems: 'flex-start', gap: 10, padding: '12px 16px', borderBottom: '1px solid var(--border)', fontSize: 13 }}>
                    <Chip tone="warn">Chưa tính</Chip>
                    <span style={wrapText}>{missingLoadText(c)}</span>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </Panel>
    </div>
  )
}
