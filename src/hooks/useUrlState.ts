'use client'

/**
 * Đồng bộ 1 giá trị với query string (?key=value) - để URL luôn phản ánh màn đang mở, cho
 * F5/nút Back/link từ thông báo mở đúng chỗ thay vì chỉ có trong state React (xem changelog
 * notification 2026-09-25, mục 6.2 "Điều hướng theo link"). `router.replace` (không phải push) khi
 * đổi giá trị trong lúc thao tác bình thường - đổi tab không nên đẻ thêm 1 bước Back cho mỗi lần
 * bấm; nơi cần push thật (mở hẳn 1 bản ghi từ thông báo, muốn Back quay lại được) tự gọi
 * `router.push` riêng, hook này chỉ lo phần đọc/ghi query string.
 *
 * Component gọi hook này phải nằm trong 1 <Suspense> boundary (useSearchParams đòi hỏi của
 * Next.js App Router) - xem app/page.tsx.
 */
import { useCallback, useEffect, useRef } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { queryWith, type DetailKey } from './urlStateModel'

export function useUrlState(
  key: string,
): [string | null, (value: string | null) => void] {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const value = searchParams.get(key)

  const setValue = useCallback(
    (next: string | null) => {
      const qs = queryWith(searchParams.toString(), key, next)
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false })
    },
    [key, pathname, router, searchParams],
  )

  return [value, setValue]
}

/** Đọc 1 param KHÔNG đồng bộ ngược - dùng cho "gợi ý mở gì lúc vào trang" (vd proposalId đi kèm
 *  `p` trong link thông báo) chứ không đại diện cho 1 state UI đổi qua lại. */
export function useUrlParamValue(key: string): string | null {
  const searchParams = useSearchParams()
  return searchParams.get(key)
}

const DOUBLE_CLICK_MS = 500

/**
 * Bản ghi đang mở chi tiết, giữ trên URL. Mở = `push` (thêm 1 nấc lịch sử) nên nút Back của trình duyệt/điện thoại
 * quay về danh sách; F5 và gửi link mở lại đúng chi tiết. Đóng = lùi đúng nấc vừa thêm; vào thẳng bằng link/F5
 * (không có nấc của mình để lùi) thì chỉ bỏ tham số.
 */
export function useUrlDetail(key: DetailKey): [string | null, (id: string) => void, () => void] {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const value = searchParams.get(key)
  const pushedRef = useRef(false)
  // Bấm đúp vào dòng / nút quay lại: lần bấm thứ hai tới trước khi URL kịp đổi - bỏ qua, không thì thừa một nấc Back.
  const lastNavRef = useRef(0)
  const isDoubleClick = () => {
    const now = Date.now()
    if (now - lastNavRef.current < DOUBLE_CLICK_MS) return true
    lastNavRef.current = now
    return false
  }
  useEffect(() => { if (value === null) pushedRef.current = false }, [value])

  const open = useCallback((id: string) => {
    if (isDoubleClick()) return
    pushedRef.current = true
    router.push(`${pathname}?${queryWith(searchParams.toString(), key, id)}`, { scroll: false })
  }, [key, pathname, router, searchParams])

  const close = useCallback(() => {
    if (isDoubleClick()) return
    if (pushedRef.current) { pushedRef.current = false; router.back(); return }
    const qs = queryWith(searchParams.toString(), key, null)
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false })
  }, [key, pathname, router, searchParams])

  return [value, open, close]
}
