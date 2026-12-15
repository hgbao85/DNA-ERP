'use client'
import { useEffect, useRef, useState, type CSSProperties, type RefObject } from 'react'

const FADE = 'linear-gradient(to right, #000 calc(100% - 28px), transparent)'

/**
 * Hàng nút / tab cuộn ngang: khi deps đổi thì cuộn để phần tử đang chọn nằm giữa khung (không dùng scrollIntoView để trang không nhảy dọc);
 * còn nội dung khuất bên phải thì trả fadeStyle (mờ mép phải 28 px).
 */
export function useHScrollActive<T extends HTMLElement>(deps: unknown[]): { ref: RefObject<T>; fadeStyle: CSSProperties } {
  const ref = useRef<T>(null)
  const [moreRight, setMoreRight] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const update = () => setMoreRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4)
    const center = () => {
      const active = el.querySelector<HTMLElement>('[aria-selected="true"], [aria-pressed="true"]')
      if (active && el.scrollWidth > el.clientWidth) {
        const left = active.getBoundingClientRect().left - el.getBoundingClientRect().left + el.scrollLeft
        if (left < el.scrollLeft || left + active.offsetWidth > el.scrollLeft + el.clientWidth) {
          el.scrollLeft = Math.max(0, left - (el.clientWidth - active.offsetWidth) / 2)
        }
      }
      update()
    }
    center()
    const raf = requestAnimationFrame(center)
    el.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', update)
    return () => { cancelAnimationFrame(raf); el.removeEventListener('scroll', update); window.removeEventListener('resize', update) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
  const fadeStyle: CSSProperties = moreRight ? { maskImage: FADE, WebkitMaskImage: FADE } : {}
  return { ref, fadeStyle }
}
