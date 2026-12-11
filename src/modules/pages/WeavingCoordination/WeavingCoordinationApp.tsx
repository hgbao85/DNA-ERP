'use client'
import { ClipboardList, MapPin } from 'lucide-react'
import { useAuth } from '../../../context/AuthContext'
import { useUrlState } from '../../../hooks/useUrlState'
import { useDieuPhoiDanEnabled } from '../../../hooks/useDieuPhoiDanEnabled'
import AppShell, { type ShellNavGroup } from '../../../components/shell/AppShell'
import LoadingState from '../../../components/LoadingState'
import WeavingPointsPage from '../Admin/masterData/WeavingPointsPage'
import TheoDoiDiemDanPage from './TheoDoiDiemDanPage'

interface Props { onBack?: () => void }

type Tab = 'theo-doi' | 'diem-dan'
const GROUPS: ShellNavGroup[] = [
  {
    key: 'main',
    items: [
      { id: 'theo-doi', label: 'Theo dõi điểm đan', icon: <ClipboardList size={18} /> },
      { id: 'diem-dan', label: 'Điểm đan', icon: <MapPin size={18} /> },
    ],
  },
]

/**
 * Phân hệ "Điều phối đan" (25/11/2026, docs THIET-KE-DIEU-PHOI-DAN) - tài khoản văn phòng (vai BE WEAVING_COORDINATOR) theo dõi các
 * điểm đan gia công bên ngoài: bảng đã gửi / đã trả / còn giữ / hạn trả + ghi chú, lời hẹn trả (Đ1, Đ2) và danh sách điểm đan (Đ3,
 * chỉ tài khoản này + Admin sửa). Không xuất / nhập kho. Chỉ hiện khi BE bật DIEU_PHOI_DAN_ENABLED; tắt thì báo chưa mở.
 * Mục menu ở query `p`; thông báo nhắc hẹn trỏ `p=theo-doi&point=<id điểm đan>`.
 * 11/12/2026: dùng khung AppShell chung (trước đây là thanh trên riêng).
 */
export default function WeavingCoordinationApp({ onBack }: Props) {
  const { user } = useAuth()
  const enabled = useDieuPhoiDanEnabled()
  const [urlTab, setUrlTab] = useUrlState('p')
  const tab: Tab = urlTab === 'diem-dan' ? 'diem-dan' : 'theo-doi'
  const canWrite = !!user?.isWeavingCoordinator || user?.role === 'ADMIN'

  return (
    <AppShell
      module="weaving_coordination"
      moduleIcon={<ClipboardList size={20} />}
      // Chưa bật tính năng: không hiện mục menu (như thanh tab cũ), chỉ hiện câu báo ở nội dung.
      groups={enabled === true ? GROUPS : []}
      activeId={tab}
      onSelect={id => setUrlTab(id === 'theo-doi' ? null : id)}
      onBack={onBack}
      roleLabel={user?.role === 'ADMIN' ? 'Quản trị viên' : 'Điều phối đan'}
    >
      {enabled === null && <LoadingState />}
      {enabled === false && (
        <div style={{ padding: 48, textAlign: 'center', color: 'var(--text3)', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, fontSize: 14 }}>
          Tính năng Điều phối đan chưa được bật. Liên hệ Admin.
        </div>
      )}
      {enabled === true && tab === 'theo-doi' && <TheoDoiDiemDanPage canWrite={canWrite} />}
      {enabled === true && tab === 'diem-dan' && <WeavingPointsPage readOnly={!canWrite} />}
    </AppShell>
  )
}
