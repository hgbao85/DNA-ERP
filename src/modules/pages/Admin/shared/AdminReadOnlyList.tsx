'use client'
import { useMemo, useState, type ReactNode } from 'react'
import { AlertTriangle } from 'lucide-react'
import { useFetch } from '../../../../hooks/useFetch'
import { useRealtimeRefetch } from '../../../../realtime/hooks'
import SearchInput from '../../../../components/SearchInput'
import FilterPills from '../../../../components/FilterPills'
import EmptyState from '../../../../components/EmptyState'
import LoadingState from '../../../../components/LoadingState'
import Pagination from '../../../../components/Pagination'
import MobileListCards from '../../../../components/MobileListCards'
import { useIsCompact, useIsMobile } from '../../../../hooks/useMediaQuery'
import { tableWrap, tbl, th, td, row, tableScrollBox, stickyHeaderRow } from '../../../../styles/table'
import { cardTitle } from '../../../../styles/typography'
import { compactTableMinWidth } from './AdminEntityPage'
import { focusAttr } from '../../../../utils/notificationLink'
import { visibleFilters, type AdminReadOnlyFilterDef } from './adminListFilters'

export interface AdminReadOnlyColumn<T> {
  key: string
  label: string
  width?: number | string
  align?: 'left' | 'right' | 'center'
  render?: (row: T) => ReactNode
  /** Cột trạng thái: trên điện thoại đưa lên góc phải thẻ (badge) thay vì chìm trong lưới nhãn / giá trị (I-08). */
  isStatus?: boolean
}

// Namespaced để không bao giờ trùng với 1 filter key nghiệp vụ thật — key filter do config
// truyền vào chỉ cần khác đúng chuỗi này.
const ALL_FILTER_KEY = '__admin_all__'

export interface AdminReadOnlyListConfig<T extends { id: number | string }> {
  title: string
  icon: ReactNode
  columns: AdminReadOnlyColumn<T>[]
  searchFields: (keyof T & string)[]
  searchPlaceholder?: string
  filters?: AdminReadOnlyFilterDef<T>[]
  pageSize?: number
  emptyMessage?: string
  fetch: () => Promise<T[]>
  /** Đổi giá trị nào trong đây thì gọi lại `fetch` - cho màn lấy dữ liệu từ context đã tải ở nơi khác:
   *  không có thì bảng giữ đúng dữ liệu lúc mở, context tải xong sau cũng không cập nhật. */
  fetchDeps?: unknown[]
  /** Topic realtime làm mới danh sách này khi có thay đổi (xem realtime.contract.ts). */
  realtimeTopics?: readonly string[]
  /** entityType của thông báo trỏ tới dòng này (vd 'PRODUCTION_INVOICE') - gắn data-focus-id để bấm thông báo thì nháy
   *  sáng đúng dòng (chỉ khi dòng nằm ở trang đang xem). */
  focusEntityType?: string
}

/**
 * Bảng "tra cứu" chỉ đọc — dùng cho dữ liệu nghiệp vụ có state machine duyệt riêng
 * (Sales PO, đề xuất mua hàng, SKU, PI, chuyển kho...) mà Admin chỉ cần xem/lọc,
 * không thao tác duyệt/từ chối (việc đó thuộc đúng phân hệ nghiệp vụ). Không có nút thêm,
 * không có sửa/xóa — khác AdminEntityPage (engine CRUD).
 */
export default function AdminReadOnlyList<T extends { id: number | string }>({ config }: { config: AdminReadOnlyListConfig<T> }) {
  const { data, isLoading, error: loadError, refetch } = useFetch<T[]>(config.fetch, config.fetchDeps)
  useRealtimeRefetch(config.realtimeTopics ?? [], refetch)
  const items = useMemo(() => data ?? [], [data])

  const [search, setSearch] = useState('')
  const [activeFilter, setActiveFilter] = useState<string>(ALL_FILTER_KEY)
  const [page, setPage] = useState(1)
  const pageSize = config.pageSize ?? 10
  const isCompact = useIsCompact()
  const isMobile = useIsMobile()
  const renderCell = (item: T, col: AdminReadOnlyColumn<T>) =>
    col.render ? col.render(item) : String((item as Record<string, unknown>)[col.key] || '—')

  const filterOptions = useMemo(() => {
    if (!config.filters) return null
    const shown = visibleFilters(config.filters, items, activeFilter)
    return [{ key: ALL_FILTER_KEY, label: 'Tất cả' }, ...shown.map(f => ({ key: f.key, label: f.label, color: f.color, bg: f.bg }))]
  }, [config.filters, items, activeFilter])

  const countFor = (key: string) => {
    if (key === ALL_FILTER_KEY) return items.length
    const f = config.filters?.find(f => f.key === key)
    return f ? items.filter(f.predicate).length : 0
  }

  const filtered = useMemo(() => {
    let list = items
    if (activeFilter !== ALL_FILTER_KEY && config.filters) {
      const f = config.filters.find(f => f.key === activeFilter)
      if (f) list = list.filter(f.predicate)
    }
    if (search.trim()) {
      const q = search.trim().toLocaleLowerCase('vi')
      list = list.filter(row =>
        config.searchFields.some(field => String((row as Record<string, unknown>)[field] ?? '').toLocaleLowerCase('vi').includes(q))
      )
    }
    return list
  }, [items, activeFilter, search, config.filters, config.searchFields])

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize))
  const currentPage = Math.min(page, totalPages)
  const paged = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize)

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 'var(--space-4)', flexWrap: 'wrap' }}>
        {/* Điện thoại: tiêu đề + số đếm 1 hàng (không xuống dòng), ô tìm xuống hàng riêng. */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 1, minWidth: 0, flexWrap: 'nowrap' }}>
          {config.icon}
          <h3 style={{ ...cardTitle, margin: 0, whiteSpace: isMobile ? 'nowrap' : undefined }}>{config.title}</h3>
          <span style={{ fontSize: 12, color: 'var(--text2)', whiteSpace: 'nowrap' }}>({filtered.length})</span>
        </div>
        <div style={isMobile ? { flex: '1 1 100%', minWidth: '100%' } : { flex: '0 0 280px' }}>
          <SearchInput value={search} onChange={v => { setSearch(v); setPage(1) }} placeholder={config.searchPlaceholder ?? 'Tìm kiếm...'} />
        </div>
      </div>

      {filterOptions && (
        <div style={{ marginBottom: 'var(--space-4)' }}>
          <FilterPills options={filterOptions} active={activeFilter} onChange={k => { setActiveFilter(k); setPage(1) }} countFor={countFor} />
        </div>
      )}

      {loadError && (
        <div style={{
          display: 'flex', alignItems: 'center', gap: 8,
          background: 'rgba(198, 40, 40, 0.08)', border: '1px solid rgba(198, 40, 40, 0.3)',
          borderRadius: 8, padding: '10px 14px', marginBottom: 14,
          color: 'var(--fg-c62828)', fontSize: 13, fontWeight: 500,
        }}>
          <AlertTriangle size={16} style={{ flexShrink: 0 }} />
          <span style={{ flex: 1 }}>Không tải được dữ liệu: {loadError}</span>
          <button
            onClick={refetch}
            style={{ padding: '4px 12px', fontSize: 12, fontWeight: 600, color: 'var(--fg-c62828)', background: 'transparent', border: '1px solid rgba(198, 40, 40, 0.4)', borderRadius: 6, cursor: 'pointer', flexShrink: 0 }}
          >
            Thử lại
          </button>
        </div>
      )}

      {isLoading ? (
        <LoadingState />
      ) : filtered.length === 0 ? (
        loadError
          ? null // đã báo lỗi ở banner trên — tránh vừa hiện lỗi vừa hiện "chưa có dữ liệu" gây hiểu lầm
          : <EmptyState icon={config.icon} message={config.emptyMessage ?? 'Chưa có dữ liệu'} />
      ) : isMobile ? (
        // Điện thoại: thẻ thay bảng - cùng cách AdminEntityPage (cột đầu làm tiêu đề thẻ).
        <>
          <MobileListCards
            emptyText=""
            items={paged.map(item => {
              const [first, ...rest] = config.columns
              const statusCol = rest.find(c => c.isStatus)
              return {
                key: String(item.id),
                title: <span style={{ fontWeight: 600 }}>{first ? renderCell(item, first) : String(item.id)}</span>,
                badge: statusCol ? renderCell(item, statusCol) : undefined,
                meta: rest.filter(c => c !== statusCol).map(col => ({ label: col.label, value: renderCell(item, col) })),
              }
            })}
          />
          <div className="card" style={{ padding: 0, marginTop: 8 }}>
            <Pagination page={currentPage} pageSize={pageSize} total={filtered.length} onPageChange={setPage} />
          </div>
        </>
      ) : (
        <div style={tableWrap}>
          <div style={tableScrollBox}>
            <table style={isCompact ? { ...tbl, minWidth: compactTableMinWidth(config.columns) } : tbl}>
              <thead>
                <tr style={stickyHeaderRow}>
                  {config.columns.map(col => (
                    <th key={col.key} style={{ ...th, textAlign: col.align ?? 'left', width: col.width }}>{col.label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {paged.map(item => (
                  <tr key={item.id} style={{ ...row, cursor: 'default' }} {...(config.focusEntityType ? focusAttr(config.focusEntityType, item.id) : {})}>
                    {config.columns.map(col => (
                      <td key={col.key} style={{ ...td, textAlign: col.align ?? 'left', overflowWrap: 'anywhere' }}>
                        {renderCell(item, col)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div style={{ borderTop: '1px solid var(--border)' }}>
            <Pagination page={currentPage} pageSize={pageSize} total={filtered.length} onPageChange={setPage} />
          </div>
        </div>
      )}
    </div>
  )
}
