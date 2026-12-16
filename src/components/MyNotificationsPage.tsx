'use client'

/**
 * Trang "Thông báo của tôi" — việc còn treo cuối cùng của Phase 2 (xem changelog notification
 * 2026-09-25 mục 6.1 "Chân panel: Xem tất cả → trang Thông báo của tôi", mục 12.4/20.5). Panel
 * chuông (`NotificationCenter`) giới hạn 50 dòng, không lọc/tìm kiếm/phân trang thật - trang này
 * dùng ĐÚNG endpoint `GET /notifications` nhưng với phân trang + lọc THẬT từ BE (không tải hết rồi
 * cắt ở FE như `Admin/NotificationsPage` làm cho danh sách "Thông báo chung").
 *
 * Không phải 1 "trang" trong `*App.tsx` nào (không thuộc riêng module nào) - render dạng overlay
 * toàn màn hình từ `app/page.tsx`, mở qua query `?notif=all` (giữ nguyên `m`/`p` bên dưới để đóng
 * lại đúng chỗ đang xem, xem `MainERP`).
 */
import { emitNotificationNavigate } from '../hooks/useCloseNavOnNotification'
import { useCallback, useEffect, useState } from 'react'
import { useIsMobile } from '../hooks/useMediaQuery'
import { useRouter } from 'next/navigation'
import { ArrowLeft, Bell, CheckCheck, Info, CheckCircle2, AlertTriangle, AlertCircle } from 'lucide-react'
import { getNotifications } from '../services/api'
import { useFetch } from '../hooks/useFetch'
import { useNotifications } from '../context/NotificationsContext'
import type { Notification, NotificationCategory } from '../types/admin'
import { isLinkUnreachable, resolveNotificationUrl } from '../utils/notificationLink'
import { useAuth } from '../context/AuthContext'
import { errMsg } from '../utils/errors'
import SearchInput from './SearchInput'
import EmptyState from './EmptyState'
import LoadingState from './LoadingState'
import Pagination from './Pagination'
import NotificationDetailDialog from './NotificationDetailDialog'

const SEVERITY_STYLE: Record<string, { color: string; Icon: typeof Info }> = {
  INFO: { color: 'var(--text2)', Icon: Info },
  SUCCESS: { color: 'var(--fg-2e7d32)', Icon: CheckCircle2 },
  WARNING: { color: 'var(--fg-e65100)', Icon: AlertTriangle },
  CRITICAL: { color: 'var(--fg-c62828)', Icon: AlertCircle },
}

const CATEGORY_LABEL: Record<string, string> = {
  ANNOUNCEMENT: 'Thông báo chung',
  ACTION_REQUIRED: 'Cần xử lý',
  RESULT: 'Kết quả',
  ALERT: 'Cảnh báo',
  INFO: 'Thông tin',
}

const CATEGORY_OPTIONS: { value: NotificationCategory | 'all'; label: string }[] = [
  { value: 'all', label: 'Mọi loại' },
  { value: 'ACTION_REQUIRED', label: 'Cần xử lý' },
  { value: 'RESULT', label: 'Kết quả' },
  { value: 'ALERT', label: 'Cảnh báo' },
  { value: 'INFO', label: 'Thông tin' },
  { value: 'ANNOUNCEMENT', label: 'Thông báo chung' },
]

// A-09 (11/12/2026): CSS chung đặt select rộng 100% -> ép width auto để 3 ô lọc xếp cùng một hàng.
const selectStyle: React.CSSProperties = {
  width: 'auto', flex: '0 0 auto', maxWidth: '100%', minHeight: 36,
  padding: '7px 10px', fontSize: 13, border: '1px solid var(--border)', borderRadius: 8,
  background: 'var(--surface)', color: 'var(--text)', outline: 'none',
}

// Rà giao diện 14/12/2026 (A-20): ngày có số 0 đứng trước, bỏ giây - "09/12/2026 07:00".
const p2 = (n: number) => String(n).padStart(2, '0')
function fmtDateTime(iso: string): string {
  const d = new Date(iso)
  return `${p2(d.getDate())}/${p2(d.getMonth() + 1)}/${d.getFullYear()} ${p2(d.getHours())}:${p2(d.getMinutes())}`
}


function Row({ n, onOpen, onResolve }: {
  n: Notification
  onOpen: (n: Notification) => void
  onResolve: (n: Notification) => Promise<void>
}) {
  const { color, Icon } = SEVERITY_STYLE[n.severity] ?? SEVERITY_STYLE.INFO
  const { user } = useAuth()
  const unreachable = isLinkUnreachable(n, user)
  const isMobile = useIsMobile()
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const canResolve = n.manualResolvable === true && !n.isResolved
  const resolve = async () => {
    setBusy(true); setErr(null)
    try { await onResolve(n) } catch (e) { setErr(errMsg(e, 'Không đóng được thông báo')); setBusy(false) }
  }
  return (
    <div style={{ borderBottom: '1px solid var(--border)', background: 'var(--surface)' }}>
      <button
        onClick={() => onOpen(n)}
        style={{
          display: 'flex', gap: 12, width: '100%', textAlign: 'left', padding: canResolve ? '14px 16px 8px' : '14px 16px',
          border: 'none', background: 'transparent', cursor: 'pointer',
        }}
      >
        <Icon size={18} color={color} style={{ flexShrink: 0, marginTop: 2 }} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
            <div style={{ fontSize: 14, fontWeight: n.isRead ? 500 : 700, flex: 1, minWidth: 0, color: n.isResolved ? 'var(--text2)' : 'var(--text)' }}>{n.title}</div>
            {!n.isRead && <span style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--fg-1976d2)', flexShrink: 0 }} />}
          </div>
          <div style={{ fontSize: 13, color: 'var(--text2)', marginTop: 3, overflowWrap: 'anywhere', display: '-webkit-box', WebkitBoxOrient: 'vertical', WebkitLineClamp: isMobile ? 3 : 2, overflow: 'hidden' }} title={n.message}>{n.message}</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 6, fontSize: 12, color: 'var(--text2)', flexWrap: 'wrap' }}>
            <span style={{ padding: '1px 8px', borderRadius: 20, fontWeight: 600, background: 'var(--surface2)', color: 'var(--text2)' }}>
              {CATEGORY_LABEL[n.category] ?? n.category}
            </span>
            <span>{fmtDateTime(n.createdAt)}</span>
            {n.isResolved && <span style={{ color: 'var(--fg-2e7d32)', fontWeight: 600 }}>· Đã xử lý</span>}
            {unreachable && <span title="Thông báo này trỏ tới màn của phân hệ khác, vai trò của bạn không mở được">· Chỉ để xem</span>}
          </div>
        </div>
      </button>
      {canResolve && (
        <div style={{ padding: '0 16px 12px 46px' }}>
          <button
            type="button"
            disabled={busy}
            onClick={resolve}
            title="Đánh dấu đã xử lý xong việc này (việc làm ngoài phần mềm)"
            style={{ padding: '5px 12px', fontSize: 12.5, fontWeight: 600, color: 'var(--fg-2e7d32)', background: 'none', border: '1px solid var(--border)', borderRadius: 8, cursor: busy ? 'default' : 'pointer', opacity: busy ? 0.6 : 1 }}
          >
            {busy ? 'Đang lưu...' : 'Đã xử lý'}
          </button>
          {err && <div style={{ marginTop: 4, fontSize: 12, color: 'var(--fg-c62828)' }}>{err}</div>}
        </div>
      )}
    </div>
  )
}

interface MyNotificationsPageProps {
  onClose: () => void
}

export default function MyNotificationsPage({ onClose }: MyNotificationsPageProps) {
  const router = useRouter()
  const isMobile = useIsMobile()
  // Điện thoại: ô tìm 1 hàng riêng 100%, 3 ô chọn chia đều bề ngang (không đổi giá trị / lựa chọn).
  const sel: React.CSSProperties = isMobile ? { ...selectStyle, flex: '1 1 calc(50% - 5px)', minWidth: 0 } : selectStyle
  const { user } = useAuth()
  // Dùng chung context với NotificationCenter (không gọi thẳng service) - để badge/unread-count ở
  // chuông cập nhật NGAY khi đọc/đọc-tất-cả từ trang này, không phải chờ tới lần poll 30s kế tiếp.
  const { markRead: markReadInContext, markAllRead: markAllReadInContext, resolve: resolveInContext } = useNotifications()
  const [status, setStatus] = useState<'all' | 'unread'>('all')
  const [resolved, setResolved] = useState<'all' | 'true' | 'false'>('all')
  const [category, setCategory] = useState<NotificationCategory | 'all'>('all')
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const limit = 20

  // Gõ tới đâu tải lại tới đó, chờ 400ms - cùng idiom debounce đã dùng ở GomDotCatPage (không debounce
  // thì mỗi phím gõ bắn 1 request, kết quả về không theo thứ tự có thể đè kết quả đúng bằng kết quả cũ).
  useEffect(() => {
    const t = setTimeout(() => { setSearch(searchInput); setPage(1) }, 400)
    return () => clearTimeout(t)
  }, [searchInput])

  const { data, isLoading, refetch } = useFetch(
    () => getNotifications({
      status,
      resolved: resolved === 'all' ? undefined : resolved,
      category: category === 'all' ? undefined : category,
      search: search || undefined,
      page,
      limit,
    }),
    [status, resolved, category, search, page],
  )
  const items = data?.data ?? []
  const total = data?.meta.total ?? 0
  const hasUnread = items.some(n => !n.isRead)

  const changeFilter = (fn: () => void) => { fn(); setPage(1) }

  // 16/12/2026: bấm 1 dòng mở hộp chi tiết (đủ nội dung); nút "Mở màn liên quan" trong hộp mới điều hướng.
  const [detail, setDetail] = useState<Notification | null>(null)
  const openNotification = async (n: Notification) => {
    setDetail({ ...n, isRead: true })
    if (!n.isRead) {
      await markReadInContext(n.id)
      refetch()
    }
  }
  const closeDetail = useCallback(() => setDetail(null), [])
  const detailUrl = detail ? resolveNotificationUrl(detail, user) : null
  const goToScreen = () => {
    setDetail(null)
    if (detailUrl) {
      emitNotificationNavigate()
      router.push(detailUrl)
    }
  }

  const resolveOne = async (n: Notification) => {
    await resolveInContext(n.id)
    refetch()
  }
  const resolveDetail = async () => {
    if (!detail) return
    await resolveOne(detail)
    setDetail({ ...detail, isResolved: true })
  }

  const markAllRead = async () => {
    await markAllReadInContext()
    refetch()
  }

  return (
    // zIndex cao hơn cả panel chuông (1200) lẫn toast (1300, NotificationCenter.tsx) - trang này chỉ
    // mở TỪ nút "Xem tất cả" trong panel nên panel đã tự đóng trước đó, nhưng đặt cao để chắc chắn
    // phủ kín màn hình trong mọi trường hợp (vd mở lại bằng URL/bookmark khi có modal khác còn mở).
    <div style={{ position: 'fixed', inset: 0, zIndex: 1400, background: 'var(--bg)', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      <div style={{ padding: '10px 20px', borderBottom: '1px solid var(--border)', background: 'var(--surface)', flexShrink: 0 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, maxWidth: 880, margin: '0 auto' }}>
        <button onClick={onClose} aria-label="Đóng, quay lại màn trước" style={{ width: 44, height: 44, padding: 0, background: 'transparent', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <ArrowLeft size={20} />
        </button>
        <Bell size={18} color="var(--fg-1976d2)" />
        <h1 style={{ margin: 0, fontSize: 17, fontWeight: 700, flex: 1, minWidth: 0 }}>Thông báo của tôi</h1>
        {hasUnread && (
          <button onClick={markAllRead} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 36, padding: '0 14px', fontSize: 13, fontWeight: 600, color: 'var(--text)', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8, cursor: 'pointer', whiteSpace: 'nowrap', flexShrink: 0 }}>
            <CheckCheck size={14} /> Đọc tất cả
          </button>
        )}
      </div>
      </div>

      <div style={{ padding: '12px 20px', borderBottom: '1px solid var(--border)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', maxWidth: 880, margin: '0 auto' }}>
        <div style={isMobile ? { flex: '1 1 100%', minWidth: 0 } : { flex: '1 1 280px', minWidth: 240 }}>
          <SearchInput value={searchInput} onChange={setSearchInput} width={10000} placeholder="Tìm theo tiêu đề hoặc nội dung..." />
        </div>
        <select style={sel} value={category} onChange={e => changeFilter(() => setCategory(e.target.value as NotificationCategory | 'all'))}>
          {CATEGORY_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
        <select style={sel} value={status} onChange={e => changeFilter(() => setStatus(e.target.value as 'all' | 'unread'))}>
          <option value="all">Đã đọc lẫn chưa đọc</option>
          <option value="unread">Chưa đọc</option>
        </select>
        <select style={sel} value={resolved} onChange={e => changeFilter(() => setResolved(e.target.value as 'all' | 'true' | 'false'))}>
          <option value="all">Mọi tình trạng xử lý</option>
          <option value="false">Chưa xử lý xong</option>
          <option value="true">Đã xử lý xong</option>
        </select>
      </div>
      </div>

      <div style={{ flex: 1, overflowY: 'auto' }}>
        <div style={{ maxWidth: 880, margin: '0 auto' }}>
        {isLoading ? (
          <LoadingState />
        ) : items.length === 0 ? (
          <div style={{ padding: '24px 20px' }}>
            <EmptyState
              icon={<Bell size={24} />}
              message={search || category !== 'all' || status !== 'all' || resolved !== 'all'
                ? 'Không tìm thấy thông báo nào khớp bộ lọc.'
                : 'Chưa có thông báo nào.'}
            />
          </div>
        ) : (
          items.map(n => <Row key={n.id} n={n} onOpen={openNotification} onResolve={resolveOne} />)
        )}
        </div>
      </div>

      <div style={{ borderTop: '1px solid var(--border)', flexShrink: 0 }}>
        <div style={{ maxWidth: 880, margin: '0 auto' }}>
          <Pagination page={page} pageSize={limit} total={total} onPageChange={setPage} />
        </div>
      </div>

      {detail && (
        <NotificationDetailDialog
          n={detail}
          onClose={closeDetail}
          onOpenScreen={detailUrl ? goToScreen : undefined}
          onResolve={detail.manualResolvable === true && !detail.isResolved ? resolveDetail : undefined}
        />
      )}
    </div>
  )
}
