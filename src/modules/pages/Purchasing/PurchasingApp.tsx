import { useEffect, useState } from 'react'
import { ClipboardList, FileStack, Truck, History, PackageCheck, PackagePlus, Building2, ShoppingCart } from 'lucide-react'
import { useAuth } from '../../../context/AuthContext'
import { canWritePurchasing } from '../../../utils/writeAccess'
import { useUrlState } from '../../../hooks/useUrlState'
import { useWorkQueue } from '../../../context/WorkQueueContext'
import AppShell, { type ShellNavGroup } from '../../../components/shell/AppShell'
import LenhMuaNCCPage from './LenhMuaNCCPage'
import DonDatHangPage from './DonDatHangPage'
import TheoDoiMuaHangPage from './TheoDoiMuaHangPage'
import LichSuMuaHangPage from './LichSuMuaHangPage'
import NhanVuotPage from './NhanVuotPage'
import VatTuCanVePage from '../MaterialsDue/VatTuCanVePage'
import SuppliersPage from '../Admin/masterData/SuppliersPage'

interface Props { onBack?: () => void }

// Tab "Vật tư – NCC" đã gỡ 2026-08-27 cùng luồng báo giá: nó chỉ phục vụ việc gắn NCC + giá tham
// khảo cho SupplierPicker lúc nhập báo giá, mà giá/NCC nay nằm trong file Excel Sếp ký. Danh mục
// NCC vẫn quản lý ở Admin › Nhà cung cấp, gán người mua vẫn ở Admin › Vật tư - không mất chức năng.
// 12/11/2026 (nghiệp vụ): thêm tab "Nhà cung cấp" - người mua tự thêm/sửa NCC (tên, người liên hệ, SĐT, MST, địa chỉ);
// xoá NCC và nạp khung số đơn vẫn chỉ ở Admin.
type TabId = 'lenh-mua-ncc' | 'don-dat-hang' | 'theo-doi-mua-hang' | 'vat-tu-can-ve' | 'nhan-vuot' | 'lich-su-mua-hang' | 'nha-cung-cap'
const TAB_VALUES: TabId[] = ['lenh-mua-ncc', 'don-dat-hang', 'theo-doi-mua-hang', 'vat-tu-can-ve', 'nhan-vuot', 'lich-su-mua-hang', 'nha-cung-cap']
const isTabId = (v: string | null): v is TabId => !!v && (TAB_VALUES as string[]).includes(v)

// Gói 3 rà giao diện (11/12/2026): khung dùng AppShell chung; 7 mục chia 3 nhóm (thứ tự mục giữ nguyên như cũ).
export default function PurchasingApp({ onBack }: Props) {
  const { user } = useAuth()
  // 01/12/2026: Giám đốc thuần chỉ xem - ẩn nút ghi ở Lệnh mua, Đơn đặt hàng, Theo dõi, Nhà cung cấp.
  const canWrite = canWritePurchasing(user)
  // `p` trong query string - cho NotificationCenter mở đúng tab (vd PURCHASE_PROPOSAL_CREATED trỏ
  // tới module 'purchasing' + page 'lenh-mua-ncc', xem notification-types.ts bên BE) - cùng cơ chế
  // ProductionPlanApp/MfgApp/BossApp đã làm (mục 6.2/12/12.5.B/16 changelog notification).
  const [urlTab, setUrlTab] = useUrlState('p')
  const [tab, setTabState] = useState<TabId>(() => (isTabId(urlTab) ? urlTab : 'lenh-mua-ncc'))

  // Badge "việc chờ tôi" (changelog notification 2026-09-25 mục 6.3/27).
  const { counts: workQueue } = useWorkQueue()
  const groups: ShellNavGroup[] = [
    {
      key: 'mua', label: 'Mua hàng',
      items: [
        { id: 'lenh-mua-ncc',      label: 'Lệnh mua vật tư',   icon: <ClipboardList size={16} />, badge: workQueue.purchaserPending },
        // Gộp nhiều lệnh vào 1 đơn đặt hàng NCC, in phiếu, thay phiếu (2026-11-04, Đợt 5c).
        { id: 'don-dat-hang',      label: 'Đơn đặt hàng',      icon: <FileStack size={16} /> },
        { id: 'theo-doi-mua-hang', label: 'Theo dõi mua hàng', icon: <Truck size={16} /> },
      ],
    },
    {
      key: 'hang-ve', label: 'Hàng về',
      items: [
        // Phần A – Đợt 4
        { id: 'vat-tu-can-ve',     label: 'Vật tư cần về',     icon: <PackageCheck size={16} />, badge: workQueue.materialsDueNow },
        // Đợt 5e (bản v8 4.12): thống kê các lần Kho nhận vượt đơn đặt hàng.
        { id: 'nhan-vuot',         label: 'Nhận vượt',         icon: <PackagePlus size={16} /> },
        { id: 'lich-su-mua-hang',  label: 'Lịch sử đã mua',    icon: <History size={16} /> },
      ],
    },
    {
      key: 'danh-muc', label: 'Danh mục',
      items: [
        { id: 'nha-cung-cap',      label: 'Nhà cung cấp',      icon: <Building2 size={16} /> },
      ],
    },
  ]

  const setTab = (id: TabId) => { setTabState(id); setUrlTab(id) }
  // Điều hướng TỪ BÊN NGOÀI (NotificationCenter gọi router.push('/?m=purchasing&p=...')).
  useEffect(() => {
    if (isTabId(urlTab) && urlTab !== tab) setTabState(urlTab)
  }, [urlTab])

  return (
    <AppShell
      module="purchasing"
      moduleIcon={<ShoppingCart size={18} />}
      groups={groups}
      activeId={tab}
      onSelect={id => { if (isTabId(id)) setTab(id) }}
      onBack={onBack}
      roleLabel="Mua hàng"
    >
      {tab === 'lenh-mua-ncc'      && <LenhMuaNCCPage />}
      {tab === 'don-dat-hang'      && <DonDatHangPage />}
      {tab === 'theo-doi-mua-hang' && <TheoDoiMuaHangPage />}
      {tab === 'vat-tu-can-ve'     && <VatTuCanVePage />}
      {tab === 'nhan-vuot'         && <NhanVuotPage />}
      {tab === 'lich-su-mua-hang'  && <LichSuMuaHangPage />}
      {tab === 'nha-cung-cap'      && <SuppliersPage purchasingView readOnly={!canWrite} />}
    </AppShell>
  )
}
