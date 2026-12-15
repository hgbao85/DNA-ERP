import { Search } from 'lucide-react'

interface SearchInputProps {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  width?: number
  /** Tên đọc cho trình đọc màn hình; mặc định = placeholder. */
  ariaLabel?: string
}

/** Ô tìm kiếm có icon kính lúp, dùng chung cho thanh filter của các trang danh sách. */
export default function SearchInput({ value, onChange, placeholder = 'Tìm kiếm...', width = 280, ariaLabel }: SearchInputProps) {
  return (
    <div style={{ position: 'relative', width: '100%', maxWidth: width }}>
      <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text3)', pointerEvents: 'none' }} />
      <input
        type="text"
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel ?? placeholder}
        style={{ height: 36, boxSizing: 'border-box', paddingLeft: 32, paddingRight: 10, paddingTop: 0, paddingBottom: 0, fontSize: 13, border: '1px solid var(--border)', borderRadius: 8, background: 'var(--surface)', color: 'var(--text)', outline: 'none', width: '100%' }}

      />
    </div>
  )
}
