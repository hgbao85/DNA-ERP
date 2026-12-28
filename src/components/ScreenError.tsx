'use client'

import { AlertTriangle } from 'lucide-react'
import { buttonStyle } from './ui/Button'
import { isStaleBuildError } from './screenErrorModel'

/** Màn báo lỗi hiển thị - dùng ở ErrorBoundary (trong khung phân hệ) và app/error.tsx (cả trang). */
export default function ScreenError({ error, onRetry }: { error: Error; onRetry: () => void }) {
  const stale = isStaleBuildError(error)
  return (
    <div role="alert" style={{ maxWidth: 520, margin: '48px auto', padding: 24, textAlign: 'center', background: 'var(--surface)', color: 'var(--text)', border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)' }}>
      <AlertTriangle size={28} color="var(--fg-c62828)" aria-hidden />
      <h2 style={{ fontSize: 17, fontWeight: 700, margin: '10px 0 6px' }}>
        {stale ? 'Phần mềm vừa có bản mới' : 'Màn hình này bị lỗi'}
      </h2>
      <p style={{ fontSize: 13, lineHeight: 1.6, color: 'var(--text2)', margin: '0 0 16px' }}>
        {stale
          ? 'Tải lại trang để dùng bản mới.'
          : 'Thử lại hoặc tải lại trang. Nếu vẫn lỗi, chụp màn hình này gửi bộ phận IT. Thao tác vừa bấm có thể đã được lưu: kiểm tra lại trước khi làm lần nữa.'}
      </p>
      <div style={{ display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
        {!stale && <button type="button" onClick={onRetry} style={buttonStyle('secondary')}>Thử lại</button>}
        <button type="button" onClick={() => window.location.reload()} style={buttonStyle('primary')}>Tải lại trang</button>
      </div>
      {!stale && error.message && (
        <div style={{ marginTop: 16, fontSize: 12, color: 'var(--text3)', overflowWrap: 'anywhere' }}>Chi tiết lỗi: {error.message.slice(0, 300)}</div>
      )}
    </div>
  )
}
