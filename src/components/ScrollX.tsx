'use client'

import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'

/**
 * Khung cuộn ngang cho bảng BUỘC phải giữ dạng bảng trên màn hẹp (rà giao diện 11/12/2026, gói 2).
 * Khi còn cột khuất bên phải / trái: hiện bóng mờ ở mép đó + dòng "Vuốt ngang để xem thêm cột" (chỉ khi đang bị khuất),
 * để người dùng biết còn nội dung - trước đây cột số lượng / ô nhập nằm ngoài màn mà không có dấu hiệu gì.
 * Bảng nào chuyển được sang thẻ dòng trên điện thoại thì ưu tiên thẻ (MobileListCards / ListRow), không dùng khung này.
 */
export default function ScrollX({ children, hint = true, style, ariaLabel }: {
  children: ReactNode
  /** Hiện dòng chữ nhắc vuốt ngang khi có cột bị khuất (mặc định có). */
  hint?: boolean
  style?: CSSProperties
  ariaLabel?: string
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [edge, setEdge] = useState({ left: false, right: false })

  const measure = useCallback(() => {
    const el = ref.current
    if (!el) return
    const max = el.scrollWidth - el.clientWidth
    const left = el.scrollLeft > 2
    const right = max > 2 && el.scrollLeft < max - 2
    setEdge(prev => (prev.left === left && prev.right === right ? prev : { left, right }))
  }, [])

  useEffect(() => {
    const el = ref.current
    if (!el) return
    measure()
    el.addEventListener('scroll', measure, { passive: true })
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null
    ro?.observe(el)
    if (el.firstElementChild) ro?.observe(el.firstElementChild)
    return () => {
      el.removeEventListener('scroll', measure)
      ro?.disconnect()
    }
  }, [measure])

  const fade = (side: 'left' | 'right'): CSSProperties => ({
    position: 'absolute', top: 0, bottom: 0, [side]: 0, width: 28, pointerEvents: 'none', zIndex: 1,
    background: `linear-gradient(to ${side === 'right' ? 'left' : 'right'}, var(--surface), transparent)`,
  })

  return (
    <div>
      {hint && (edge.right || edge.left) && (
        <div style={{ fontSize: 12, color: 'var(--text3)', margin: '0 0 6px', display: 'flex', alignItems: 'center', gap: 4 }}>
          <span aria-hidden>↔</span> Vuốt ngang để xem thêm cột
        </div>
      )}
      <div style={{ position: 'relative' }}>
        {edge.left && <div aria-hidden style={fade('left')} />}
        {edge.right && <div aria-hidden style={fade('right')} />}
        <div
          ref={ref}
          role={ariaLabel ? 'region' : undefined}
          aria-label={ariaLabel}
          tabIndex={ariaLabel ? 0 : undefined}
          style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch', ...style }}
        >
          {children}
        </div>
      </div>
    </div>
  )
}
