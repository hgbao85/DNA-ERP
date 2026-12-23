import { useEffect, useState, type ReactNode } from 'react'
import { ClipboardList, Users, History, CalendarDays, PackageSearch, ShoppingBag } from 'lucide-react' // Phần A – Đợt 10a: + CalendarDays
import { useAuth } from '../../../context/AuthContext'
import { canWriteSales } from '../../../utils/writeAccess'
import { useUrlState } from '../../../hooks/useUrlState'
import { useWorkQueue } from '../../../context/WorkQueueContext'
import AppShell, { type ShellNavGroup } from '../../../components/shell/AppShell'
import OrderManagementPage from './OrderManagementPage'
import BookingSchedulePage from './BookingSchedulePage' // Phần A – Đợt 10a
import CustomerManagementPage from './CustomerManagementPage'
import PurchaseHistoryPage from './PurchaseHistoryPage'
import HangChuaRoPoPage from './HangChuaRoPoPage'
import { useFetch } from '../../../hooks/useFetch'
import { getViTriKhoConfig } from '../../../services/vi-tri-kho-api'

interface Props { onBack?: () => void; backLabel?: string; topSlot?: ReactNode }

// Lượt 6c (02/12/2026): + hang-chua-ro-po (chỉ hiện khi vị trí kho bật; thông báo FG_UNASSIGNED_STOCK mở thẳng tab này).
type TabId = 'orders' | 'bookings' | 'customers' | 'history' | 'hang-chua-ro-po' // Phần A – Đợt 10a: + bookings
const TAB_VALUES: TabId[] = ['orders', 'bookings', 'customers', 'history', 'hang-chua-ro-po']
const isTabId = (v: string | null): v is TabId => !!v && (TAB_VALUES as string[]).includes(v)

// Gói 3 rà giao diện (11/12/2026): khung (menu trái, thanh trên điện thoại, ngăn kéo, chân menu) dùng AppShell chung;
// file này chỉ còn giữ trạng thái trang / URL (?p=) / số đỏ / nội dung.
export default function SalesApp({ onBack, backLabel, topSlot }: Props) {
  const { user } = useAuth()
  // `p` trong query string - cho NotificationCenter mở đúng tab, cùng cơ chế app shell khác (xem
  // changelog notification 2026-09-25 mục 6.2/12.5.B/17.3/20.3).
  const [urlTab, setUrlTab] = useUrlState('p')
  const [tab, setTabState] = useState<TabId>(() => (isTabId(urlTab) ? urlTab : 'orders'))
  const setTab = (id: TabId) => { setTabState(id); setUrlTab(id) }
  useEffect(() => {
    if (isTabId(urlTab) && urlTab !== tab) setTabState(urlTab)
  }, [urlTab])

  // Badge "việc chờ tôi" (changelog notification 2026-09-25 mục 6.3/27).
  const { counts: workQueue } = useWorkQueue()
  const { data: vtk } = useFetch(() => getViTriKhoConfig(), [])
  const groups: ShellNavGroup[] = [{
    key: 'sales',
    items: [
      { id: 'orders',    label: 'Quản lý đơn hàng',  icon: <ClipboardList size={16} />, badge: workQueue.salesReadyToShip },
      { id: 'bookings',  label: 'Lịch xuất hàng',     icon: <CalendarDays size={16} /> }, // Phần A – Đợt 10a
      { id: 'customers', label: 'Quản lý khách hàng', icon: <Users size={16} /> },
      { id: 'history',   label: 'Lịch sử mua hàng',   icon: <History size={16} /> },
      ...(vtk?.enabled || tab === 'hang-chua-ro-po'
        ? [{ id: 'hang-chua-ro-po', label: 'Hàng chưa rõ PO', icon: <PackageSearch size={16} /> }]
        : []),
    ],
  }]

  return (
    <AppShell
      module="sales"
      moduleIcon={<ShoppingBag size={18} />}
      groups={groups}
      activeId={tab}
      onSelect={id => { if (isTabId(id)) setTab(id) }}
      onBack={onBack}
      backLabel={backLabel}
      topSlot={topSlot}
      // 22/12/2026: Admin làm thay (đi vào từ Quản trị) - chân menu ghi rõ vai thật.
      roleLabel={user?.role === 'ADMIN' ? 'Quản trị viên (làm thay)' : 'Bán hàng'}
    >
      {tab === 'orders'    && <OrderManagementPage />}
      {tab === 'bookings'  && <BookingSchedulePage readOnly={!canWriteSales(user)} />}{/* Phần A – Đợt 10a */}
      {tab === 'customers' && <CustomerManagementPage readOnly={!canWriteSales(user)} />}
      {tab === 'history'   && <PurchaseHistoryPage />}
      {tab === 'hang-chua-ro-po' && <HangChuaRoPoPage readOnly={!canWriteSales(user)} />}
    </AppShell>
  )
}
