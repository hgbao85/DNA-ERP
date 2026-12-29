'use client'

/** Mảnh giao diện nhỏ dùng chung trong màn "Nhập bảng cắt". */
import { useState } from 'react'
import { parseWhole } from './cutImportModel'

export const panel: React.CSSProperties = { background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12 }
export const num: React.CSSProperties = { fontVariantNumeric: 'tabular-nums' }
/** Lề âm bù phần đệm: vùng bấm rộng thêm mà chữ vẫn đứng đúng chỗ. */
export const linkBtn: React.CSSProperties = {
  background: 'none', border: 'none', padding: '10px 8px', margin: '-10px -8px', color: 'var(--blue)', fontSize: 13, cursor: 'pointer',
  textDecoration: 'underline', textUnderlineOffset: 3,
}

/** Nút chính lúc mở khoá: ghi rõ màu viền, vì lúc khoá Button có ghi, gỡ đi thì React báo lỗi và viền lấy màu chữ. */
export const openBorder: React.CSSProperties = { borderColor: 'transparent' }

/** Chừa chỗ cho thanh Lưu dính đáy: trình duyệt tự cuộn tới ô nhập thì ô không nằm khuất sau thanh. */
export const FOOTER_ROOM = 120

export const TONE_COLOR = { ok: 'var(--green)', bad: 'var(--red)', warn: 'var(--amber)', gray: 'var(--text2)' } as const

/** 1 ý để nguyên dòng, từ 2 ý thì gạch đầu dòng. Quá `max` ý thì hiện `max` ý đầu và `moreText`. */
export function Messages({ items, max, moreText }: { items: string[]; max?: number; moreText?: (hidden: number) => string }) {
  if (items.length === 1) return <div style={{ overflowWrap: 'anywhere' }}>{items[0]}</div>
  const shown = max !== undefined && items.length > max ? items.slice(0, max) : items
  return (
    <ul style={{ margin: 0, paddingLeft: 18, overflowWrap: 'anywhere' }}>
      {shown.map((m, i) => <li key={i}>{m}</li>)}
      {shown.length < items.length && <li>{moreText?.(items.length - shown.length) ?? `Còn ${items.length - shown.length} chỗ nữa`}</li>}
    </ul>
  )
}

/**
 * Ô nhập số nguyên: gõ xong (rời ô hoặc Enter) mới ghi. Để trống thì trả về số đang có. `tone` tô viền: sửa khác file (vàng), sai (đỏ).
 */
export function NumberInput({ value, onCommit, label, width = 76, height = 36, tone }: {
  value: number; onCommit: (n: number) => void; label: string; width?: number; height?: number; tone?: 'edited' | 'bad'
}) {
  const [text, setText] = useState<string | null>(null)
  const commit = () => {
    if (text === null) return
    const n = parseWhole(text)
    setText(null)
    if (n !== null && n !== value) onCommit(n)
  }
  return (
    <input
      type="text" inputMode="numeric" aria-label={label} value={text ?? String(value)}
      onChange={(e) => setText(e.target.value)} onBlur={commit}
      onFocus={(e) => e.target.select()}
      onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }}
      style={{
        ...num, scrollMarginBottom: FOOTER_ROOM, width, height, boxSizing: 'border-box', textAlign: 'right', padding: '0 8px', fontSize: height >= 44 ? 16 : 14,
        color: 'var(--text)', borderRadius: 8,
        border: `1px solid ${tone === 'bad' ? 'var(--red)' : tone === 'edited' ? 'var(--amber)' : 'var(--border)'}`,
        background: tone === 'bad' ? 'var(--red-bg)' : tone === 'edited' ? 'var(--amber-bg)' : 'var(--surface)',
      }}
    />
  )
}
