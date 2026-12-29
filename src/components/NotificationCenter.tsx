'use client'

/**
 * Chuông thông báo toàn cục — thay hẳn `NotifBell.tsx` (chuông giả cục bộ, không nối BE, xem
 * changelog notification 2026-09-25 mục 2.2/6.1). Gắn 1 lần ở mỗi app shell (`*App.tsx`), cùng vị
 * trí (cạnh nút Đăng xuất) cho mọi phân hệ.
 *
 * Panel dùng `position: fixed` (không đo vị trí nút chuông) vì nút chuông nằm ở nhiều chỗ khác
 * nhau tuỳ sidebar mỗi app (đơn giản, chắc chắn không bị cắt bởi overflow của sidebar cha).
 * Bấm 1 dòng (hoặc ô nổi): đánh dấu đã đọc + mở hộp chi tiết (NotificationDetailDialog, 16/12/2026 - danh sách / ô nổi chỉ hiện
 * ngắn); nút "Mở màn liên quan" trong hộp mới điều hướng theo `link` (module/page) qua `router.push('/?m=...')`
 * (đồng bộ với `useUrlState('m')` ở app/page.tsx — xem đó để hiểu vì sao KHÔNG cần truyền callback
 * điều hướng xuyên suốt props của 7 tầng *App.tsx).
 */
import { emitNotificationNavigate } from '../hooks/useCloseNavOnNotification'
import { runGuarded } from '../utils/leaveGuard'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter, usePathname, useSearchParams } from 'next/navigation'
import { Bell, X, CheckCheck, Info, CheckCircle2, AlertTriangle, AlertCircle } from 'lucide-react'
import { useIsCompact } from '../hooks/useMediaQuery'
import { isLinkUnreachable, resolveNotificationUrl } from '../utils/notificationLink'
import { useAuth } from '../context/AuthContext'
import type { NotificationTab } from '../hooks/useNotifications'
import { useNotifications } from '../context/NotificationsContext'
import type { Notification } from '../types/admin'
import { errMsg } from '../utils/errors'
import NotificationDetailDialog from './NotificationDetailDialog'

const SEVERITY_STYLE: Record<string, { color: string; Icon: typeof Info }> = {
  INFO: { color: 'var(--text3)', Icon: Info },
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

function timeAgo(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime()
  const min = Math.floor(diffMs / 60_000)
  if (min < 1) return 'vừa xong'
  if (min < 60) return `${min} phút trước`
  const hr = Math.floor(min / 60)
  if (hr < 24) return `${hr} giờ trước`
  const day = Math.floor(hr / 24)
  if (day < 7) return `${day} ngày trước`
  return new Date(iso).toLocaleDateString('vi-VN')
}

function Row({ n, onOpen, onResolve }: {
  n: Notification
  onOpen: (n: Notification) => void
  onResolve: (n: Notification) => Promise<void>
}) {
  const { color, Icon } = SEVERITY_STYLE[n.severity] ?? SEVERITY_STYLE.INFO
  const { user } = useAuth()
  const unreachable = isLinkUnreachable(n, user)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const canResolve = n.manualResolvable === true && !n.isResolved
  const resolve = async () => {
    setBusy(true); setErr(null)
    try { await onResolve(n) } catch (e) { setErr(errMsg(e, 'Không đóng được thông báo')); setBusy(false) }
  }
  return (
    <div style={{ borderTop: '1px solid var(--border)', opacity: n.isResolved ? 0.6 : 1 }}>
      <button
        onClick={() => onOpen(n)}
        style={{
          display: 'flex', gap: 10, width: '100%', textAlign: 'left', padding: canResolve ? '11px 14px 6px' : '11px 14px',
          border: 'none', background: 'transparent', cursor: 'pointer',
        }}
      >
        <Icon size={16} color={color} style={{ flexShrink: 0, marginTop: 2 }} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
            <div style={{ fontSize: 13, fontWeight: n.isRead ? 500 : 700, flex: 1, minWidth: 0 }}>{n.title}</div>
            {!n.isRead && <span style={{ width: 7, height: 7, borderRadius: '50%', background: 'var(--fg-1976d2)', flexShrink: 0 }} />}
          </div>
          <div style={{ fontSize: 12, color: 'var(--text2)', marginTop: 2, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
            {n.message}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 4, fontSize: 11, color: 'var(--text3)' }}>
            <span>{timeAgo(n.createdAt)}</span>
            {n.isResolved && <span style={{ color: 'var(--fg-2e7d32)' }}>· Đã xử lý</span>}
            {unreachable && <span title="Thông báo này trỏ tới màn của phân hệ khác, vai trò của bạn không mở được">· Chỉ để xem</span>}
          </div>
        </div>
      </button>
      {canResolve && (
        <div style={{ padding: '0 14px 10px 40px' }}>
          <button
            type="button"
            disabled={busy}
            onClick={resolve}
            title="Đánh dấu đã xử lý xong việc này (việc làm ngoài phần mềm)"
            style={{ padding: '4px 10px', fontSize: 11.5, fontWeight: 600, color: 'var(--fg-2e7d32)', background: 'none', border: '1px solid var(--border)', borderRadius: 6, cursor: busy ? 'default' : 'pointer', opacity: busy ? 0.6 : 1 }}
          >
            {busy ? 'Đang lưu...' : 'Đã xử lý'}
          </button>
          {err && <div style={{ marginTop: 4, fontSize: 11.5, color: 'var(--fg-c62828)' }}>{err}</div>}
        </div>
      )}
    </div>
  )
}

interface NotificationCenterProps {
  /** Kích thước icon chuông - mặc định 16 (chỗ đặt cạnh avatar/Đăng xuất ở chân sidebar, cùng cỡ
   *  LogOut). Top bar thu gọn (mobile) truyền 20 để bằng cỡ nút Menu bên cạnh - xem 2026-09-25
   *  "chuông để chỗ khó nhìn quá": chân sidebar BỊ GIẤU trong drawer đóng ở màn hẹp, top bar mới là
   *  chỗ luôn hiện ngay không cần bấm gì. */
  size?: number
  /** Màu icon - để trống (mặc định lucide `currentColor`) khi đặt ở top bar để LUÔN rõ như icon
   *  Menu bên cạnh (không truyền color); truyền `var(--text3)` (mờ hơn, đồng bộ icon Đăng xuất)
   *  khi đặt ở chân sidebar. */
  color?: string
  /** Kiểu thêm cho nút chuông (vd màn Giám đốc đặt ô 36-44 px có viền cho dễ bấm). Không truyền = như cũ. */
  buttonStyle?: React.CSSProperties
}

export default function NotificationCenter({ size = 16, color, buttonStyle }: NotificationCenterProps) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const isCompact = useIsCompact()
  const [open, setOpen] = useState(false)
  const { user } = useAuth()
  const { unread, items, listLoading, tab, toast, openWithTab, switchTab, markRead, markAllRead, resolve, dismissToast } = useNotifications()

  // 16/12/2026: panel mở SÁT nút chuông theo vị trí đo thật (người dùng: "thông báo nhấn góc phải mà lại hiện ở góc trái ở dưới") -
  // khung AppShell (11/12) đã đưa chuông lên thanh trên bên phải cả ở máy tính, còn panel vẫn cố định chân menu trái.
  const btnRef = useRef<HTMLButtonElement>(null)
  const [anchor, setAnchor] = useState<React.CSSProperties>({ top: 56, right: 12, maxHeight: '75vh' })
  const placePanel = useCallback(() => {
    const r = btnRef.current?.getBoundingClientRect()
    if (!r) return
    const vw = window.innerWidth
    const vh = window.innerHeight
    const gap = 8
    const edge = 12
    // Chuông ở nửa trên → xổ XUỐNG dưới chuông; nửa dưới (chân menu) → xổ LÊN trên chuông.
    const vert: React.CSSProperties = r.top < vh / 2
      ? { top: Math.round(r.bottom + gap), maxHeight: `min(75vh, ${Math.round(vh - r.bottom - gap - edge)}px)` }
      : { bottom: Math.round(vh - r.top + gap), maxHeight: `min(75vh, ${Math.round(r.top - gap - edge)}px)` }
    // Chuông ở nửa phải → canh mép phải panel với mép phải chuông; nửa trái → canh mép trái.
    const horiz: React.CSSProperties = r.left + r.width / 2 > vw / 2
      ? { right: Math.max(edge, Math.round(vw - r.right)) }
      : { left: Math.max(edge, Math.round(r.left)) }
    setAnchor({ ...vert, ...horiz })
  }, [])
  useEffect(() => {
    if (!open) return
    window.addEventListener('resize', placePanel)
    return () => window.removeEventListener('resize', placePanel)
  }, [open, placePanel])

  const toggle = () => {
    const next = !open
    if (next) placePanel()
    setOpen(next)
    if (next) openWithTab(tab)
  }

  // Bấm ra ngoài đóng panel - dùng chung 1 cơ chế cho cả 2 layout (backdrop trong suốt/mờ bọc
  // ngoài panel, xem `panel` bên dưới) thay vì riêng document-listener cho desktop.

  // 16/12/2026: bấm thông báo mở hộp chi tiết (đủ nội dung), không nhảy thẳng sang màn nữa.
  const [detail, setDetail] = useState<Notification | null>(null)
  const openNotification = (n: Notification) => {
    if (!n.isRead) markRead(n.id)
    setOpen(false)
    setDetail({ ...n, isRead: true })
  }
  const closeDetail = useCallback(() => setDetail(null), [])
  const detailUrl = detail ? resolveNotificationUrl(detail, user) : null
  const goToScreen = () => {
    setDetail(null)
    if (detailUrl) runGuarded(() => { emitNotificationNavigate(); router.push(detailUrl) })
  }
  const resolveDetail = async () => {
    if (!detail) return
    await resolve(detail.id)
    setDetail({ ...detail, isResolved: true })
  }

  const openToast = () => { if (toast) openNotification(toast); dismissToast() }

  // `router.push` (không phải `useUrlState`, luôn `replace`) - mở trang riêng cần thêm 1 nấc lịch sử
  // để nút Back đóng lại được đúng chỗ đang xem (xem doc comment useUrlState.ts + app/page.tsx).
  const viewAll = () => {
    setOpen(false)
    const params = new URLSearchParams(searchParams.toString())
    params.set('notif', 'all')
    runGuarded(() => router.push(`${pathname}?${params.toString()}`))
  }

  const tabBtn = (id: NotificationTab, label: string, count?: number) => (
    <button
      onClick={() => switchTab(id)}
      style={{
        flex: 1, padding: '9px 0', fontSize: 12, fontWeight: tab === id ? 700 : 500,
        background: 'transparent', border: 'none', cursor: 'pointer',
        color: tab === id ? 'var(--fg-1976d2)' : 'var(--text2)',
        borderBottom: tab === id ? '2px solid var(--fg-1976d2)' : '2px solid transparent',
      }}
    >
      {label}{count !== undefined && count > 0 ? ` (${count})` : ''}
    </button>
  )

  // Vị trí panel PHẢI khớp với chỗ nút chuông thực sự nằm, không phải 1 vị trí cố định chung
  // (2026-09-25, phản hồi "bấm chuông sao thông báo lại xổ dưới, phải nằm dọc cạnh bên phải chứ" -
  // trước đó panel compact luôn là bottom-sheet dù chuông đã chuyển lên góc phải top bar):
  //  - 16/12/2026: không còn vị trí cố định theo compact / desktop - đo nút chuông lúc mở (`placePanel`), chuông ở đâu thì panel
  //    xổ ra sát đó (thanh trên bên phải: xổ xuống, canh phải; chân menu trái: xổ lên, canh trái).
  // Cả 2 dùng chung 1 backdrop trong suốt phủ toàn màn hình để bấm ra ngoài là đóng - thay cho
  // document-mousedown-listener riêng trước đây (đơn giản hơn, không phụ thuộc DOM ref).
  const panel = (
    <div
      className="dna-drawer-backdrop-in"
      style={{ position: 'fixed', inset: 0, zIndex: 1200, background: isCompact ? 'rgba(0,0,0,.25)' : 'transparent' }}
      onClick={() => setOpen(false)}
    >
      <div
        onClick={e => e.stopPropagation()}
        className="dna-modal-card-in"
        style={{
          position: 'absolute', ...anchor,
          width: 'min(360px, calc(100vw - 24px))',
          display: 'flex', flexDirection: 'column',
          background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12,
          boxShadow: isCompact ? '0 8px 30px rgba(0,0,0,.25)' : '0 8px 30px rgba(0,0,0,.2)', overflow: 'hidden',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 14px', borderBottom: '1px solid var(--border)' }}>
          <div style={{ fontSize: 14, fontWeight: 700 }}>Thông báo</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            {unread.total > 0 && (
              <button onClick={() => markAllRead()} title="Đánh dấu đã đọc tất cả" style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 11, color: 'var(--fg-1976d2)', background: 'none', border: 'none', cursor: 'pointer' }}>
                <CheckCheck size={13} /> Đọc tất cả
              </button>
            )}
            <button onClick={() => setOpen(false)} style={{ padding: 2, background: 'none', border: 'none', cursor: 'pointer', display: 'flex' }}>
              <X size={16} color="var(--text3)" />
            </button>
          </div>
        </div>
        <div style={{ display: 'flex', borderBottom: '1px solid var(--border)' }}>
          {tabBtn('action', 'Cần xử lý', unread.actionCount ?? unread.byCategory.ACTION_REQUIRED)}
          {tabBtn('all', 'Tất cả')}
        </div>
        <div style={{ overflowY: 'auto', flex: 1 }}>
          {listLoading ? (
            <div style={{ padding: 20, textAlign: 'center', fontSize: 12, color: 'var(--text3)' }}>Đang tải...</div>
          ) : items.length === 0 ? (
            <div style={{ padding: 24, textAlign: 'center', fontSize: 12, color: 'var(--text3)' }}>
              {tab === 'action' ? 'Không có việc nào cần xử lý.' : 'Chưa có thông báo nào.'}
            </div>
          ) : (
            items.map(n => <Row key={n.id} n={n} onOpen={openNotification} onResolve={async (x) => { await resolve(x.id) }} />)
          )}
        </div>
        <button
          onClick={viewAll}
          style={{ padding: '10px 0', fontSize: 12, fontWeight: 600, color: 'var(--fg-1976d2)', background: 'transparent', border: 'none', borderTop: '1px solid var(--border)', cursor: 'pointer', flexShrink: 0 }}
        >
          Xem tất cả
        </button>
      </div>
    </div>
  )

  return (
    <div style={{ position: 'relative', flexShrink: 0 }}>
      <button
        ref={btnRef}
        onClick={toggle}
        title="Thông báo"
        style={{ position: 'relative', padding: 4, background: 'transparent', border: 'none', cursor: 'pointer', display: 'flex', ...buttonStyle }}
      >
        <Bell size={size} color={color} />
        {unread.total > 0 && (
          <span style={{
            position: 'absolute', top: -4, right: -4, minWidth: 15, height: 15, padding: '0 3px',
            background: 'var(--bg-c62828)', color: '#fff', borderRadius: 99, fontSize: 9, fontWeight: 700,
            display: 'flex', alignItems: 'center', justifyContent: 'center', lineHeight: 1,
          }}>
            {unread.total > 99 ? '99+' : unread.total}
          </span>
        )}
      </button>

      {open && panel}

      {detail && (
        <NotificationDetailDialog
          n={detail}
          onClose={closeDetail}
          onOpenScreen={detailUrl ? goToScreen : undefined}
          onResolve={detail.manualResolvable === true && !detail.isResolved ? resolveDetail : undefined}
        />
      )}

      {toast && (
        <div
          onClick={openToast}
          style={{
            position: 'fixed', top: 16, right: 16, zIndex: 1300, width: 300, cursor: 'pointer',
            background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10,
            boxShadow: '0 8px 24px rgba(0,0,0,.25)', padding: '12px 14px', display: 'flex', gap: 10,
          }}
        >
          {(() => {
            const { color, Icon } = SEVERITY_STYLE[toast.severity] ?? SEVERITY_STYLE.INFO
            return <Icon size={17} color={color} style={{ flexShrink: 0, marginTop: 1 }} />
          })()}
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 2 }}>{CATEGORY_LABEL[toast.category] ?? toast.category}</div>
            {/* 16/12: tin dài (tin sáng vật tư > 1.000 ký tự) từng làm ô nổi tràn cả màn - cắt dòng như danh sách chuông; bấm mở màn đích xem đủ. */}
            <div style={{ fontSize: 12.5, fontWeight: 600, marginBottom: 2, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{toast.title}</div>
            <div style={{ fontSize: 11.5, color: 'var(--text2)', display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden', overflowWrap: 'anywhere' }}>{toast.message}</div>
          </div>
          <button aria-label="Đóng thông báo" onClick={e => { e.stopPropagation(); dismissToast() }} style={{ padding: 2, background: 'none', border: 'none', cursor: 'pointer', display: 'flex', height: 'fit-content' }}>
            <X size={14} color="var(--text3)" />
          </button>
        </div>
      )}
    </div>
  )
}
