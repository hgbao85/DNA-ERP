'use client'
// Bộ khối giao diện dùng chung cho các màn RIÊNG của Giám đốc (làm lại giao diện 11/12/2026).
// Chỉ dùng biến màu có sẵn ở globals.css (--surface, --border, --red, --amber-bg...) nên giao diện tối tự đúng.
// Màn dùng chung với vai khác (Tổng hợp lệnh SX, Danh sách SKU, Tổng hợp kho...) KHÔNG dùng file này.
import type { CSSProperties, ReactNode } from 'react'
import { useHScrollActive } from '../../../hooks/useHScrollActive'
import { CheckCircle2, ChevronRight, Info } from 'lucide-react'

export type Tone = 'danger' | 'warn' | 'ok' | 'info' | 'neutral'

/** Màu chữ / nền / viền theo sắc thái - một chỗ duy nhất, đừng tự chọn màu trong từng màn. */
export const TONE: Record<Tone, { fg: string; bg: string; bar: string }> = {
  danger:  { fg: 'var(--red)',       bg: 'var(--red-bg)',   bar: 'var(--red)' },
  warn:    { fg: 'var(--amber)',     bg: 'var(--amber-bg)', bar: 'var(--amber)' },
  ok:      { fg: 'var(--green)',     bg: 'var(--green-bg)', bar: 'var(--green)' },
  info:    { fg: 'var(--blue-text)', bg: 'var(--blue-bg)',  bar: 'var(--blue)' },
  neutral: { fg: 'var(--text2)',     bg: 'var(--surface2)', bar: 'var(--border2)' },
}

// Gói 3 (11/12/2026): khung dùng chung (AppShell) đặt --module-accent theo phân hệ đang mở; màn Giám đốc không đặt -> xanh lá.
export const BOSS_ACCENT = 'var(--module-accent, var(--fg-2e7d32))'
export const BOSS_ACCENT_BG = 'var(--module-accent-bg, var(--bg-e8f5e9))'

/** Số luôn thẳng cột. */
export const num: CSSProperties = { fontVariantNumeric: 'tabular-nums' }
export const wrapText: CSSProperties = { overflowWrap: 'anywhere', minWidth: 0 }
export const mutedText: CSSProperties = { fontSize: 12, color: 'var(--text2)' }

// ── Đầu trang ────────────────────────────────────────────────────────────────

export function BossPageHeader({ title, subtitle, actions }: { title: string; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    // D-20 (14/12): điện thoại ẩn h1; đầu trang không có phụ đề / nút thì ẩn luôn cả khối (lớp boss-page-header--bare) để khỏi chừa khe 20 px.
    <header className={subtitle || actions ? 'boss-page-header' : 'boss-page-header boss-page-header--bare'} style={{ display: 'flex', alignItems: 'flex-end', gap: 12, flexWrap: 'wrap', marginBottom: 20 }}>
      <div className="boss-page-header-main" style={{ flex: '1 1 240px', minWidth: 0 }}>
        {/* Điện thoại: thanh trên đã ghi tên trang nên ẩn h1 (lớp boss-page-title, globals.css) để khỏi lặp. */}
        <h1 className="boss-page-title" style={{ margin: 0, fontSize: 22, fontWeight: 700, lineHeight: 1.25, color: 'var(--text)', letterSpacing: '-0.01em' }}>{title}</h1>
        {subtitle && <div className="boss-page-subtitle" style={{ fontSize: 13, color: 'var(--text2)', ...wrapText }}>{subtitle}</div>}
      </div>
      {actions && <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>{actions}</div>}
    </header>
  )
}

// ── Ô số lớn (dải chỉ số đầu trang) ──────────────────────────────────────────

export function KpiTile({ label, value, unit, tone = 'neutral', hint, onClick, selected }: {
  label: string
  /** Số chính; `null` = chưa lấy được (hiện "—"). */
  value: number | null
  unit?: string
  tone?: Tone
  hint?: ReactNode
  onClick?: () => void
  /** Ô đang được chọn làm bộ lọc: viền + nền màu phân hệ. */
  selected?: boolean
}) {
  const t = TONE[tone]
  const body = (
    <>
      <span style={{ position: 'absolute', left: 0, top: 12, bottom: 12, width: 3, borderRadius: 3, background: t.bar }} aria-hidden />
      <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text2)', ...wrapText, ...(onClick ? { paddingRight: 18 } : null) }}>{label}</span>
      <span style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
        <span style={{ fontSize: 30, fontWeight: 700, lineHeight: 1.1, color: value === null ? 'var(--text3)' : tone === 'neutral' || tone === 'ok' ? 'var(--text)' : t.fg, ...num }}>
          {value === null ? '—' : value.toLocaleString('vi-VN')}
        </span>
        {unit && value !== null && <span style={{ fontSize: 13, color: 'var(--text2)' }}>{unit}</span>}
      </span>
      {hint && <span style={{ fontSize: 12, color: 'var(--text2)', ...wrapText }}>{hint}</span>}
      {onClick && <ChevronRight size={14} color="var(--text2)" aria-hidden style={{ position: 'absolute', right: 12, top: 12 }} />}
    </>
  )
  const style: CSSProperties = {
    position: 'relative', display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0, minHeight: 96,
    padding: '14px 16px 14px 18px', textAlign: 'left', background: 'var(--surface)', color: 'var(--text)',
    border: '1px solid var(--border)', borderRadius: 12, boxShadow: 'var(--shadow-sm)',
    ...(selected ? { border: '1px solid var(--module-accent, var(--blue))', background: 'var(--module-accent-bg, var(--surface2))' } : null),
  }
  if (!onClick) return <div style={style}>{body}</div>
  return (
    <button type="button" onClick={onClick} aria-pressed={selected} className="boss-hoverable" style={{ ...style, cursor: 'pointer', font: 'inherit' }}>
      {body}
    </button>
  )
}

export function KpiGrid({ children }: { children: ReactNode }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 150px), 1fr))', gap: 12, marginBottom: 20 }}>
      {children}
    </div>
  )
}

// ── Khung khối nội dung ──────────────────────────────────────────────────────

export function Panel({ title, icon, count, countTone = 'neutral', action, footer, children, ariaLabel, bodyPadding = 0 }: {
  title: ReactNode
  icon?: ReactNode
  count?: number | string
  countTone?: Tone
  action?: ReactNode
  footer?: ReactNode
  children: ReactNode
  ariaLabel?: string
  /** Mặc định 0 để danh sách dòng chạm mép khung; nội dung tự do thì truyền 16. */
  bodyPadding?: number
}) {
  return (
    <section aria-label={ariaLabel} style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, boxShadow: 'var(--shadow-sm)', minWidth: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      {/* Màn hẹp: tiêu đề giữ 1 dòng đủ rộng, nhãn đếm + nút tự xuống dòng dưới (không bóp tiêu đề thành chữ dọc). */}
      <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', columnGap: 8, rowGap: 4, minHeight: 52, padding: '8px 12px 8px 16px', borderBottom: '1px solid var(--border)' }}>
        <span style={{ flex: '1 1 180px', display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
          {icon && <span style={{ display: 'flex', flexShrink: 0, color: 'var(--text2)' }}>{icon}</span>}
          <span style={{ fontSize: 14, fontWeight: 650, color: 'var(--text)', ...wrapText }}>{title}</span>
        </span>
        {(count !== undefined || action) && (
          <span style={{ display: 'flex', alignItems: 'center', gap: 8, marginLeft: 'auto', flexShrink: 0, whiteSpace: 'nowrap' }}>
            {count !== undefined && <Chip tone={countTone}>{count}</Chip>}
            {action}
          </span>
        )}
      </div>
      <div style={{ padding: bodyPadding, minWidth: 0 }}>{children}</div>
      {footer && <div style={{ borderTop: '1px solid var(--border)', padding: '4px 8px' }}>{footer}</div>}
    </section>
  )
}

/** Nút chữ nhẹ (vd "Xem tất cả"), cao 36 px để bấm được trên điện thoại. */
export function LinkButton({ children, onClick, ariaLabel }: { children: ReactNode; onClick: () => void; ariaLabel?: string }) {
  return (
    <button type="button" onClick={onClick} aria-label={ariaLabel} className="boss-link-btn"
      style={{ display: 'inline-flex', alignItems: 'center', gap: 4, minHeight: 36, padding: '0 10px', fontSize: 13, fontWeight: 600, background: 'transparent', border: 'none', borderRadius: 8, color: BOSS_ACCENT, cursor: 'pointer' }}>
      {children}
      <ChevronRight size={15} />
    </button>
  )
}

// ── Dòng danh sách (kẻ vạch, không hộp xám) ──────────────────────────────────

export function ListRow({ primary, secondary, tertiary, trailing, onClick, chevron = true }: {
  primary: ReactNode
  secondary?: ReactNode
  tertiary?: ReactNode
  trailing?: ReactNode
  onClick?: () => void
  chevron?: boolean
}) {
  const inner = (
    <>
      <span style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 2, ...wrapText }}>
        <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text)', ...wrapText }}>{primary}</span>
        {secondary && <span style={{ ...mutedText, color: 'var(--text2)', ...wrapText }}>{secondary}</span>}
        {tertiary && <span style={{ ...mutedText, color: 'var(--text2)', ...wrapText }}>{tertiary}</span>}
      </span>
      {trailing && <span style={{ flexShrink: 0, display: 'flex', alignItems: 'center' }}>{trailing}</span>}
      {onClick && chevron && <ChevronRight size={16} color="var(--text3)" style={{ flexShrink: 0 }} />}
    </>
  )
  const style: CSSProperties = {
    display: 'flex', alignItems: 'center', gap: 10, width: '100%', minHeight: 48, padding: '10px 16px',
    textAlign: 'left', background: 'transparent', border: 'none', borderBottom: '1px solid var(--border)', color: 'var(--text)',
  }
  if (!onClick) return <div className="boss-row" style={style}>{inner}</div>
  return <button type="button" onClick={onClick} className="boss-row boss-row-click" style={{ ...style, cursor: 'pointer', font: 'inherit' }}>{inner}</button>
}

/** Bọc các ListRow: bỏ vạch dưới của dòng cuối. */
export function RowList({ children }: { children: ReactNode }) {
  return <div className="boss-row-list">{children}</div>
}

// ── Nhãn trạng thái ──────────────────────────────────────────────────────────

export function Chip({ tone = 'neutral', children, title }: { tone?: Tone; children: ReactNode; title?: string }) {
  const t = TONE[tone]
  return (
    <span title={title} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, minHeight: 22, padding: '2px 8px', borderRadius: 999, fontSize: 12, fontWeight: 600, lineHeight: 1.3, whiteSpace: 'nowrap', color: t.fg, background: t.bg, ...num }}>
      {children}
    </span>
  )
}

/** Số đỏ trên nút / menu (việc chờ). */
export function CountBadge({ value }: { value: number }) {
  if (value <= 0) return null
  return (
    <span style={{ minWidth: 20, height: 20, padding: '0 6px', borderRadius: 999, background: 'var(--bg-c62828)', color: '#fff', fontSize: 11, fontWeight: 700, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', ...num }}>
      {value}
    </span>
  )
}

// ── Thanh tab cấp 1 (gạch chân) và nút chọn cấp 2 (khối liền) ────────────────
// Hai cấp nhìn KHÁC nhau để người xem biết đâu là mục lớn, đâu là lọc bên trong.

/** Điện thoại: chia đều bề ngang chỉ khi ≤ 4 tab và nhãn hiện ra (nhãn ngắn nếu có) ≤ 10 ký tự; còn lại cuộn ngang theo chữ. */
export function fillTabs(items: { label: string; shortLabel?: string }[]): boolean {
  return items.length <= 4 && items.every(it => (it.shortLabel ?? it.label).length <= 10)
}

export function UnderlineTabs<K extends string>({ items, value, onChange, ariaLabel }: {
  /** `shortLabel`: nhãn ngắn hiện ở điện thoại (< 600 px) để mọi tab nằm 1 hàng chia đều; tên đọc (aria-label) vẫn là `label`. */
  items: { key: K; label: string; shortLabel?: string; badge?: number }[]
  value: K
  onChange: (k: K) => void
  ariaLabel?: string
}) {
  // C-20 (14/12): thanh tab cuộn ngang thì tự cuộn tới tab đang chọn (mở thẳng từ thông báo) và mờ mép phải khi còn tab bị khuất.
  const { ref: listRef, fadeStyle } = useHScrollActive<HTMLDivElement>([value, items.length])
  return (
    // Luôn 1 hàng (xuống 2 hàng thì vạch tab đang chọn lơ lửng giữa 2 hàng - người dùng chê 11/12). Điện thoại: tab chia đều
    // bề ngang + nhãn ngắn (lớp boss-tabs / boss-tab ở globals.css); nhãn vẫn quá dài thì cuộn ngang được, không ẩn.
    // 17/12 (Q4 review QLSX): đường kẻ đáy vẽ bằng bóng inset, tab KHÔNG dùng marginBottom -1 nữa. Trước đây tab lấn 1 px xuống viền
    // khung cuộn → khung dư 1 px theo chiều dọc: Windows hiện thanh cuộn dọc thừa, điện thoại vuốt dọc thì thanh tab nhích 1 px.
    // Bóng inset nằm dưới nội dung nên vạch 2 px của tab đang chọn vẫn đè lên đường kẻ như cũ.
    <div ref={listRef} role="tablist" aria-label={ariaLabel} className={fillTabs(items) ? 'boss-tabs boss-tabs-fill' : 'boss-tabs'} style={{ display: 'flex', columnGap: 4, boxShadow: 'inset 0 -1px 0 var(--border)', marginBottom: 20, overflowX: 'auto', ...fadeStyle }}>
      {items.map(it => {
        const active = it.key === value
        return (
          <button key={it.key} type="button" role="tab" aria-selected={active} aria-label={it.label} onClick={() => onChange(it.key)} className="boss-tab"
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 8, minHeight: 44, padding: '0 14px', flexShrink: 0,
              fontSize: 14, fontWeight: active ? 650 : 500, color: active ? 'var(--text)' : 'var(--text2)',
              background: 'transparent', border: 'none', borderBottom: `2px solid ${active ? BOSS_ACCENT : 'transparent'}`,
              cursor: 'pointer', whiteSpace: 'nowrap',
            }}>
            <span className={it.shortLabel ? 'boss-tab-long has-short' : 'boss-tab-long'}>{it.label}</span>
            {it.shortLabel && <span className="boss-tab-short" aria-hidden>{it.shortLabel}</span>}
            {it.badge !== undefined && <CountBadge value={it.badge} />}
          </button>
        )
      })}
    </div>
  )
}

export function Segmented<K extends string>({ items, value, onChange, ariaLabel }: {
  items: { key: K; label: string; badge?: number }[]
  value: K
  onChange: (k: K) => void
  ariaLabel?: string
}) {
  const { ref, fadeStyle } = useHScrollActive<HTMLDivElement>([value, items.length])
  return (
    <div ref={ref} role="group" aria-label={ariaLabel} style={{ display: 'inline-flex', padding: 3, gap: 2, background: 'var(--surface2)', border: '1px solid var(--border)', borderRadius: 10, maxWidth: '100%', overflowX: 'auto', ...fadeStyle }}>
      {items.map(it => {
        const active = it.key === value
        return (
          <button key={it.key} type="button" aria-pressed={active} onClick={() => onChange(it.key)}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 36, padding: '0 14px', flexShrink: 0,
              fontSize: 13, fontWeight: active ? 650 : 500, borderRadius: 8, border: 'none', cursor: 'pointer', whiteSpace: 'nowrap',
              background: active ? 'var(--surface)' : 'transparent', color: active ? 'var(--text)' : 'var(--text2)',
              boxShadow: active ? 'var(--shadow-sm)' : 'none',
            }}>
            {it.label}
            {it.badge !== undefined && <CountBadge value={it.badge} />}
          </button>
        )
      })}
    </div>
  )
}

// ── Ghi chú / trạng thái rỗng ────────────────────────────────────────────────

/** Khung giải thích (nền xanh nhạt + biểu tượng i) thay cho đoạn chữ xám dài. */
export function InfoNote({ children, tone = 'info' }: { children: ReactNode; tone?: Tone }) {
  const t = TONE[tone]
  return (
    <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start', padding: '10px 14px', borderRadius: 10, background: t.bg, color: t.fg, fontSize: 13, lineHeight: 1.5, marginBottom: 16 }}>
      <Info size={16} style={{ flexShrink: 0, marginTop: 2 }} />
      <div style={{ minWidth: 0, ...wrapText }}>{children}</div>
    </div>
  )
}

/**
 * Danh sách ý chính cho khối hướng dẫn / cách đọc số (17/12, người dùng: "làm ra từng gạch đầu dòng những ý chính cho dễ đọc").
 * Mỗi phần tử 1 ý ngắn; từ khoá đầu ý nên in đậm (vd <b>Chưa có phôi</b>: …). Dùng trong InfoNote, khối "Cách làm" v.v.
 */
/**
 * Tách đoạn chữ thành từng câu cho NoteList: ngắt ở "." hoặc ";" + khoảng trắng (giữ dấu câu, ";" cuối câu đổi thành ".",
 * viết hoa chữ đầu). "6.000 mm" không bị ngắt (sau dấu chấm không có khoảng trắng). Dấu nằm TRONG ngoặc tròn không ngắt
 * (21/12: "(Admin không có nút này; tạm dừng …)" từng bị cắt đôi thành 2 ý hở ngoặc). KHÔNG dùng regex lookbehind `(?<=…)`:
 * Safari iOS < 16.4 không hiểu, lỗi cú pháp làm hỏng cả gói JS của trang.
 */
export function splitSentences(text: string): string[] {
  const out: string[] = []
  const isSpace = (ch: string | undefined) => ch !== undefined && /\s/.test(ch)
  let start = 0
  let depth = 0
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (ch === '(') depth++
    else if (ch === ')') depth = Math.max(0, depth - 1)
    else if ((ch === '.' || ch === ';') && depth === 0 && isSpace(text[i + 1])) {
      out.push(text.slice(start, i + 1))
      let j = i + 1
      while (isSpace(text[j])) j++
      start = j
      i = j - 1
    }
  }
  out.push(text.slice(start))
  return out
    .map((s) => s.trim().replace(/;$/, '.'))
    .filter(Boolean)
    .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
}

export function NoteList({ items }: { items: ReactNode[] }) {
  return (
    <ul style={{ margin: 0, paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 3 }}>
      {items.map((it, i) => <li key={i} style={wrapText}>{it}</li>)}
    </ul>
  )
}

/** Trạng thái "không có gì phải lo" - dấu tích xanh, không để ô trống trơn. */
export function AllClear({ children }: { children: ReactNode }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '18px 16px', color: 'var(--text2)', fontSize: 13 }}>
      <CheckCircle2 size={18} color="var(--green)" style={{ flexShrink: 0 }} />
      <span style={wrapText}>{children}</span>
    </div>
  )
}

/** Câu lỗi của một khối (chỉ khối đó hỏng). */
export function BlockError({ children }: { children: ReactNode }) {
  return <div role="alert" style={{ padding: '14px 16px', fontSize: 13, color: 'var(--red)' }}>{children}</div>
}
