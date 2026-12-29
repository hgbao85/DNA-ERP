'use client'

/** Đọc nơi lấy bảng cắt của từng xưởng (mọi tài khoản đăng nhập đọc được) - dùng chung, không gọi lại ở từng khối. */
import { useEffect, useState } from 'react'
import { getCutImportStatus } from '../../../services/cut-import-api'
import { cutSourcesOf, type CutSources } from './cutSourceRules'

/** Người khác gạt công tắc thì sau chừng này màn mở lại sẽ đọc lại. */
const TTL_MS = 30_000

let cache: { at: number; value: Promise<CutSources> } | null = null

/** Admin vừa lưu cấu hình: lần đọc sau lấy số mới. */
export function invalidateCutSources() {
  cache = null
}

/** Lỗi mạng -> mọi xưởng ERP tự tính (giữ màn cũ) và không nhớ kết quả đó. */
export function loadCutSources(now = Date.now()): Promise<CutSources> {
  if (cache && now - cache.at < TTL_MS) return cache.value
  const value = getCutImportStatus().then(
    (s) => cutSourcesOf(s.workshops),
    () => {
      cache = null
      return cutSourcesOf([])
    },
  )
  cache = { at: now, value }
  return value
}

/** null = đang đọc. */
export function useCutSources(): CutSources | null {
  const [sources, setSources] = useState<CutSources | null>(null)
  useEffect(() => {
    let live = true
    loadCutSources().then((v) => { if (live) setSources(v) })
    return () => { live = false }
  }, [])
  return sources
}
