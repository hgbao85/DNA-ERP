'use client'
import { useEffect, useState } from 'react'
import { Scissors, LayoutDashboard, Users, History, Database, Bell, Settings, Briefcase, Activity, Warehouse, Image as ImageIcon, Package, Wrench, Ruler, BookOpen, Boxes, QrCode, PencilLine, ArrowUpRight, ShoppingBag, ClipboardCheck } from 'lucide-react'
import { useUrlState } from '../../../hooks/useUrlState'
import { useWorkQueue } from '../../../context/WorkQueueContext'
import AppShell, { type ShellNavGroup } from '../../../components/shell/AppShell'
import { ADMIN_DELEGATE_MODULES } from '../../../components/moduleSelectorAccess'
import DashboardPage from './DashboardPage'
import UsersPage from './UsersPage'
import AuditLogPage from './AuditLogPage'
import MasterDataPage from './MasterDataPage'
import BusinessDataPage from './BusinessDataPage'
import AttachmentsPage from './AttachmentsPage'
import NotificationsPage from './NotificationsPage'
import SystemConfigPage from './SystemConfigPage'
import SystemStatusPage from './SystemStatusPage'
import MfgWarehousesPage from '../Manufacturing/MfgWarehousesPage'
import AdminOpeningSection from '../InboundWarehouse/viTriKho/AdminOpeningSection'
import KhoPhoiPage from '../Phoi/KhoPhoiPage'
import OfficeSuppliesAdminPage from './OfficeSuppliesAdminPage'
import PhoiSkuAdminPage from './PhoiSkuAdminPage'
import SkuQuotaAdminPage from './SkuQuotaAdminPage'
import AdminGuidePage from './AdminGuidePage'
import QlsxSetup from '../Floor/QlsxSetup'
import StatsEntryPage from '../StatsEntry/StatsEntryPage'
import CutImportPage from '../CutImport/CutImportPage'
import { useCutImportStatus } from '../CutImport/useCutImportStatus'
import { runGuarded } from '../../../utils/leaveGuard'
import LoadingState from '../../../components/LoadingState'

type AdminPage = 'dashboard' | 'users' | 'warehouses' | 'ton-doan-phoi' | 'may-tem-qr' | 'nhap-san-luong' | 'nhap-bang-cat' | 'office-supplies' | 'phoi-sku' | 'sku-quota' | 'audit-log' | 'master-data' | 'business-data' | 'attachments' | 'notifications' | 'system-config' | 'system-status' | 'guide'

const ADMIN_PAGE_VALUES: AdminPage[] = ['dashboard', 'users', 'warehouses', 'ton-doan-phoi', 'may-tem-qr', 'nhap-san-luong', 'nhap-bang-cat', 'office-supplies', 'phoi-sku', 'sku-quota', 'audit-log', 'master-data', 'business-data', 'attachments', 'notifications', 'system-config', 'system-status', 'guide']
const isAdminPage = (v: string | null): v is AdminPage => !!v && (ADMIN_PAGE_VALUES as string[]).includes(v)

const ICON = 18

// Lấy đúng danh sách phân hệ Admin được mở (ADMIN_DELEGATE_MODULES) - thêm phân hệ mới thì TS bắt khai nhãn ở đây.
const DELEGATE_META: Record<(typeof ADMIN_DELEGATE_MODULES)[number], { label: string; icon: React.ReactNode }> = {
  sales: { label: 'Bán hàng', icon: <ShoppingBag size={ICON} /> },
  production_plan: { label: 'Kế hoạch sản xuất', icon: <ClipboardCheck size={ICON} /> },
}
const DELEGATE_MODULES = ADMIN_DELEGATE_MODULES.map(id => ({ id, ...DELEGATE_META[id] }))

// 11/12/2026 (H-05): chia 5 nhóm có tiêu đề, GIỮ nguyên thứ tự + nhãn 17 mục cũ.
// 22/12/2026: thêm nhóm "Làm thay nghiệp vụ" (mở Kinh doanh / Kế hoạch SX) ngay sau "Sửa dữ liệu" - chỉ khi có onOpenModule.
// Nhãn mục giữ nguyên; "Văn phòng phẩm" đổi biểu tượng sang kẹp giấy để khỏi trùng bút với "Nhập sản lượng".
function buildGroups(badgeById: Partial<Record<AdminPage, number>>, withDelegate: boolean, withCutImport: boolean): ShellNavGroup[] {
  const it = (id: AdminPage, label: string, icon: React.ReactNode) => ({ id, label, icon, badge: badgeById[id] })
  return [
    { key: 'dieu-hanh', label: 'Điều hành', items: [
      it('dashboard', 'Tổng quan', <LayoutDashboard size={ICON} />),
      it('users', 'Người dùng & Phân quyền', <Users size={ICON} />),
    ] },
    { key: 'kho-xuong', label: 'Kho & xưởng', items: [
      it('warehouses', 'Quản lý kho', <Warehouse size={ICON} />),
      it('ton-doan-phoi', 'Tồn đoạn kho Phôi', <Boxes size={ICON} />),
      // 21/11/2026: Admin cũng thêm / đổi mã / tắt máy ở xưởng (cùng màn "Máy & tem QR" của QLSX).
      it('may-tem-qr', 'Máy & tem QR', <QrCode size={ICON} />),
      // 09/12/2026: Admin nhập số thay công nhân ở mọi tổ (BE cho Admin mọi tổ, không cần gán tổ).
      it('nhap-san-luong', 'Nhập sản lượng', <PencilLine size={ICON} />),
      ...(withCutImport ? [it('nhap-bang-cat', 'Nhập bảng cắt', <Scissors size={ICON} />)] : []),
      it('office-supplies', 'Văn phòng phẩm', <Package size={ICON} />),
    ] },
    { key: 'sua-du-lieu', label: 'Sửa dữ liệu', items: [
      it('phoi-sku', 'Sửa SKU đợt Phôi', <Wrench size={ICON} />),
      it('sku-quota', 'Sửa định mức SKU', <Ruler size={ICON} />),
    ] },
    ...(withDelegate ? [{ key: 'lam-thay', label: 'Làm thay nghiệp vụ', items: DELEGATE_MODULES.map(m => ({
      id: `mod:${m.id}`, label: m.label, icon: m.icon, title: `Mở phân hệ ${m.label} để làm thay`,
      trailing: <ArrowUpRight size={14} color="var(--text3)" aria-hidden />,
    })) }] : []),
    { key: 'du-lieu', label: 'Dữ liệu & danh mục', items: [
      it('audit-log', 'Nhật ký hoạt động', <History size={ICON} />),
      it('master-data', 'Danh mục hệ thống', <Database size={ICON} />),
      it('business-data', 'Module nghiệp vụ', <Briefcase size={ICON} />),
      it('attachments', 'Quản lý tệp đính kèm', <ImageIcon size={ICON} />),
    ] },
    { key: 'he-thong', label: 'Hệ thống', items: [
      it('notifications', 'Thông báo', <Bell size={ICON} />),
      it('system-config', 'Cấu hình hệ thống', <Settings size={ICON} />),
      it('system-status', 'Tình trạng hệ thống', <Activity size={ICON} />),
      // Hướng dẫn riêng của Admin (2026-10-12) - tách khỏi /guide công khai, xem AdminGuidePage.tsx.
      it('guide', 'Hướng dẫn quản trị', <BookOpen size={ICON} />),
    ] },
  ]
}

interface Props {
  /** Mở phân hệ khác để làm thay (Kinh doanh / Kế hoạch SX); không truyền thì ẩn nhóm "Làm thay nghiệp vụ". */
  onOpenModule?: (mod: string) => void
}

export default function AdminApp({ onOpenModule }: Props) {
  // Số đỏ "Module nghiệp vụ" = số phương án cắt sắt cần xử lý tay (tab Cắt sắt).
  const { counts: workQueue } = useWorkQueue()
  const cutImport = useCutImportStatus()
  const groups = buildGroups({ 'business-data': workQueue.adminCuttingNeedsAction, 'nhap-bang-cat': cutImport.badge }, !!onOpenModule, cutImport.show)
  // `p` trong query string - cho NotificationCenter mở đúng tab (xem changelog notification
  // 2026-09-25 mục 6.2/12) - cùng cơ chế ProductionPlanApp/MfgApp đã làm.
  const [urlPage, setUrlPage] = useUrlState('p')
  const [page, setPageState] = useState<AdminPage>(() => (isAdminPage(urlPage) ? urlPage : 'dashboard'))
  const setPage = (id: AdminPage) => { setPageState(id); setUrlPage(id) }
  useEffect(() => {
    if (isAdminPage(urlPage) && urlPage !== page) setPageState(urlPage)
  }, [urlPage])

  // Link ?p=nhap-bang-cat: chờ BE trả công tắc; không được nhập thì về Tổng quan.
  const shownPage: AdminPage = page === 'nhap-bang-cat' && cutImport.ready && !cutImport.show ? 'dashboard' : page

  const content = (
    <>
      {shownPage === 'nhap-bang-cat' && (cutImport.show ? <CutImportPage onOpenStock={() => setPage('ton-doan-phoi')} /> : <LoadingState />)}
      {shownPage === 'dashboard' && <DashboardPage onViewAuditLog={() => setPage('audit-log')} />}
      {page === 'users'          && <UsersPage />}
      {page === 'warehouses'     && <><MfgWarehousesPage /><AdminOpeningSection /></>}
      {page === 'ton-doan-phoi'  && <KhoPhoiPage canStocktake allPhoiWarehouses />}
      {page === 'may-tem-qr'     && <QlsxSetup section="machines" />}
      {page === 'nhap-san-luong' && <StatsEntryPage />}
      {page === 'office-supplies' && <OfficeSuppliesAdminPage />}
      {page === 'phoi-sku'       && <PhoiSkuAdminPage />}
      {page === 'sku-quota'      && <SkuQuotaAdminPage />}
      {page === 'audit-log'      && <AuditLogPage />}
      {page === 'master-data'    && <MasterDataPage />}
      {page === 'business-data'  && <BusinessDataPage />}
      {page === 'attachments'    && <AttachmentsPage />}
      {page === 'notifications'  && <NotificationsPage />}
      {page === 'system-config'  && <SystemConfigPage />}
      {page === 'system-status'  && <SystemStatusPage />}
      {page === 'guide'          && <AdminGuidePage />}
    </>
  )

  return (
    <AppShell
      module="admin"
      moduleIcon={<Settings size={20} />}
      groups={groups}
      activeId={shownPage}
      onSelect={id => {
        const go = () => { if (id.startsWith('mod:')) onOpenModule?.(id.slice(4)); else setPage(id as AdminPage) }
        if (id === page) go(); else runGuarded(go)
      }}
      roleLabel="Quản trị viên"
      maxWidth="none"
    >
      {content}
    </AppShell>
  )
}
