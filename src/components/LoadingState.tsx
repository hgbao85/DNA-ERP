import { Loader2 } from 'lucide-react'

interface LoadingStateProps {
  label?: string
  /** inline = icon + chữ (mặc định mọi trang danh sách); block = chỉ chữ, padding lớn hơn */
  variant?: 'inline' | 'block' | 'skeleton'
  /** Số thanh xám của variant 'skeleton' (mặc định 5). */
  rows?: number
}

export default function LoadingState({ label = 'Đang tải...', variant = 'inline', rows = 5 }: LoadingStateProps) {
  if (variant === 'skeleton') {
    return (
      <div role="status" aria-label={label} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className="dna-skeleton" style={{ height: 44, borderRadius: 8, background: 'var(--surface2)' }} />
        ))}
      </div>
    )
  }
  if (variant === 'block') {
    return <div style={{ padding: 32, color: 'var(--text3)' }}>{label}</div>
  }
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--text2)', padding: 24 }}>
      <Loader2 size={16} /> {label}
    </div>
  )
}
