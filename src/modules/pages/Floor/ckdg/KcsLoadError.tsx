'use client'

import { Banner } from '../scan/ScanParts'
import { btn } from '../scan/scanUi'

/** Rà soát 18/12/2026: tải lần đầu lỗi - báo lỗi + nút thử lại (trước chỉ có băng đỏ, phải tải lại cả trang). */
export function LoadError({ err, onRetry }: { err: string; onRetry: () => void }) {
  return (
    <div style={{ marginTop: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
      <Banner tone="err">{err}</Banner>
      <button type="button" style={{ ...btn(false), width: 'auto', alignSelf: 'flex-start' }} onClick={onRetry}>Thử lại</button>
    </div>
  )
}
