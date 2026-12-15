'use client'

/**
 * KHUNG BẢNG dùng chung (presentational, generic) — KHÔNG chứa nghiệp vụ/data.
 * Màn nào cần (Lệnh sản xuất Phôi/Hàn/Sơn, Xuất dán…) thì truyền `columns` + `rows` vào (map field).
 *
 *   <LenhSanXuatBoard
 *     title="…" columns={cols} rows={data} rowKey={r => r.id}
 *     rowTone={r => r.lech ? 'alert' : 'default'}
 *     clickable={r => r.canEnter} onRowClick={r => …}
 *   />
 */

import { Fragment, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useIsMobile } from '../../hooks/useMediaQuery'
import { tableScrollBox, stickyHeaderRow } from '../../styles/table'
import EmptyState from '../EmptyState'

export interface BoardColumn<T> {
  key: string
  header: ReactNode
  align?: 'left' | 'right'
  width?: number
  cell: (row: T) => ReactNode
  /** Thẻ điện thoại gọn: 'badge' = góc phải dòng đầu; 'secondary' = ghép vào 1 dòng phụ 'nhãn giá trị · …'; 'hide' = bỏ.
   *  Cột không khai giữ cách hiển thị cũ (cặp nhãn / giá trị trong lưới). */
  mobile?: 'badge' | 'secondary' | 'hide'
}

// default = thường · alert = nền đỏ (cảnh báo) · muted = mờ + khoá (không bấm được)
export type RowTone = 'default' | 'alert' | 'muted'

export interface LenhSanXuatBoardProps<T> {
  title: ReactNode
  subtitle?: ReactNode
  /** Ẩn biểu tượng + tiêu đề (chỉ còn câu phụ) khi trang cha đã có tiêu đề chung (vd KCS Phôi, 11/12/2026). Mặc định hiện. */
  hideTitle?: boolean
  /** Không còn hiển thị (đầu trang gọn, rà giao diện 14/12/2026) - giữ để các nơi gọi không phải sửa. */
  icon?: ReactNode
  onBack?: () => void
  backLabel?: string
  headerRight?: ReactNode          // slot góc trên phải (vd nút Lịch sử)
  beforeTable?: ReactNode          // slot phía trên bảng (vd banner đồng bộ)
  columns: BoardColumn<T>[]
  rows: T[]
  rowKey: (row: T) => string | number
  /** Bảng có độ rộng cột cố định (cột có `width`) để các bảng xếp chồng thẳng hàng nhau. */
  fixedLayout?: boolean
  rowTone?: (row: T) => RowTone
  clickable?: (row: T) => boolean
  onRowClick?: (row: T) => void
  rowTitle?: (row: T) => string
  /** Khoá mở-thẳng-đúng-mục từ thông báo (`data-focus-id`, xem components/NotificationFocus.tsx): nhiều khoá cách nhau bằng khoảng trắng. */
  rowFocus?: (row: T) => string | undefined
  expandedRow?: (row: T) => ReactNode | null   // trả nội dung để bung dòng chi tiết dưới mỗi dòng
  emptyText?: string
  footer?: ReactNode
  /** Bảng cao theo nội dung, không tự cuộn trong khung 70vh - dùng khi nhúng vào trang đã cuộn (chi tiết SKU ở
   *  "Tổng hợp lệnh SX", ngăn chi tiết PI) để khỏi "cuộn lồng cuộn" (2026-10-20, changelog BE 10-08 mục 53). */
  fullHeight?: boolean
}

const toneBg: Record<RowTone, string> = { default: 'transparent', alert: 'var(--red-bg)', muted: 'transparent' }

// Thẻ (điện thoại): cột rộng (thanh tiến độ, ô nhập, nút thao tác) hoặc không có tiêu đề -> chiếm trọn 1 hàng
// của lưới thay vì bị ép vào nửa thẻ.
const isWideCol = <T,>(c: BoardColumn<T>) => (c.width ?? 0) >= 150 || c.header === '' || c.header == null

export default function LenhSanXuatBoard<T>(p: LenhSanXuatBoardProps<T>) {
  // Điện thoại: mỗi dòng thành 1 thẻ (cột đầu = tiêu đề, các cột còn lại = cặp nhãn/giá trị) - cùng 1
  // `columns` nên mọi màn dùng board (Lệnh SX Phôi/Hàn/Sơn, KCS, chi tiết vật tư...) tự có bản điện thoại.
  const isMobile = useIsMobile()
  const [firstCol, ...restCols] = p.columns
  const badgeCols = restCols.filter(c => c.mobile === 'badge')
  const secondaryCols = restCols.filter(c => c.mobile === 'secondary')
  const gridCols = restCols.filter(c => !c.mobile)
  return (
    <div>
      {p.onBack && (
        <button onClick={p.onBack} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, marginBottom: 'var(--space-4)', fontSize: 13 }}>
          <ChevronLeft size={15} /> {p.backLabel ?? 'Quay lại'}
        </button>
      )}

      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 'var(--space-4)', flexWrap: 'wrap' }}>
        {/* Chuẩn C1: tiêu đề 22 / 700, câu phụ 13 px --text2, bỏ ô biểu tượng cam (menu đã có biểu tượng). */}
        <div style={{ flex: '1 1 220px', minWidth: 0 }}>
          {!p.hideTitle && <h2 style={{ fontSize: 'clamp(17px, 5vw, 22px)', fontWeight: 700, lineHeight: 1.25, letterSpacing: '-0.01em' }}>{p.title}</h2>}
          {p.subtitle && <div style={{ fontSize: 13, color: 'var(--text2)', marginTop: p.hideTitle ? 0 : 2 }}>{p.subtitle}</div>}
        </div>
        {p.headerRight && <div style={{ marginLeft: 'auto' }}>{p.headerRight}</div>}
      </div>

      {p.beforeTable}

      {isMobile ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 'var(--space-5)' }}>
          {p.rows.map(row => {
            const tone = p.rowTone?.(row) ?? 'default'
            const canClick = p.clickable?.(row) ?? !!p.onRowClick
            const expanded = p.expandedRow?.(row)
            return (
              <div
                key={p.rowKey(row)}
                data-focus-id={p.rowFocus?.(row)}
                className="card"
                role={canClick ? 'button' : undefined}
                tabIndex={canClick ? 0 : undefined}
                title={p.rowTitle?.(row)}
                onClick={() => canClick && p.onRowClick?.(row)}
                onKeyDown={e => { if (canClick && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); p.onRowClick?.(row) } }}
                style={{
                  padding: '11px 13px', overflow: 'hidden',
                  cursor: canClick ? 'pointer' : tone === 'muted' ? 'not-allowed' : 'default',
                  opacity: tone === 'muted' ? 0.55 : 1,
                  background: tone === 'alert' ? toneBg.alert : undefined,
                  borderColor: tone === 'alert' ? 'var(--fg-f0c1c1)' : undefined,
                }}
              >
                {(badgeCols.length > 0 || secondaryCols.length > 0) ? (
                  <>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      {firstCol && <div style={{ flex: 1, minWidth: 0, fontSize: 13, fontWeight: 600, wordBreak: 'break-word' }}>{firstCol.cell(row)}</div>}
                      {badgeCols.map(c => <div key={c.key} style={{ flexShrink: 0 }}>{c.cell(row)}</div>)}
                      {canClick && <ChevronRight size={16} color="var(--text3)" aria-hidden style={{ flexShrink: 0 }} />}
                    </div>
                    {secondaryCols.length > 0 && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 6, rowGap: 2, marginTop: 4, fontSize: 13, color: 'var(--text2)' }}>
                        {secondaryCols.map((c, i) => (
                          <Fragment key={c.key}>
                            {i > 0 && <span aria-hidden>·</span>}
                            <span style={{ minWidth: 0, wordBreak: 'break-word' }}>{c.header !== '' && c.header != null && <>{c.header} </>}{c.cell(row)}</span>
                          </Fragment>
                        ))}
                      </div>
                    )}
                  </>
                ) : (
                  firstCol && <div style={{ fontSize: 13, fontWeight: 600, wordBreak: 'break-word' }}>{firstCol.cell(row)}</div>
                )}
                {gridCols.length > 0 && (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '8px 12px', marginTop: 8, fontSize: 13 }}>
                    {gridCols.map(c => (
                      <div key={c.key} style={{ minWidth: 0, gridColumn: isWideCol(c) ? '1 / -1' : undefined }}>
                        {c.header !== '' && c.header != null && <div style={{ fontSize: 12, color: 'var(--text2)', marginBottom: 1 }}>{c.header}</div>}
                        <div style={{ wordBreak: 'break-word' }}>{c.cell(row)}</div>
                      </div>
                    ))}
                  </div>
                )}
                {expanded && (
                  <div style={{ margin: '10px -13px -11px', borderTop: '1px solid var(--border)', overflowX: 'auto' }}>{expanded}</div>
                )}
              </div>
            )
          })}
          {p.rows.length === 0 && (
            <EmptyState message={p.emptyText ?? 'Không có dữ liệu.'} />
          )}
        </div>
      ) : p.rows.length === 0 ? (
        // Không có dòng nào thì ẩn đầu bảng, chỉ còn câu rỗng (chuẩn C7).
        <div style={{ marginTop: 'var(--space-5)' }}><EmptyState message={p.emptyText ?? 'Không có dữ liệu.'} /></div>
      ) : (
      <div style={{ ...tableScrollBox, ...(p.fullHeight ? { maxHeight: 'none', overflowY: 'visible' } : {}), border: '1px solid var(--border)', borderRadius: 'var(--radius)', marginTop: 'var(--space-5)' }}>
        <table style={{ ...tbl, ...(p.fixedLayout ? { tableLayout: 'fixed' as const, minWidth: 0 } : {}) }}>
          <thead><tr style={{ ...trh, ...stickyHeaderRow }}>
            {p.columns.map(c => (
              <th key={c.key} style={{ ...(c.align === 'right' ? thR : th), ...(c.width ? { width: c.width } : {}) }}>{c.header}</th>
            ))}
          </tr></thead>
          <tbody>
            {p.rows.map(row => {
              const tone = p.rowTone?.(row) ?? 'default'
              const bg = toneBg[tone]
              const canClick = p.clickable?.(row) ?? !!p.onRowClick
              const expanded = p.expandedRow?.(row)
              return (
                <Fragment key={p.rowKey(row)}>
                  <tr
                    data-focus-id={p.rowFocus?.(row)}
                    onClick={() => canClick && p.onRowClick?.(row)}
                    title={p.rowTitle?.(row)}
                    style={{ ...trb, cursor: canClick ? 'pointer' : tone === 'muted' ? 'not-allowed' : 'default', opacity: tone === 'muted' ? 0.55 : 1, background: bg }}
                    onMouseEnter={e => { if (canClick) e.currentTarget.style.background = 'var(--surface2)' }}
                    onMouseLeave={e => { e.currentTarget.style.background = bg }}
                  >
                    {p.columns.map(c => <td key={c.key} style={c.align === 'right' ? tdR : td}>{c.cell(row)}</td>)}
                  </tr>
                  {expanded && (
                    <tr><td colSpan={p.columns.length} style={{ padding: 0 }}>{expanded}</td></tr>
                  )}
                </Fragment>
              )
            })}
          </tbody>
        </table>
      </div>
      )}


      {p.footer && <div style={{ marginTop: 12, fontSize: 12, color: 'var(--text3)' }}>{p.footer}</div>}
    </div>
  )
}

// minWidth: dưới khổ này khung overflowX cuộn ngang thay vì bóp cột tới mức chữ vỡ từng từ (điện thoại).
const tbl: React.CSSProperties = { width: '100%', minWidth: 640, borderCollapse: 'collapse', fontSize: 13 }
const trh: React.CSSProperties = { background: 'var(--surface2)', textAlign: 'left' }
const trb: React.CSSProperties = { borderTop: '1px solid var(--border)', transition: 'background .1s' }
const th: React.CSSProperties = { padding: '10px 12px', fontWeight: 600, fontSize: 12, color: 'var(--text2)', whiteSpace: 'nowrap' }
const thR: React.CSSProperties = { ...th, textAlign: 'right' }
const td: React.CSSProperties = { padding: '10px 12px', color: 'var(--text)' }
const tdR: React.CSSProperties = { ...td, textAlign: 'right' }
