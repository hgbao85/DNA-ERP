import { useHScrollActive } from '../hooks/useHScrollActive'

interface FilterPillOption<K extends string> {
  key: K
  label: string
  /** Màu chữ khi đang active — mặc định trắng (#fff) như pill "Tất cả" */
  color?: string
  /** Màu nền khi đang active — mặc định xám đậm (#1f2937) như pill "Tất cả" */
  bg?: string
}

interface FilterPillsProps<K extends string> {
  options: FilterPillOption<K>[]
  active: K
  onChange: (key: K) => void
  /** Trả về số lượng hiển thị bên cạnh nhãn; bỏ qua nếu không cần đếm */
  countFor?: (key: K) => number
}

/**
 * Thanh lọc theo trạng thái (kèm số đếm), dùng chung cho các trang danh sách có status filter.
 * Gói 4 rà giao diện 11/12/2026: cùng dáng "khối liền" với Segmented của màn Giám đốc (lọc cấp 2), không còn viên đen đặc;
 * nhiều lựa chọn thì vuốt ngang (không xuống 2-3 hàng trên điện thoại). `color` / `bg` của lựa chọn giờ chỉ tô số đếm khi đang chọn.
 */
export default function FilterPills<K extends string,>({ options, active, onChange, countFor }: FilterPillsProps<K>) {
  const { ref, fadeStyle } = useHScrollActive<HTMLDivElement>([active, options.length])
  return (
    <div ref={ref} role="group" style={{ display: 'inline-flex', padding: 3, gap: 2, background: 'var(--surface2)', border: '1px solid var(--border)', borderRadius: 10, maxWidth: '100%', overflowX: 'auto', verticalAlign: 'middle', ...fadeStyle }}>
      {options.map(opt => {
        const isActive = active === opt.key
        const count = countFor?.(opt.key)
        return (
          <button
            key={opt.key}
            type="button"
            aria-pressed={isActive}
            onClick={() => onChange(opt.key)}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 6, flexShrink: 0, whiteSpace: 'nowrap',
              minHeight: 34, padding: '0 12px', fontSize: 13, fontWeight: isActive ? 650 : 500, borderRadius: 8,
              border: 'none', cursor: 'pointer',
              background: isActive ? 'var(--surface)' : 'transparent',
              color: isActive ? 'var(--text)' : 'var(--text2)',
              boxShadow: isActive ? 'var(--shadow-sm)' : 'none',
              transition: 'background .15s, color .15s',
            }}
          >
            {opt.label}
            {count !== undefined && (
              <span style={{
                fontSize: 11, fontWeight: 700, minWidth: 18, textAlign: 'center', fontVariantNumeric: 'tabular-nums',
                padding: '1px 6px', borderRadius: 10,
                // Lựa chọn có màu ý nghĩa (vd "Chờ kết thúc") và số > 0: số vẫn tô màu khi chưa chọn, để việc cần làm nổi lên.
                background: (isActive || (opt.bg && (count ?? 0) > 0)) ? (opt.bg ?? 'var(--surface2)') : 'var(--surface)',
                color: (isActive || (count ?? 0) > 0) && opt.bg ? (opt.color ?? '#fff') : 'var(--text2)',
              }}>{count}</span>
            )}
          </button>
        )
      })}
    </div>
  )
}
