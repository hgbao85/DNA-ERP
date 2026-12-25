'use client'

/**
 * State + hành vi dùng chung cho NotificationCenter (chuông thông báo toàn cục, xem changelog
 * notification 2026-09-25 mục 6.1). Tách khỏi component để component chỉ lo hiển thị.
 *
 * - Badge: poll GET /notifications/unread-count mỗi 30s, dừng khi tab ẩn (visibilitychange) - đỡ
 *   tốn request cho tab người dùng bỏ không dùng, resume + refetch ngay khi quay lại tab.
 * - Toast: chỉ khi unread TĂNG so với lần poll trước mới tải thêm vài dòng mới nhất (status=unread,
 *   limit=5) để lấy tiêu đề/mức độ - tránh phải tải danh sách mỗi 30s chỉ để biết có gì mới.
 *   Chỉ toast cho severity WARNING/CRITICAL (mục 6.1: "không toast cho INFO"), và (17/12) chỉ tin còn mới - xem
 *   notificationToast.ts; lần đếm do sự kiện realtime gọi thì không toast (sự kiện tự toast tin của nó).
 * - Danh sách: chỉ tải khi panel MỞ (không tải ngầm khi đóng) - `tab` quyết định lọc
 *   view=action ("Cần xử lý") hay tất cả.
 *
 * ĐÂY LÀ HÀM STATE THÔ - gọi trực tiếp sẽ tạo 1 bộ poll/state RIÊNG cho mỗi lần gọi. Component
 * dùng `useNotifications()` từ `context/NotificationsContext.tsx` (1 Provider dùng chung cho cả
 * cây) thay vì gọi thẳng hàm này - xem doc comment ở đó lý do (2026-09-25, sửa double-poll: chuông
 * top bar + chuông chân sidebar có lúc cùng mount 1 lúc trên màn hẹp khi drawer đang mở).
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import type { UnreadCount } from '../services/notifications-api'
import {
  getNotifications, getUnreadCount, markNotificationRead, markAllNotificationsRead, archiveNotification,
} from '../services/api'
import { resolveNotification } from '../services/notifications-api'
import type { Notification } from '../types/admin'
import { REALTIME_EVENTS } from '../realtime/contract'
import { usePathname } from 'next/navigation'
import { useAuth } from '../context/AuthContext'
import { useRealtimeEvent, useRealtimeStatus } from '../realtime/hooks'
import { pickToast } from './notificationToast'
import { shellPollingEnabled } from './shellPolling'

const POLL_INTERVAL_MS = 30_000
// Khi realtime đang kết nối, sự kiện đã đẩy badge/toast tức thì - polling chỉ còn là lưới an toàn.
const POLL_INTERVAL_CONNECTED_MS = 120_000
// Vừa poll xong với CÙNG token trong ngưỡng này thì effect không poll tức thì lần nữa (xem lastPollRef).
const RECENT_POLL_WINDOW_MS = 2_000

export type NotificationTab = 'action' | 'all'

export function useNotificationsState() {
  const [unread, setUnread] = useState<UnreadCount>({ total: 0, byCategory: {} })
  const [items, setItems] = useState<Notification[]>([])
  const [listLoading, setListLoading] = useState(false)
  const [tab, setTab] = useState<NotificationTab>('action')
  const [toast, setToast] = useState<Notification | null>(null)
  const prevTotalRef = useRef(0)
  // Lần poll ĐẦU sau khi mở app/đăng nhập chỉ lấy mốc, KHÔNG toast (2026-10-20, changelog BE 10-08 mục 51): trước đây
  // mỗi lần tải lại trang prevTotal = 0 nên "số chưa đọc tăng" → bật lại thông báo cũ (vd "đợt chờ quá 4 giờ" từ nhiều
  // ngày trước) ở MỌI màn, che ô tìm kiếm/nút lọc góc phải. Thông báo cũ vẫn thấy ở chuông + "Cần xử lý".
  const baselineDoneRef = useRef(false)
  const toastedIdsRef = useRef<Set<string>>(new Set())
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const tabRef = useRef<NotificationTab>('action')
  const listLoadedRef = useRef(false)
  const connected = useRealtimeStatus() === 'connected'
  // Chưa đăng nhập (vd trang /login) thì không gọi API: tránh 401 vô ích lúc mount.
  // Rà màn 23/12: trang không có chuông (công nhân /floor, hướng dẫn...) cũng không hỏi - xem shellPolling.ts.
  const { token: authToken } = useAuth()
  const token = shellPollingEnabled(usePathname()) ? authToken : null
  // Mở app: poll lần 1 ngay khi có token, vài ms sau realtime sang 'connected' làm effect chạy lại → poll lần 2 thừa.
  // Ghi mốc lần poll gần nhất để effect bỏ qua poll tức thì đó. Chỉ chặn trong effect: sự kiện realtime/markRead/interval/
  // visibility báo thay đổi thật nên vẫn gọi pollUnread bình thường.
  const lastPollRef = useRef<{ token: string; at: number } | null>(null)

  const showToast = useCallback((n: Notification) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current)
    setToast(n)
    toastTimerRef.current = setTimeout(() => setToast(null), 6000)
  }, [])

  // `toast: false` = lần đếm do sự kiện realtime gọi: sự kiện "có tin mới" tự bật ô cho CHÍNH tin đó nếu là cảnh báo, nên lần
  // đếm này không bật thêm - trước 17/12 nó bật nhầm tin cảnh báo CŨ chưa đọc (Q2 review QLSX). Đường poll định kỳ / quay lại tab
  // (dự phòng khi mất realtime) vẫn bật, nhưng chỉ tin còn mới (pickToast).
  const pollUnread = useCallback(async (opts?: { toast?: boolean }) => {
    if (!token) return
    lastPollRef.current = { token, at: Date.now() }
    try {
      const next = await getUnreadCount()
      if (!baselineDoneRef.current) {
        baselineDoneRef.current = true
      } else if (opts?.toast !== false && next.total > prevTotalRef.current) {
        // Có gì đó mới - tải vài dòng chưa đọc gần nhất để biết có đáng toast không.
        const res = await getNotifications({ status: 'unread', limit: 5 })
        const worthy = pickToast(res.data, toastedIdsRef.current, Date.now())
        if (worthy) {
          toastedIdsRef.current.add(worthy.id)
          showToast(worthy)
        }
      }
      prevTotalRef.current = next.total
      setUnread(next)
    } catch {
      // Best-effort - lỗi mạng lúc poll không được làm hỏng phần còn lại của app.
    }
  }, [showToast, token])

  // Đổi người đăng nhập (đăng xuất → đăng nhập tài khoản khác) = lấy mốc lại, không toast thông báo cũ của người mới.
  useEffect(() => {
    baselineDoneRef.current = false
    prevTotalRef.current = 0
  }, [token])

  // Tải ngay khi mount và khi trạng thái kết nối đổi (kết nối lại = có thể đã lỡ thông báo).
  useEffect(() => {
    if (!token) return
    // Đổi token luôn poll ngay; kết nối lại sau khi rớt lâu hơn ngưỡng cũng poll ngay như cũ.
    const last = lastPollRef.current
    if (!last || last.token !== token || Date.now() - last.at >= RECENT_POLL_WINDOW_MS) pollUnread()
    const interval = connected ? POLL_INTERVAL_CONNECTED_MS : POLL_INTERVAL_MS
    const id = setInterval(() => { if (!document.hidden) pollUnread() }, interval)
    const onVisibility = () => { if (!document.hidden) pollUnread() }
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', onVisibility)
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current)
    }
  }, [pollUnread, connected, token])

  // Tải danh sách KHÔNG bật spinner - dùng khi realtime báo có thay đổi lúc danh sách đang mở.
  const refreshListSilently = useCallback(async (forTab: NotificationTab) => {
    try {
      const res = forTab === 'action'
        ? await getNotifications({ view: 'action', limit: 50 })
        : await getNotifications({ status: 'all', limit: 50 })
      setItems(res.data)
    } catch {
      // Best-effort: lần poll/refetch sau sẽ thử lại.
    }
  }, [])

  // Realtime: BE đẩy NGAY khi có thông báo mới cho người này - cập nhật badge, toast (WARNING/CRITICAL)
  // và danh sách đang mở, không chờ chu kỳ poll.
  useRealtimeEvent(REALTIME_EVENTS.NOTIFICATION_CREATED, (payload) => {
    void pollUnread({ toast: false })
    if ((payload.severity === 'WARNING' || payload.severity === 'CRITICAL') && !toastedIdsRef.current.has(payload.notificationId)) {
      toastedIdsRef.current.add(payload.notificationId)
      showToast({
        id: payload.notificationId,
        type: payload.type,
        category: payload.category,
        severity: payload.severity,
        title: payload.title,
        message: payload.message,
        entityType: payload.entityType ?? null,
        entityId: payload.entityId ?? null,
        link: payload.link,
        data: null,
        createdAt: payload.createdAt,
        isRead: false,
      } as Notification)
    }
    if (listLoadedRef.current) void refreshListSilently(tabRef.current)
  })

  // Đồng bộ giữa các tab/thiết bị của cùng người dùng và khi thông báo được đóng (resolve): badge và
  // danh sách đang mở tự cập nhật, không hiện toast.
  useRealtimeEvent(REALTIME_EVENTS.NOTIFICATION_CHANGED, () => {
    void pollUnread({ toast: false })
    if (listLoadedRef.current) void refreshListSilently(tabRef.current)
  })

  const loadList = useCallback(async (forTab: NotificationTab) => {
    tabRef.current = forTab
    listLoadedRef.current = true
    setListLoading(true)
    try {
      // 'action' = view=action của BE: việc cần làm chưa xong (đọc rồi vẫn nằm đó) + cảnh báo mức
      // Cảnh báo / Khẩn chưa đọc (đọc xong thì rời tab sau khi tải lại danh sách).
      const res = forTab === 'action'
        ? await getNotifications({ view: 'action', limit: 50 })
        : await getNotifications({ status: 'all', limit: 50 })
      setItems(res.data)
    } finally {
      setListLoading(false)
    }
  }, [])

  const openWithTab = useCallback((forTab: NotificationTab) => {
    setTab(forTab)
    loadList(forTab)
  }, [loadList])

  const switchTab = useCallback((next: NotificationTab) => {
    setTab(next)
    loadList(next)
  }, [loadList])

  const markRead = useCallback(async (id: string) => {
    setItems(list => list.map(n => (n.id === id ? { ...n, isRead: true } : n)))
    try {
      await markNotificationRead(id)
    } finally {
      pollUnread()
      // Ở tab "Cần xử lý" cảnh báo vừa đọc phải rời danh sách: tải lại (không bật spinner).
      if (tabRef.current === 'action') void refreshListSilently('action')
    }
  }, [pollUnread, refreshListSilently])

  const markAllRead = useCallback(async () => {
    setItems(list => list.map(n => ({ ...n, isRead: true })))
    try {
      await markAllNotificationsRead()
    } finally {
      pollUnread()
      if (tabRef.current === 'action') void refreshListSilently('action')
    }
  }, [pollUnread, refreshListSilently])

  const archive = useCallback(async (id: string) => {
    setItems(list => list.filter(n => n.id !== id))
    try {
      await archiveNotification(id)
    } finally {
      pollUnread()
    }
  }, [pollUnread])

  // "Đã xử lý" tay: lỗi (400/404) ném lại cho nơi gọi hiện câu của BE. Xong thì dòng thành "Đã xử lý";
  // ở tab "Cần xử lý" dòng rời danh sách; số chuông cập nhật như khi realtime RESOLVED.
  const resolve = useCallback(async (id: string) => {
    const updated = await resolveNotification(id)
    setItems(list => (tabRef.current === 'action'
      ? list.filter(n => n.id !== id)
      : list.map(n => (n.id === id ? { ...n, ...updated, isResolved: true, manualResolvable: false } : n))))
    void pollUnread()
    return updated
  }, [pollUnread])

  const dismissToast = useCallback(() => setToast(null), [])

  return { unread, items, listLoading, tab, toast, openWithTab, switchTab, markRead, markAllRead, archive, resolve, dismissToast }
}

export type NotificationsState = ReturnType<typeof useNotificationsState>
