import type { ReactNode } from 'react'

interface EmptyStateProps {
  /** Biểu tượng (lucide). Tuỳ chọn - rà giao diện 14/12/2026: không bắt buộc. */
  icon?: ReactNode
  message: string
  /** Dòng phụ: bước tiếp theo người dùng nên làm. */
  hint?: ReactNode
  /** Nút hành động (vd "Xem tất cả"). */
  action?: ReactNode
  /** Bỏ khung thẻ khi đã nằm trong một Panel / thẻ khác (tránh 2 lớp viền). */
  bare?: boolean
}

/**
 * Trạng thái "chưa có dữ liệu" dùng chung (chuẩn C7, rà giao diện 14/12/2026): biểu tượng xám 24 px, câu chính 13 px màu chữ phụ,
 * dòng gợi ý bước tiếp, nút tuỳ chọn. "Hết việc phải làm" thì dùng AllClear (dấu tích xanh) ở bossUi.
 */
export default function EmptyState({ icon, message, hint, action, bare }: EmptyStateProps) {
  return (
    <div style={{ padding: '36px 24px', textAlign: 'center', color: 'var(--text2)', ...(bare ? null : { background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12 }) }}>
      {icon && <div style={{ display: 'flex', justifyContent: 'center', color: 'var(--text3)', marginBottom: 10 }}>{icon}</div>}
      <div style={{ fontSize: 13, fontWeight: 500 }}>{message}</div>
      {hint && <div style={{ fontSize: 12, color: 'var(--text2)', marginTop: 4 }}>{hint}</div>}
      {action && <div style={{ marginTop: 12, display: 'flex', justifyContent: 'center' }}>{action}</div>}
    </div>
  )
}
