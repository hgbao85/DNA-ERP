import { useEffect, useState, useRef, type ReactNode } from 'react'
import { LayoutDashboard, Package, CalendarClock, ClipboardList, Warehouse, FilePlus, Layers, PackageCheck, AlertTriangle, PackageOpen, ClipboardCheck } from 'lucide-react'
import { useAuth } from '../../../context/AuthContext'
import { canWritePlanning } from '../../../utils/writeAccess'
import { useFetch } from '../../../hooks/useFetch'
import { useUrlState } from '../../../hooks/useUrlState'
import { useWorkQueue } from '../../../context/WorkQueueContext'
import { getCuttingBatchSolves } from '../../../services/cutting-batch-api'
import { getCuttingRecheckPending } from '../../../services/production-invoices-api'
import AppShell, { type ShellNavGroup } from '../../../components/shell/AppShell'
import VatTuDashboardPage from './VatTuDashboardPage'
import MfgWarehousesPage from '../Manufacturing/MfgWarehousesPage'
import SKUReviewPage from './SKUReviewPage'
import SKUListPage from './SKUListPage'
import ThongKePagePlan from '../Manufacturing/ThongKePagePlan'
import LenhSXPage from './LenhSXPage'
import GomDotCatPage from './GomDotCatPage'
import VatTuCanVePage from '../MaterialsDue/VatTuCanVePage'
import SoBaoVuotDoanPage from '../Manufacturing/SoBaoVuotDoanPage'
import HangSkuHuyPage from './HangSkuHuyPage'

type Page = 'planforms' | 'duyet-sku' | 'vattu' | 'thongke' | 'lenh-sx' | 'gom-cat' | 'warehouses' | 'vat-tu-can-ve' | 'so-bao-vuot-doan' | 'hang-sku-huy'

const PAGE_VALUES: Page[] = ['planforms', 'duyet-sku', 'vattu', 'thongke', 'lenh-sx', 'gom-cat', 'warehouses', 'vat-tu-can-ve', 'so-bao-vuot-doan', 'hang-sku-huy']
const isPage = (v: string | null): v is Page => !!v && (PAGE_VALUES as string[]).includes(v)

interface Props { onBack?: () => void; backLabel?: string; topSlot?: ReactNode }

export default function ProductionPlanApp({ onBack, backLabel, topSlot }: Props) {
  const { user, isBoss } = useAuth()
  // 01/12/2026: Giám đốc thuần chỉ xem Danh sách SKU và Tối ưu cắt sắt; Giám đốc kiêm KHSX giữ quyền KHSX.
  const canPlan = canWritePlanning(user)
  // 22/12/2026: Admin làm thay KHSX (vào từ Quản trị) vẫn ghi được nhưng KHÔNG phải người nhận việc - không hiện số đỏ.
  const isAdminActing = user?.role === 'ADMIN'
  // `p` trong query string - cho phép NotificationCenter mở đúng tab (vd thông báo cắt sắt trỏ
  // tới 'lenh-sx') qua router.push('/?m=production_plan&p=lenh-sx'), xem changelog notification
  // 2026-09-25 mục 6.2 + NotificationCenter.tsx. Đọc 1 lần lúc khởi tạo state cho giá trị đầu, rồi
  // đồng bộ 2 chiều qua setActivePage/effect bên dưới - y hệt cách app/page.tsx làm với `m`.
  const [urlPage, setUrlPage] = useUrlState('p')
  const [activePage, setActivePageState] = useState<Page>(() => (isPage(urlPage) ? urlPage : 'thongke'))
  const setActivePage = (page: Page) => { setActivePageState(page); setUrlPage(page) }
  useEffect(() => {
    if (isPage(urlPage) && urlPage !== activePage) setActivePageState(urlPage)
  }, [urlPage])
  // Gói 1 đổi cách làm (Quản lý 08/12/2026): QLSX tính, KHSX tạo lệnh - số đỏ của KHSX = phương án QLSX tính xong, dùng được,
  // chờ tạo lệnh. (Số đỏ gợi ý gộp + lệnh đổi xưởng chờ kiểm đã chuyển sang menu QLSX.) Giám đốc thuần chỉ xem - không tải.
  const { data: batchSolves, refetch: refetchSolves } = useFetch(() => (canPlan && !isAdminActing ? getCuttingBatchSolves() : Promise.resolve([])), [canPlan, isAdminActing])
  // Luồng mới 08/12/2026: lệnh đổi xưởng - KHSX bấm "Đã kiểm" phương án cắt (cộng vào số đỏ Tối ưu cắt sắt).
  // Admin làm thay vẫn phải TẢI danh sách này (khung "Đã kiểm" ở Tối ưu cắt sắt dùng nó) - chỉ không cộng vào số đỏ (QA review 22/12).
  const { data: recheckPending, refetch: refetchRecheck } = useFetch(() => (canPlan ? getCuttingRecheckPending() : Promise.resolve([])), [canPlan])
  const batchCount = !canPlan || isAdminActing ? 0 : (batchSolves ?? []).filter((s) => s.invoiceReadiness?.ready === true).length + (recheckPending?.length ?? 0)
  // Mỗi lần CHUYỂN sang màn đó / rời màn thì tải lại số đỏ (tạo lệnh, trả lại xong thì số phải giảm).
  const prevPageRef = useRef(activePage)
  useEffect(() => {
    if ((activePage === 'gom-cat') !== (prevPageRef.current === 'gom-cat')) refetchSolves()
    // Vào Tối ưu cắt sắt (chuyển trang trong app, không tải lại) thì lấy lại cờ kiểm lại: lệnh vừa đổi xưởng phải hiện ngay.
    if (activePage === 'gom-cat' && prevPageRef.current !== 'gom-cat') refetchRecheck()
    prevPageRef.current = activePage
  }, [activePage, refetchSolves, refetchRecheck])

  // Badge "việc chờ tôi" (changelog notification 2026-09-25 mục 6.3/27) - 'duyet-sku' = định mức
  // chờ KHSX review; 'lenh-sx' đổi khoá theo ĐÚNG role hiện đang xem (Boss ghé qua trang này vẫn
  // thấy PI WAITING_BOSS, khác KHSX thấy PI REJECTED cần sửa gửi lại - mirror đúng nhánh isBoss đã
  // có sẵn ở label dòng dưới).
  const { counts: workQueueRaw } = useWorkQueue()
  const workQueue = isAdminActing ? ({} as typeof workQueueRaw) : workQueueRaw

  // Nhóm menu (rà giao diện 11/12/2026, B-07): giữ nguyên thứ tự + nhãn từng mục, chỉ thêm tiêu đề nhóm.
  const item = (id: Page, label: string, icon: React.ReactNode, badge?: number) => ({ id, label, icon, badge })
  const groups: ShellNavGroup[] = [
    { key: 'san-xuat', label: 'Sản xuất', items: [
      item('thongke', 'Tổng hợp lệnh SX', <CalendarClock size={16} />),
      item('planforms', 'Danh sách SKU', <LayoutDashboard size={16} />),
      item('duyet-sku', 'Duyệt SKU', <FilePlus size={16} />, workQueue.khsxSkuReview),
      item('lenh-sx', isBoss ? 'Duyệt lệnh SX' : 'Lệnh sản xuất mới', <ClipboardList size={16} />, isBoss ? workQueue.bossProductionApproval : workQueue.khsxProductionRejected),
      item('gom-cat', 'Tối ưu cắt sắt', <Layers size={16} />, batchCount),
    ] },
    { key: 'vat-tu-kho', label: 'Vật tư & kho', items: [
      item('vattu', 'Tổng hợp vật tư', <Package size={16} />),
      item('warehouses', 'Tổng hợp kho', <Warehouse size={16} />),
      // Phần A – Đợt 4: chỉ xem, KHÔNG badge (Sếp 05/11).
      item('vat-tu-can-ve', 'Vật tư cần về', <PackageCheck size={16} />),
    ] },
    { key: 'theo-doi', label: 'Theo dõi', items: [
      // Tồn đoạn theo lệnh - nghiệp vụ 14/11: KHSX xem sổ báo vượt (QLSX mới đóng dòng).
      item('so-bao-vuot-doan', 'Sổ báo vượt đoạn', <AlertTriangle size={16} />),
      // Huỷ lệnh đợt 2 - Q5/Q6 (24/11/2026): chuyển hàng đã đóng gói / khung đã đan của SKU đã huỷ sang SKU khác.
      item('hang-sku-huy', 'Hàng SKU đã huỷ', <PackageOpen size={16} />),
    ] },
  ]

  const content = (
    <>
      {activePage === 'thongke'    && <ThongKePagePlan />}
      {activePage === 'planforms'  && <SKUListPage readOnly={!canPlan} />}
      {activePage === 'duyet-sku'  && <SKUReviewPage />}
      {activePage === 'vattu'      && <VatTuDashboardPage />}
      {activePage === 'lenh-sx'    && <LenhSXPage />}
      {activePage === 'gom-cat'    && <GomDotCatPage mode={canPlan ? 'khsx' : 'view'} onDone={() => setActivePage('lenh-sx')} onRecheckChanged={refetchRecheck} recheck={Array.isArray(recheckPending) ? recheckPending : null} />}
      {activePage === 'warehouses' && <MfgWarehousesPage />}
      {activePage === 'vat-tu-can-ve' && <VatTuCanVePage />}
      {activePage === 'so-bao-vuot-doan' && <SoBaoVuotDoanPage canResolve={false} />}
      {activePage === 'hang-sku-huy' && <HangSkuHuyPage />}
    </>
  )

  return (
    <AppShell
      module="production_plan"
      moduleIcon={<ClipboardCheck size={18} />}
      groups={groups}
      activeId={activePage}
      onSelect={(id) => setActivePage(id as Page)}
      onBack={onBack}
      backLabel={backLabel}
      topSlot={topSlot}
      roleLabel={isAdminActing ? 'Quản trị viên (làm thay)' : 'Kế hoạch SX'}
    >
      {content}
    </AppShell>
  )
}
