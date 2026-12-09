'use client'

/**
 * Tải dữ liệu theo khoá: đổi khoá thì bỏ dữ liệu cũ ngay (không hiện nhầm danh sách của xưởng / máy trước); gọi `reload` thì giữ
 * dữ liệu cũ tới khi bản mới về (form đang mở không bị tháo). `reload(true)` báo cho hàm tải biết đây là lần tải ngay sau khi lưu.
 * `key = null` = chưa đủ điều kiện, không tải.
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import { describeError } from '../Floor/floorUi'

interface Slot<T> { key: string | null; data: T | null; error: string | null }

export function useEntryLoad<T>(key: string | null, load: (afterSave: boolean) => Promise<T>) {
  const [slot, setSlot] = useState<Slot<T>>({ key: null, data: null, error: null })
  const [tick, setTick] = useState(0)
  const loadRef = useRef(load)
  const afterRef = useRef(false)
  const waiters = useRef<(() => void)[]>([])
  useEffect(() => { loadRef.current = load })

  useEffect(() => {
    const done = () => { const w = waiters.current; waiters.current = []; w.forEach((f) => f()) }
    if (key === null) { done(); return }
    let live = true
    const after = afterRef.current
    afterRef.current = false
    loadRef.current(after)
      .then((data) => { if (live) setSlot({ key, data, error: null }) })
      .catch((e) => { if (live) setSlot({ key, data: null, error: describeError(e).text }) })
      .finally(done)
    return () => { live = false }
  }, [key, tick])

  /** Tải lại; Promise xong khi bản mới đã về (hoặc lỗi). */
  const reload = useCallback((afterSave = false) => new Promise<void>((resolve) => {
    afterRef.current = afterSave
    waiters.current.push(resolve)
    setTick((t) => t + 1)
  }), [])

  const cur = slot.key === key ? slot : null
  return { data: cur?.data ?? null, error: cur?.error ?? null, loading: key !== null && !cur, reload }
}
