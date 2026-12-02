import { useEffect, useState, useCallback } from 'react'
import { useCloseNavOnNotification } from '../../../hooks/useCloseNavOnNotification'
import { ClipboardList, Users, History, LogOut, Grid, Menu, X, CalendarDays, PackageSearch } from 'lucide-react' // Phần A – Đợt 10a: + CalendarDays
import { useAuth } from '../../../context/AuthContext'
import { canWriteSales } from '../../../utils/writeAccess'
import { useIsCompact, useIsMobile } from '../../../hooks/useMediaQuery'
import { useUrlState } from '../../../hooks/useUrlState'
import { useWorkQueue } from '../../../context/WorkQueueContext'
import NotificationCenter from '../../../components/NotificationCenter'
import OrderManagementPage from './OrderManagementPage'
import BookingSchedulePage from './BookingSchedulePage' // Phần A – Đợt 10a
import CustomerManagementPage from './CustomerManagementPage'
import PurchaseHistoryPage from './PurchaseHistoryPage'
import HangChuaRoPoPage from './HangChuaRoPoPage'
import { useFetch } from '../../../hooks/useFetch'
import { getViTriKhoConfig } from '../../../services/vi-tri-kho-api'
import ThemeToggle from '../../../components/ThemeToggle'

interface Props { onBack?: () => void }

// Lượt 6c (02/12/2026): + hang-chua-ro-po (chỉ hiện khi vị trí kho bật; thông báo FG_UNASSIGNED_STOCK mở thẳng tab này).
type TabId = 'orders' | 'bookings' | 'customers' | 'history' | 'hang-chua-ro-po' // Phần A – Đợt 10a: + bookings
const TAB_VALUES: TabId[] = ['orders', 'bookings', 'customers', 'history', 'hang-chua-ro-po']
const isTabId = (v: string | null): v is TabId => !!v && (TAB_VALUES as string[]).includes(v)

export default function SalesApp({ onBack }: Props) {
  const { user, logout } = useAuth()
  // `p` trong query string - cho NotificationCenter mở đúng tab, cùng cơ chế app shell khác (xem
  // changelog notification 2026-09-25 mục 6.2/12.5.B/17.3/20.3).
  const [urlTab, setUrlTab] = useUrlState('p')
  const [tab, setTabState] = useState<TabId>(() => (isTabId(urlTab) ? urlTab : 'orders'))
  const setTab = (id: TabId) => { setTabState(id); setUrlTab(id) }
  useEffect(() => {
    if (isTabId(urlTab) && urlTab !== tab) setTabState(urlTab)
  }, [urlTab])
  // Màn hình hẹp (< 900px): sidebar ẩn thành drawer mở qua nút ☰ trên thanh đầu trang.
  const isCompact = useIsCompact()
  const isMobile = useIsMobile()
  const [drawerOpen, setDrawerOpen] = useState(false)
  const closeNav = useCallback(() => setDrawerOpen(false), [])
  useCloseNavOnNotification(closeNav)

  // Badge "việc chờ tôi" (changelog notification 2026-09-25 mục 6.3/27).
  const { counts: workQueue } = useWorkQueue()
  const { data: vtk } = useFetch(() => getViTriKhoConfig(), [])
  const TABS: { id: TabId; label: string; icon: React.ReactNode; badge?: number }[] = [
    { id: 'orders',    label: 'Quản lí đơn hàng',  icon: <ClipboardList size={16} />, badge: workQueue.salesReadyToShip },
    { id: 'bookings',  label: 'Lịch xuất hàng',     icon: <CalendarDays size={16} /> }, // Phần A – Đợt 10a
    { id: 'customers', label: 'Quản lí khách hàng', icon: <Users size={16} /> },
    { id: 'history',   label: 'Lịch sử mua hàng',   icon: <History size={16} /> },
    ...(vtk?.enabled || tab === 'hang-chua-ro-po'
      ? [{ id: 'hang-chua-ro-po' as const, label: 'Hàng chưa rõ PO', icon: <PackageSearch size={16} /> }]
      : []),
  ]

  const selectTab = (id: TabId) => { setTab(id); setDrawerOpen(false) }

  const sidebar = (
    <div style={{ width: 210, flexShrink: 0, height: '100%', background: 'var(--surface)', borderRight: '1px solid var(--border)', display: 'flex', flexDirection: 'column' }}>
      <div style={{ padding: '16px 16px 12px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
          {onBack && (
            <button onClick={onBack} style={{ padding: 6, background: 'var(--surface2)', border: 'none', borderRadius: 'var(--radius)', display: 'flex', cursor: 'pointer' }} title="Trở về trang chủ">
              <Grid size={16} color="var(--text)" />
            </button>
          )}
          <div style={{ fontWeight: 700, fontSize: 14, flex: 1 }}>Bán hàng</div>
          {isCompact && (
            <button onClick={() => setDrawerOpen(false)} aria-label="Đóng menu" style={{ padding: 4, background: 'transparent', border: 'none', display: 'flex' }}>
              <X size={18} />
            </button>
          )}
        </div>
        <div style={{ fontSize: 11, color: 'var(--text3)' }}>Đông Nam Á Corp</div>
      </div>

      <nav style={{ flex: 1, padding: '4px 8px' }}>
        {TABS.map(t => {
          const active = tab === t.id
          return (
            <button key={t.id} onClick={() => selectTab(t.id)} style={{
              display: 'flex', alignItems: 'center', gap: 9, width: '100%', padding: isCompact ? '11px 10px' : '8px 10px', marginBottom: 2,
              border: 'none', borderRadius: 'var(--radius)', background: active ? 'var(--bg-e8f5e9)' : 'transparent',
              color: active ? 'var(--fg-2e7d32)' : 'var(--text2)', fontWeight: active ? 600 : 400, fontSize: 13, textAlign: 'left', cursor: 'pointer',
            }}
              onMouseEnter={e => { if (!active) e.currentTarget.style.background = 'var(--surface2)' }}
              onMouseLeave={e => { if (!active) e.currentTarget.style.background = 'transparent' }}
            >
              {t.icon}
              <span style={{ flex: 1 }}>{t.label}</span>
              {t.badge !== undefined && t.badge > 0 && (
                <span style={{ minWidth: 18, height: 18, padding: '0 5px', borderRadius: 20, background: 'var(--bg-c62828)', color: '#fff', fontSize: 10, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  {t.badge}
                </span>
              )}
            </button>
          )
        })}
      </nav>

      <div style={{ padding: '12px 16px', borderTop: '1px solid var(--border)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <div style={{ width: 28, height: 28, borderRadius: '50%', background: 'var(--bg-e8f5e9)', color: 'var(--fg-2e7d32)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 700 }}>
            {user?.name.split(' ').pop()?.substring(0, 2).toUpperCase()}
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 12, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{user?.name}</div>
            <div style={{ fontSize: 10, color: 'var(--text3)' }}>Bán hàng</div>
          </div>
          <ThemeToggle />
          {/* Chỉ hiện chuông ở đây trên desktop thật - sidebar này còn tái dùng làm nội dung drawer
              mobile/tablet, nơi top bar compact đã có sẵn 1 chuông riêng (dưới). */}
          {!isCompact && <NotificationCenter color="var(--text3)" />}
          <button onClick={logout} style={{ padding: 4, background: 'transparent', border: 'none', cursor: 'pointer', display: 'flex' }} title="Đăng xuất"><LogOut size={16} color="var(--text3)" /></button>
        </div>
      </div>
    </div>
  )

  const content = (
    <>
      {tab === 'orders'    && <OrderManagementPage />}
      {tab === 'bookings'  && <BookingSchedulePage readOnly={!canWriteSales(user)} />}{/* Phần A – Đợt 10a */}
      {tab === 'customers' && <CustomerManagementPage readOnly={!canWriteSales(user)} />}
      {tab === 'history'   && <PurchaseHistoryPage />}
      {tab === 'hang-chua-ro-po' && <HangChuaRoPoPage readOnly={!canWriteSales(user)} />}
    </>
  )

  if (!isCompact) {
    return (
      <div style={{ display: 'flex', height: '100vh', overflow: 'hidden' }}>
        {sidebar}
        <div style={{ flex: 1, overflow: 'auto', padding: 'var(--space-6) var(--space-7)' }}>{content}</div>
      </div>
    )
  }

  const activeTab = TABS.find(t => t.id === tab)
  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100dvh', overflow: 'hidden' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', background: 'var(--surface)', borderBottom: '1px solid var(--border)', flexShrink: 0 }}>
        <button onClick={() => setDrawerOpen(true)} aria-label="Mở menu" style={{ padding: 6, background: 'transparent', border: 'none', display: 'flex' }}>
          <Menu size={20} />
        </button>
        <div style={{ fontWeight: 700, fontSize: 14, flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          Bán hàng <span style={{ color: 'var(--text3)', fontWeight: 400 }}>· {activeTab?.label}</span>
        </div>
        <NotificationCenter size={20} />
      </div>

      <div style={{ flex: 1, overflow: 'auto', padding: isMobile ? '16px 14px 80px' : '20px 24px 80px' }}>{content}</div>

      {drawerOpen && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 200, display: 'flex' }}>
          <div onClick={() => setDrawerOpen(false)} className="dna-drawer-backdrop-in" style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,.4)' }} />
          <div className="dna-drawer-panel-in" style={{ position: 'relative', height: '100%', boxShadow: '4px 0 20px rgba(0,0,0,.15)' }}>{sidebar}</div>
        </div>
      )}
    </div>
  )
}
