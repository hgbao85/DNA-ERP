'use client'

import { ArrowLeft } from 'lucide-react'
import { useIsCompact } from '../../hooks/useMediaQuery'

interface Props {
  /** Bấm "Về Quản trị". */
  onBack: () => void
}

/**
 * Khối nhỏ ở thanh trên (topSlot của AppShell) khi Admin đang làm thay Kinh doanh / Kế hoạch SX (22/12/2026):
 * báo rõ đang dùng tài khoản Quản trị + nút về Quản trị. Trên điện thoại nút quay lại ở đầu menu nằm trong ngăn kéo
 * nên khó thấy - nút này luôn hiện ở đầu nội dung.
 */
export default function AdminActingChip({ onBack }: Props) {
  const isCompact = useIsCompact()
  return (
    <div
      role="status"
      style={{
        display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, maxWidth: '100%',
        padding: isCompact ? '4px 4px 4px 12px' : '2px 4px 2px 12px',
        background: 'var(--module-accent-bg, var(--surface2))', border: '1px solid var(--border)', borderRadius: 999,
        fontSize: 12, color: 'var(--text)',
      }}
    >
      <span style={{ flex: 1, minWidth: 0, lineHeight: 1.3, fontWeight: 600 }}>
        {isCompact ? 'Làm thay bằng tài khoản Quản trị' : 'Đang làm thay bằng tài khoản Quản trị'}
      </span>
      <button
        type="button"
        onClick={onBack}
        style={{
          display: 'inline-flex', alignItems: 'center', gap: 6, flexShrink: 0, whiteSpace: 'nowrap',
          minHeight: isCompact ? 44 : 30, padding: '0 12px', border: '1px solid var(--border)', borderRadius: 999,
          background: 'var(--surface)', color: 'var(--text)', fontSize: 12, fontWeight: 600, cursor: 'pointer',
        }}
      >
        <ArrowLeft size={14} aria-hidden />
        Về Quản trị
      </button>
    </div>
  )
}
