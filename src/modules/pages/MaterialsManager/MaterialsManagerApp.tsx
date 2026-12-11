import { Package, BookOpen } from 'lucide-react'
import { useUrlState } from '../../../hooks/useUrlState'
import AppShell, { type ShellNavGroup } from '../../../components/shell/AppShell'
import MaterialsPage from '../Admin/masterData/MaterialsPage'
import EmbeddedGuide from '../Guide/EmbeddedGuide'
import { materialsGroup } from '../Guide/content/materials'

interface Props { onBack?: () => void }

type Tab = 'materials' | 'guide'
const GROUPS: ShellNavGroup[] = [
  {
    key: 'main',
    items: [
      { id: 'materials', label: 'Vật tư', icon: <Package size={18} /> },
      // Hướng dẫn riêng của vai trò này (2026-10-12, theo yêu cầu) - tách khỏi trang /guide công khai,
      // cùng cách làm với mục "Hướng dẫn quản trị" của Admin (xem Guide/EmbeddedGuide.tsx).
      { id: 'guide', label: 'Hướng dẫn', icon: <BookOpen size={18} /> },
    ],
  },
]
const guideLinkFor = (id: string) => `/?m=materials_manager&p=guide&a=${id}`

// Phân hệ "Quản lý vật tư" (2026-09-28) - tài khoản chuyên biệt chỉ có 1 màn nghiệp vụ: danh mục Vật
// tư (tái dùng nguyên MaterialsPage.tsx của Admin > Danh mục hệ thống, KHÔNG viết lại). Role này chỉ
// được cấp đúng 1 quyền nên menu chỉ 2 mục: Vật tư và Hướng dẫn. Mục lưu ở query `p` để F5 không mất chỗ.
// 11/12/2026: dùng khung AppShell chung (trước đây là thanh trên riêng).
export default function MaterialsManagerApp({ onBack }: Props) {
  const [urlTab, setUrlTab] = useUrlState('p')
  const tab: Tab = urlTab === 'guide' ? 'guide' : 'materials'

  return (
    <AppShell
      module="materials_manager"
      moduleIcon={<Package size={20} />}
      groups={GROUPS}
      activeId={tab}
      onSelect={id => setUrlTab(id === 'materials' ? null : id)}
      onBack={onBack}
      roleLabel="Quản lý vật tư"
    >
      {tab === 'materials' && <MaterialsPage />}
      {tab === 'guide' && (
        <EmbeddedGuide
          group={materialsGroup}
          title="Hướng dẫn quản lý vật tư"
          note="Phần này chỉ tài khoản Quản lý vật tư xem được."
          linkFor={guideLinkFor}
          tocMinWidth={1400}
        />
      )}
    </AppShell>
  )
}
