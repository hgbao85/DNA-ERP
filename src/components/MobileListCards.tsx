import { isValidElement, type ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import EmptyState from './EmptyState'

/** Ô meta rỗng (null / chuỗi trống / "—") thì không vẽ - thẻ gọn hơn (rà giao diện 14/12/2026, chuẩn C5). */
const isBlankText = (v: unknown) => typeof v === 'string' && (v.trim() === '' || v.trim() === '—')
const isBlank = (v: ReactNode): boolean => v == null || v === false || isBlankText(v)
  || (isValidElement(v) && isBlankText((v.props as { children?: unknown }).children))

export interface MobileListItem {
  key: string
  /** Bỏ trống = thẻ chỉ để xem (không bấm được). */
  onClick?: () => void
  title: ReactNode
  /** Nhãn trạng thái góc phải (tuỳ chọn). */
  badge?: ReactNode
  /** Số / giá trị chính đặt bên phải, dưới nhãn trạng thái (vd số lượng). Rà giao diện 11/12/2026. */
  aside?: ReactNode
  /** Nhãn nhỏ phía trên số chính (vd "Đã nhận", "SL") - thay cho việc tự chèn chữ vào `aside` (G-11, 14/12/2026). */
  asideLabel?: ReactNode
  /** Dòng phụ ngay dưới tiêu đề (chữ 12 px xám), vd "Lệnh · SKU · giờ". */
  subtitle?: ReactNode
  /** Các trường phụ (PO / PI / Hạn giao...) - hiện dạng lưới 2 cột dưới tiêu đề. */
  meta?: { label: string; value: ReactNode }[]
  /** Vùng dưới cùng thẻ (vd nút thao tác) - bấm trong đây KHÔNG kích hoạt onClick của thẻ. */
  footer?: ReactNode
  /** Thuộc tính gắn lên thẻ (vd `focusAttrAny(...)` cho liên kết thông báo cuộn tới đúng dòng). */
  attrs?: Record<string, string | undefined>
}

/**
 * Danh sách dạng THẺ cho điện thoại (< BREAKPOINT_MOBILE), thay cho các bảng danh sách PI/PO 4-5 cột
 * có cột chiều rộng cố định + chữ không xuống dòng - trên màn hẹp các cột đó đã chiếm hết chỗ, cột
 * SKU co về 0. Chạm thẻ = bấm dòng bảng. Bảng vẫn giữ nguyên trên màn rộng.
 */
export default function MobileListCards({ items, emptyText, metaInline = false }: {
  items: MobileListItem[]
  emptyText: string
  /** Gộp các trường phụ ngắn thành 1 dòng "Nhãn giá trị · Nhãn giá trị" thay cho lưới 2 cột (G-11, 14/12/2026). */
  metaInline?: boolean
}) {
  if (items.length === 0) {
    return <EmptyState message={emptyText} />
  }
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {items.map(it => {
        const meta = (it.meta ?? []).filter(m => !isBlank(m.value))
        return (
        <div
          key={it.key}
          {...it.attrs}
          className="card"
          role={it.onClick ? 'button' : undefined}
          tabIndex={it.onClick ? 0 : undefined}
          onClick={it.onClick}
          onKeyDown={e => { if (it.onClick && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); it.onClick() } }}
          style={{ padding: '12px 14px', cursor: it.onClick ? 'pointer' : undefined, minHeight: it.onClick ? 48 : undefined }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ fontSize: 14, fontWeight: 600, wordBreak: 'break-word' }}>{it.title}</div>
              {it.subtitle && <div style={{ fontSize: 12, color: 'var(--text2)', marginTop: 2, wordBreak: 'break-word' }}>{it.subtitle}</div>}
            </div>
            {(it.badge || it.aside != null) && (
              <div style={{ flexShrink: 0, display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4 }}>
                {it.badge}
                {it.asideLabel != null && it.aside != null && <div style={{ fontSize: 11, color: 'var(--text2)', lineHeight: 1.2 }}>{it.asideLabel}</div>}
                {it.aside != null && <div style={{ fontSize: 16, fontWeight: 700, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap', lineHeight: 1.25 }}>{it.aside}</div>}
              </div>
            )}
            {it.onClick && !(isValidElement(it.aside) && it.aside.type === ChevronRight) && <ChevronRight size={16} color="var(--text3)" aria-hidden style={{ flexShrink: 0, alignSelf: 'center' }} />}
          </div>
          {meta.length > 0 && metaInline && (
            <div style={{ marginTop: 6, display: 'flex', flexWrap: 'wrap', columnGap: 14, rowGap: 2, fontSize: 12, color: 'var(--text2)', wordBreak: 'break-word', fontVariantNumeric: 'tabular-nums' }}>
              {meta.map((m, i) => (
                <span key={`${m.label}-${i}`} style={{ minWidth: 0 }}>{m.label} <span style={{ color: 'var(--text)', fontWeight: m.label === 'PO' || m.label === 'PI' ? 600 : 500 }}>{m.value}</span></span>
              ))}
            </div>
          )}
          {meta.length > 0 && !metaInline && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '6px 10px', marginTop: 8, fontSize: 12.5 }}>
              {meta.map(m => (
                <div key={m.label} style={{ minWidth: 0 }}>
                  <div style={{ color: 'var(--text2)', fontSize: 12 }}>{m.label}</div>
                  <div style={{ wordBreak: 'break-word', fontVariantNumeric: 'tabular-nums', fontWeight: m.label === 'PO' || m.label === 'PI' ? 600 : undefined }}>{m.value}</div>
                </div>
              ))}
            </div>
          )}
          {it.footer && (
            <div onClick={e => e.stopPropagation()} style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid var(--border)' }}>{it.footer}</div>
          )}
        </div>
        )
      })}
    </div>
  )
}
