import { useEffect, useRef, useState } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { menuQuery } from '../../../utils/menuQuery'
import FloorStoppedBanner from '../../../components/FloorStoppedBanner'
import { QrCode, ClipboardList, Settings, Grid, Package, Boxes, Warehouse, ClipboardCheck, Box, CalendarClock, Wrench, Flame, SprayCan, Check, Frame, Layers, Play, Ruler, AlertTriangle, Eye, Scissors, CalendarDays, ArrowLeftRight, PencilLine, Factory, Axe, BarChart3 } from 'lucide-react'
import { useAuth } from '../../../context/AuthContext'
import { useUrlState } from '../../../hooks/useUrlState'
import { useWorkQueue } from '../../../context/WorkQueueContext'
import AppShell, { type ShellNavGroup } from '../../../components/shell/AppShell'
import LenhSXPage from '../ProductionPlan/LenhSXPage'
import SpecSteelPage from './SpecSteelPage'
import SpecDetailQuotaPage from './SpecDetailQuotaPage'
import MaterialYieldRecipesPage from '../Admin/masterData/MaterialYieldRecipesPage'
import MfgWarehousesPage from './MfgWarehousesPage'
import MfgAllMaterialsPage from './MfgAllMaterialsPage'
import WeavingPointsPage from '../Admin/masterData/WeavingPointsPage'
import ThongKePagePlan from './ThongKePagePlan'
import LenhSanXuatPhoi from '../Phoi/LenhSanXuatPhoi'
import HuongDanCatPage from '../Phoi/HuongDanCatPage'
import KhoPhoiPage from '../Phoi/KhoPhoiPage'
import SoBaoVuotDoanPage from './SoBaoVuotDoanPage'
import SatSkuHuyPage from './SatSkuHuyPage'
import GomDotCatPage from '../ProductionPlan/GomDotCatPage'
import { useFetch } from '../../../hooks/useFetch'
import { getCuttingBatchSuggestions } from '../../../services/cutting-batch-api'
import QlsxTeamViewsPage from './QlsxTeamViewsPage'
import XacNhanNhanSatPage from '../Phoi/XacNhanNhanSatPage'
import LenhSanXuatHan from '../Han/LenhSanXuatHan'
import KhungHanPage from '../Han/KhungHanPage'
import LenhSanXuatSon from '../Son/LenhSanXuatSon'
import ManhChoDanPage from '../Son/ManhChoDanPage'
import PhoiDinhMucManhPage from './PhoiDinhMucManhPage'
import SKUListPage from '../ProductionPlan/SKUListPage'
import KcsPhoiPage from '../Kcs/KcsPhoiPage'
import KcsHanPage from '../Kcs/KcsHanPage'
import KcsSonPage from '../Kcs/KcsSonPage'
import KcsGoPage from '../Kcs/KcsGoPage'
import QlsxFloorPage from '../Floor/QlsxFloorPage'
import QlsxKcsPhoiStats from '../Floor/QlsxKcsPhoiStats'
import StageDailyPage from '../Floor/StageDailyPage'
import PieceSyncView from './PieceSyncView'
import StatsEntryPage from '../StatsEntry/StatsEntryPage'
import { canUseStatsEntry } from '../StatsEntry/statsEntryModel'
import CutImportPage from '../CutImport/CutImportPage'
import { useCutImportStatus } from '../CutImport/useCutImportStatus'
import { runGuarded } from '../../../utils/leaveGuard'
import { loadCutSources } from '../ProductionPlan/useCutSources'
import { floorTabForUrl, qlsxTabForUrl, teamViewForUrl } from '../Floor/qlsxUi'
import { pickAllowedTab } from './pickAllowedTab'

// ── Module-level constants (không tạo lại mỗi render) ───────────────────────

type TabId =
  | 'lenh-sx' | 'ke-hoach' | 'phoi-xac-nhan-nhan-sat' | 'phoi-lenh-sx' | 'phoi-huong-dan-cat' | 'phoi-dinh-muc-manh' | 'phoi-kho-phoi'
  | 'han-khung-han' | 'son-manh-cho-dan'
  | 'weaving-points' | 'sku-list'
  | 'materials' | 'warehouses' | 'setup'
  | 'kcs-phoi' | 'kcs-han' | 'kcs-son' | 'kcs-go' | 'loi-kcs-phoi'
  | 'san-luong-xuong' | 'so-bao-vuot-doan' | 'xem-cac-to' | 'sat-sku-huy' | 'tien-do-theo-ngay' | 'dong-bo-phoi-han' | 'nhap-san-luong'
  | 'toi-uu-cat-sat' | 'nhap-bang-cat'

const TAB_VALUES: TabId[] = [
  'lenh-sx', 'ke-hoach', 'phoi-xac-nhan-nhan-sat', 'phoi-lenh-sx', 'phoi-huong-dan-cat', 'phoi-dinh-muc-manh', 'phoi-kho-phoi',
  'han-khung-han', 'son-manh-cho-dan',
  'weaving-points', 'sku-list',
  'materials', 'warehouses', 'setup',
  'kcs-phoi', 'kcs-han', 'kcs-son', 'kcs-go', 'loi-kcs-phoi', 'san-luong-xuong', 'so-bao-vuot-doan', 'xem-cac-to', 'sat-sku-huy', 'tien-do-theo-ngay',
  'dong-bo-phoi-han', 'nhap-san-luong', 'toi-uu-cat-sat', 'nhap-bang-cat',
]
const isTabId = (v: string | null): v is TabId => !!v && (TAB_VALUES as string[]).includes(v)

// 'catalog' của SPEC_ACCESSORY gộp chung Sơn + Phụ kiện + Bao bì (tab bên trong SpecAccessoryCatalogPage).
type SetupSubTab = 'vat-tu' | 'dinh-muc' | 'catalog'

const SPEC_ROLES = ['SPEC_STEEL', 'SPEC_ACCESSORY'] as const

const MFG_ROLE_LABELS: Record<string, string> = {
  PRODUCTION_MANAGER: 'Quản lý SX',
  PHOI: 'Thống kê Phôi',
  HAN: 'Bộ phận Hàn',
  SON: 'Bộ phận Sơn',
  KCS: 'KCS — Kiểm tra chất lượng',
  SPEC_STEEL: 'NV Định mức mảnh',
  SPEC_ACCESSORY: 'NV Định mức chi tiết',
}

const SPEC_SETUP_ITEMS: Record<string, { id: SetupSubTab; label: string; icon: 'clipboard' | 'grid' | 'box' }[]> = {
  // "Định mức mảnh" gồm cả 5 nhóm vật tư (Sắt/Dây/Đinh/Tán rút/Nút nhựa) — 1 account Sắt nhập
  // chung, gửi duyệt 1 lần (xem SpecSteelPage.tsx).
  SPEC_STEEL: [
    { id: 'dinh-muc', label: 'Định mức mảnh', icon: 'grid' },
    { id: 'catalog', label: 'Tổng hợp vật tư', icon: 'box' },
    // Định mức "vật tư thành phẩm" (vd thanh nhôm → chân nhôm, 2026-10-01) - CRUD
    // MaterialYieldRecipe, dùng chung AdminEntityPage với Admin > Danh mục hệ thống, cấp thêm cho
    // NV Định mức mảnh tự quản lý (không cần qua Admin) - xem role-permissions.constant.ts (BE).
    { id: 'vat-tu', label: 'Định mức vật tư thành phẩm', icon: 'clipboard' },
  ],
  // "Định mức chi tiết" gồm cả 3 nhóm vật tư (Sơn/Phụ kiện/Bao bì) — 1 account nhập chung,
  // gửi duyệt 1 lần (xem SpecDetailQuotaPage.tsx), y hệt cách "định mức mảnh" bên trên hoạt động.
  SPEC_ACCESSORY: [
    { id: 'dinh-muc', label: 'Định mức mới', icon: 'clipboard' },
    { id: 'catalog', label: 'Tổng hợp vật tư', icon: 'box' },
  ],
}

const SPEC_ICON = {
  clipboard: <ClipboardCheck size={16} />,
  grid: <Grid size={16} />,
  box: <Box size={16} />,
} as const

// Nhóm menu (rà giao diện 11/12/2026): giữ nguyên thứ tự + nhãn từng mục, chỉ thêm tiêu đề nhóm (menu từ 6 mục trở lên).
// Mục cùng nhóm đứng liền nhau trong thứ tự cũ của từng vai nên không đổi chỗ mục nào.
const NAV_GROUP: Record<string, { key: string; label: string }> = {
  'nhap-san-luong': { key: 'nhap', label: 'Nhập liệu' },
  'nhap-bang-cat': { key: 'nhap', label: 'Nhập liệu' },
  'lenh-sx': { key: 'dieu-hanh', label: 'Điều hành' },
  'ke-hoach': { key: 'dieu-hanh', label: 'Điều hành' },
  'toi-uu-cat-sat': { key: 'dieu-hanh', label: 'Điều hành' },
  'san-luong-xuong': { key: 'xuong', label: 'Theo dõi xưởng' },
  'so-bao-vuot-doan': { key: 'xuong', label: 'Theo dõi xưởng' },
  'xem-cac-to': { key: 'xuong', label: 'Theo dõi xưởng' },
  'tien-do-theo-ngay': { key: 'xuong', label: 'Theo dõi xưởng' },
  'sat-sku-huy': { key: 'xuong', label: 'Theo dõi xưởng' },
  'phoi-lenh-sx': { key: 'xuong', label: 'Theo dõi xưởng' },
  'dong-bo-phoi-han': { key: 'xuong', label: 'Theo dõi xưởng' },
  'loi-kcs-phoi': { key: 'xuong', label: 'Theo dõi xưởng' },
  'phoi-huong-dan-cat': { key: 'to', label: 'Việc của tổ' },
  'phoi-xac-nhan-nhan-sat': { key: 'to', label: 'Việc của tổ' },
  'phoi-dinh-muc-manh': { key: 'to', label: 'Việc của tổ' },
  'phoi-kho-phoi': { key: 'to', label: 'Việc của tổ' },
  'han-khung-han': { key: 'to', label: 'Việc của tổ' },
  'son-manh-cho-dan': { key: 'to', label: 'Việc của tổ' },
  'kcs-phoi': { key: 'kcs', label: 'Chấm KCS' },
  'kcs-han': { key: 'kcs', label: 'Chấm KCS' },
  'kcs-son': { key: 'kcs', label: 'Chấm KCS' },
  'kcs-go': { key: 'kcs', label: 'Chấm KCS' },
  'sku-list': { key: 'kho', label: 'Danh mục & kho' },
  'materials': { key: 'kho', label: 'Danh mục & kho' },
  'warehouses': { key: 'kho', label: 'Danh mục & kho' },
}
const NAV_GROUP_MIN_ITEMS = 6

// ── Component ────────────────────────────────────────────────────────────────

interface MfgAppProps {
  onBack?: () => void // chỉ truyền cho giám đốc (có nhiều phân hệ); prodmgr/thợ bị khóa trong MES
}

export default function MfgApp({ onBack }: MfgAppProps) {
  const { user, logout } = useAuth()

  const canManageBom = user?.mfgRole === 'PRODUCTION_MANAGER' || user?.role === 'BOSS'
  // Tổng giám đốc = BOSS không gắn mfgRole. Thủ kho = WAREHOUSE_STAFF không mfgRole.
  const isDirector = user?.role === 'BOSS' && !user?.mfgRole
  const isWarehouse = user?.role === 'WAREHOUSE_STAFF' && !user?.mfgRole
  const isProdMgr = user?.mfgRole === 'PRODUCTION_MANAGER'
  const isPhoi = user?.mfgRole === 'PHOI'
  const isHan = user?.mfgRole === 'HAN'
  const isSon = user?.mfgRole === 'SON'
  const isKcs = user?.mfgRole === 'KCS'
  const isSpecRole = !!user?.mfgRole && SPEC_ROLES.includes(user.mfgRole as typeof SPEC_ROLES[number])
  const canSeeWarehouses = isDirector || isWarehouse || isProdMgr
  // Gói 2 (08/12/2026): tài khoản có statsStages nhập sản lượng thay công nhân - mục riêng trong phân hệ sẵn có của họ.
  const canStatsEntry = canUseStatsEntry(user)
  // 26/12/2026: "Nhập bảng cắt" - chỉ có khi có xưởng nhập từ tool và tài khoản được nhập.
  const cutImport = useCutImportStatus()

  // Readable if-else chain thay cho ternary lồng 6 cấp
  let initialTab: TabId = 'lenh-sx'
  if (isDirector) initialTab = 'ke-hoach'
  else if (isProdMgr) initialTab = 'ke-hoach'
  else if (isPhoi || isHan || isSon) initialTab = 'phoi-lenh-sx'
  else if (isKcs)                initialTab = 'kcs-phoi'
  else if (isSpecRole) initialTab = 'setup'

  // `p` trong query string - cho NotificationCenter mở đúng tab (vd thông báo cắt sắt trỏ tới
  // module 'production' + page 'lenh-sx', xem notification-types.ts bên BE) - cùng cơ chế
  // ProductionPlanApp đã làm (mục 6.2/12 changelog notification 2026-09-25).
  const [urlTab, setUrlTab] = useUrlState('p')
  // MF1: tin KCS_BATCH_STALE trỏ ?p=kcs-<tổ> (màn của KCS); QLSX không có màn đó nên mở "Sản lượng xưởng" thay vào.
  const wantedUrlTab = qlsxTabForUrl(urlTab, isProdMgr)
  const [rawTab, setTabState] = useState<TabId>(() => (isTabId(wantedUrlTab) ? wantedUrlTab : initialTab))
  // Link tới màn của tổ (vd ?p=han-khung-han) mà QLSX mở: nhảy sang "Xem các tổ" và nhớ tab con cần mở.
  const [teamSub, setTeamSub] = useState(() => (isProdMgr ? teamViewForUrl(urlTab) : null))
  // Link thông báo mở tab con của "Sản lượng xưởng" (?p=giao-nhan-giua-to -> tab "Giao nhận giữa tổ", 24/11/2026).
  const [floorSub, setFloorSub] = useState(() => (isProdMgr ? floorTabForUrl(urlTab) : null))
  const [floorNonce, setFloorNonce] = useState(0)
  const urlEffectRan = useRef(false)
  // Đổi tab (kể cả nhảy tab từ trang con, vd "Xem hướng dẫn cắt"); AppShell tự đóng ngăn kéo menu khi chọn mục.
  const setTab = (id: TabId) => { setTabState(id); setUrlTab(id) }
  // Bấm mục MENU: bỏ tham số của màn trước (view, pi...), chỉ giữ `m` + `p` trong một lần đổi URL (như Giám đốc).
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const selectMenuTab = (id: TabId) => {
    setTabState(id)
    router.replace(`${pathname}?${menuQuery(searchParams.toString(), id)}`, { scroll: false })
  }
  // Điều hướng TỪ BÊN NGOÀI (NotificationCenter gọi router.push('/?m=production&p=...') từ sâu
  // trong cây) - đổi tab theo urlTab khi nó đổi và khác tab hiện tại.
  useEffect(() => {
    if (isProdMgr && teamViewForUrl(urlTab)) setTeamSub(teamViewForUrl(urlTab))
    // Lần đầu đã lấy từ URL ở useState; các lần sau (bấm thông báo khi đang mở màn) dựng lại màn để mở đúng tab + lệnh.
    if (isProdMgr && floorTabForUrl(urlTab) && urlEffectRan.current) { setFloorSub(floorTabForUrl(urlTab)); setFloorNonce((n) => n + 1) }
    urlEffectRan.current = true
    if (isTabId(wantedUrlTab) && wantedUrlTab !== rawTab) setTabState(wantedUrlTab)
    if (wantedUrlTab !== urlTab) setUrlTab(wantedUrlTab) // sửa luôn ?p= trên thanh địa chỉ cho khớp màn đang mở (MF1)
  }, [urlTab])
  // Một state duy nhất cho tất cả SPEC role sub-tabs — mặc định = mục đầu tiên của role
  const [setupSubTab, setSetupSubTab] = useState<SetupSubTab>(
    () => (user?.mfgRole && SPEC_SETUP_ITEMS[user.mfgRole]?.[0]?.id) || 'dinh-muc'
  )
  // Nhảy từ "Lệnh sản xuất" (nút "Xem hướng dẫn cắt" trong CutBatchPanel) sang đúng PI đang mở ở
  // "Hướng dẫn cắt" - 2 tab độc lập nên phải nâng state PI lên đây thay vì giữ trong 1 trong 2 con.
  const [huongDanCatPiId, setHuongDanCatPiId] = useState<string | null>(null)
  const openHuongDanCat = (piId: string) => { setHuongDanCatPiId(piId); setTab('phoi-huong-dan-cat') }

  const roleLabel = user?.mfgRole
    ? (MFG_ROLE_LABELS[user.mfgRole] ?? user.mfgRole)
    : user?.role === 'BOSS' ? 'Giám đốc (xem)' : isWarehouse ? 'Thủ kho' : ''

  const TABS: { id: TabId; label: string; icon: React.ReactNode }[] = [
    // 10/12/2026: "Nhập sản lượng" đứng ĐẦU menu của tài khoản được giao (việc dùng hằng ngày); tab mặc định không đổi.
    ...(canStatsEntry ? [{ id: 'nhap-san-luong' as TabId, label: 'Nhập sản lượng', icon: <PencilLine size={16} /> }] : []),
    ...(cutImport.show ? [{ id: 'nhap-bang-cat' as TabId, label: 'Nhập bảng cắt', icon: <Scissors size={16} /> }] : []),
    // 'pi-list' (PIListPage) đã bị gỡ; màn thay thế là LenhSXPage ở tab 'lenh-sx' (nhánh render dưới đã cho isDirector).
    ...(isDirector ? [{ id: 'lenh-sx' as TabId, label: 'Lệnh sản xuất mới', icon: <ClipboardList size={16} /> }] : []),
    ...(isDirector ? [{ id: 'ke-hoach' as TabId, label: 'Kế hoạch SX', icon: <CalendarClock size={16} /> }] : []),
    ...(isProdMgr ? [{ id: 'ke-hoach' as TabId, label: 'Tổng hợp lệnh SX', icon: <CalendarClock size={16} /> }] : []),
    ...(isProdMgr ? [{ id: 'lenh-sx' as TabId, label: 'Xử lý lệnh sản xuất', icon: <Play size={16} /> }] : []),
    // Gói 1 đổi cách làm (Quản lý 08/12/2026, câu 1a): QLSX tính phương án cắt (luồng mới: không theo xưởng); KHSX chọn xưởng + tạo lệnh từ đó.
    ...(isProdMgr ? [{ id: 'toi-uu-cat-sat' as TabId, label: 'Tối ưu cắt sắt', icon: <Layers size={16} /> }] : []),
    ...(isProdMgr ? [{ id: 'san-luong-xuong' as TabId, label: 'Sản lượng xưởng', icon: <QrCode size={16} /> }] : []),
    // Tồn đoạn theo lệnh (13/11/2026): Hàn / Sơn báo vượt không chặn, QLSX đóng từng dòng có lý do; Giám đốc xem.
    ...((isProdMgr || isDirector) ? [{ id: 'so-bao-vuot-doan' as TabId, label: 'Sổ báo vượt đoạn', icon: <AlertTriangle size={16} /> }] : []),
    // QLSX xem (chỉ đọc) các màn của tổ: Hướng dẫn cắt, Kho phôi, Khung hàn, Mảnh chờ đan.
    ...(isProdMgr ? [{ id: 'xem-cac-to' as TabId, label: 'Xem các tổ', icon: <Eye size={16} /> }] : []),
    // Tiến độ theo ngày (02/12/2026): thay bảng Excel các tổ gửi Zalo; tổ chỉ xem tổ mình, QLSX / Giám đốc chọn tổ.
    ...(isProdMgr ? [{ id: 'tien-do-theo-ngay' as TabId, label: 'Tiến độ theo ngày', icon: <CalendarDays size={16} /> }] : []),
    // Huỷ lệnh đợt 2 - Q3 (24/11/2026): sắt đã xuất chưa cắt của SKU đã huỷ - QLSX cho cắt tiếp hoặc ngưng + nhập trả.
    ...(isProdMgr ? [{ id: 'sat-sku-huy' as TabId, label: 'Sắt SKU đã huỷ', icon: <Scissors size={16} /> }] : []),
    ...((isPhoi || isHan || isSon || isDirector) ? [{ id: 'phoi-lenh-sx' as TabId, label: 'Lệnh sản xuất', icon: <ClipboardCheck size={16} /> }] : []),
    ...((isPhoi || isHan || isSon || isDirector) ? [{ id: 'tien-do-theo-ngay' as TabId, label: 'Tiến độ theo ngày', icon: <CalendarDays size={16} /> }] : []),
    // Tổ Phôi xem bảng Đồng bộ Phôi – Hàn (02/12/2026) để cắt đúng mảnh Hàn đang chờ; tổ Hàn xem cùng bảng, chỉ xem (03/12/2026);
    // KHSX / QLSX / Giám đốc xem ở "Tổng hợp lệnh SX".
    ...((isPhoi || isHan) ? [{ id: 'dong-bo-phoi-han' as TabId, label: 'Đồng bộ Phôi – Hàn', icon: <ArrowLeftRight size={16} /> }] : []),
    ...(isPhoi ? [{ id: 'phoi-huong-dan-cat' as TabId, label: 'Hướng dẫn cắt', icon: <Ruler size={16} /> }] : []),
    ...(isPhoi ? [{ id: 'phoi-xac-nhan-nhan-sat' as TabId, label: 'Xác nhận nhận sắt', icon: <Check size={16} /> }] : []),
    ...((isPhoi || isHan || isSon) ? [{ id: 'phoi-dinh-muc-manh' as TabId, label: 'Danh sách định mức mảnh', icon: <Box size={16} /> }] : []),
    ...(isPhoi ? [{ id: 'phoi-kho-phoi' as TabId, label: 'Kho phôi', icon: <Warehouse size={16} /> }] : []),
    ...(isHan ? [{ id: 'han-khung-han' as TabId, label: 'Khung hàn', icon: <Frame size={16} /> }] : []),
    ...(isSon ? [{ id: 'son-manh-cho-dan' as TabId, label: 'Mảnh chờ đan', icon: <Layers size={16} /> }] : []),
    // 'kcs-vat-tu-tp' (Vật tư TP) gộp VÀO trong 'kcs-phoi' từ 2026-09-08 (KcsPhoiPage.tsx tự có
    // tab "Cắt sắt"/"Vật tư TP" - đồng bộ với bên tkphoi đã gộp 2 mảng này từ lâu) - không còn là
    // mục nav riêng nữa.
    ...(isKcs ? [{ id: 'kcs-phoi' as TabId, label: 'Phôi', icon: <Wrench size={16} /> }] : []),
    ...(isKcs ? [{ id: 'kcs-han' as TabId, label: 'Hàn', icon: <Flame size={16} /> }] : []),
    ...(isKcs ? [{ id: 'kcs-son' as TabId, label: 'Sơn', icon: <SprayCan size={16} /> }] : []),
    // Tổ gỗ (12/12/2026): mảnh gỗ thủ kho Gỗ báo - KCS chấm lấy mẫu.
    ...(isKcs ? [{ id: 'kcs-go' as TabId, label: 'Gỗ', icon: <Axe size={16} /> }] : []),
    ...((isKcs || isDirector) ? [{ id: 'loi-kcs-phoi' as TabId, label: 'Lỗi KCS Phôi', icon: <BarChart3 size={16} /> }] : []),
    ...(isProdMgr ? [{ id: 'sku-list' as TabId, label: 'Danh sách SKU', icon: <Package size={16} /> }] : []),
    ...(canSeeWarehouses ? [{ id: 'materials' as TabId, label: 'Tổng hợp vật tư', icon: <Boxes size={16} /> }] : []),
    ...(canSeeWarehouses ? [{ id: 'warehouses' as TabId, label: 'Tổng hợp kho', icon: <Warehouse size={16} /> }] : []),
    ...(isSpecRole ? [{ id: 'setup' as TabId, label: 'Quản lý định mức', icon: <Settings size={16} /> }] : []),
  ]

  // Link đòi tab mà vai này không có (vd ?p=lenh-sx với Thủ kho): rơi về tab mặc định của vai, không hiện màn trắng.
  const tab = pickAllowedTab(rawTab, TABS.map(t => t.id), initialTab)
  // Badge "việc chờ tôi" (changelog notification 2026-09-25 mục 6.3/27) - khoá theo TabId thường,
  // riêng Spec đọc trực tiếp `specQuotaBadge` (gắn vào sub-item 'dinh-muc', không phải tab 'setup'
  // cha - xem nhánh render riêng của SPEC_SETUP_ITEMS bên dưới).
  const { counts: workQueue, refresh: refreshWorkQueue } = useWorkQueue()
  // Đổi màn thì tải lại số đỏ ngay, khỏi chờ realtime/lượt poll 30-120 s (test tay 09/11 điểm 15).
  useEffect(() => { void refreshWorkQueue() }, [tab, refreshWorkQueue])
  // Gói 1: số đỏ màn tính chuyển từ KHSX sang QLSX - nhóm SKU gộp được để đạt ngưỡng. (Lệnh đổi xưởng chờ kiểm lại: luồng mới
  // 08/12/2026 trả về KHSX, xem ProductionPlanApp.)
  // Mọi xưởng nhập bảng cắt từ tool thì ERP không gợi ý gộp đợt (BE trả 409), khỏi hỏi.
  const { data: cutSuggestions } = useFetch(
    async () => (isProdMgr && (await loadCutSources()).anySolver ? getCuttingBatchSuggestions() : []),
    [isProdMgr],
  )
  const cutBadge = (cutSuggestions ?? []).filter((s) => s.outcome === 'FIXED_BY_MERGE').length
  const badgeByTab: Partial<Record<TabId, number>> = {
    'nhap-bang-cat': cutImport.badge,
    'lenh-sx': workQueue.qlsxProductionQueue,
    'toi-uu-cat-sat': isProdMgr ? cutBadge : undefined,
    'ke-hoach': isProdMgr ? workQueue.qlsxAwaitingFinish : undefined,
    'phoi-xac-nhan-nhan-sat': workQueue.phoiSteelReceiving,
    'kcs-phoi': workQueue.kcsPhoi,
    'kcs-han': workQueue.kcsHan,
    'kcs-son': workQueue.kcsSon,
    // Tab KCS "Gỗ" (12/12/2026): lô tổ gỗ chờ chấm (BE đếm lô GO AWAITING_QC).
    'kcs-go': workQueue.kcsGo,
  }
  const specQuotaBadge = user?.mfgRole === 'SPEC_STEEL' ? workQueue.specSteelQuota
    // Việc 6 (Màn Sếp 10/12, Q5): người làm định mức chi tiết thêm số SKU đã duyệt còn trống số bộ / cont mà đang có lệnh chưa xong (BE đếm).
    : user?.mfgRole === 'SPEC_ACCESSORY' ? (workQueue.specDetailQuota ?? 0) + (workQueue.specMissingLoadCont ?? 0)
    : undefined

  // Menu: mục con của "Quản lý định mức" (state, không có URL riêng) thành các mục menu riêng trong 1 nhóm (id 'setup:<mục>').
  const specSetupItems = user?.mfgRole ? SPEC_SETUP_ITEMS[user.mfgRole] : undefined
  type NavEntry = { id: string; label: string; icon: React.ReactNode; badge?: number; title?: string; group: { key: string; label: string } }
  // Q10: QLSX hết lệnh chờ xử lý thì ẩn mục khỏi MENU (tab vẫn hợp lệ, mở được qua link thông báo cũ); đang đứng ở tab đó thì vẫn hiện.
  const hideLenhSxInMenu = isProdMgr && workQueue.qlsxProductionQueue === 0 && tab !== 'lenh-sx'
  const navEntries: NavEntry[] = TABS.filter((t) => !(t.id === 'lenh-sx' && hideLenhSxInMenu)).flatMap((t): NavEntry[] => {
    if (t.id === 'setup' && specSetupItems) {
      return specSetupItems.map((sItem) => {
        const badge = sItem.id === 'dinh-muc' ? specQuotaBadge : undefined
        return {
          id: `setup:${sItem.id}`, label: sItem.label, icon: SPEC_ICON[sItem.icon], badge,
          title: sItem.id === 'dinh-muc' && user?.mfgRole === 'SPEC_ACCESSORY' && badge ? `${workQueue.specDetailQuota ?? 0} SKU chờ nhập định mức · ${workQueue.specMissingLoadCont ?? 0} SKU thiếu số bộ / cont` : undefined,
          group: { key: 'dinh-muc', label: 'Định mức' },
        }
      })
    }
    return [{ id: t.id, label: t.label, icon: t.icon, badge: badgeByTab[t.id], group: NAV_GROUP[t.id] ?? { key: 'khac', label: '' } }]
  })
  const grouped = navEntries.length >= NAV_GROUP_MIN_ITEMS
  const groups: ShellNavGroup[] = []
  for (const n of navEntries) {
    const gKey = grouped ? n.group.key : 'tat-ca'
    let g = groups.find((x) => x.key === gKey)
    if (!g) { g = { key: gKey, label: grouped ? n.group.label : undefined, items: [] }; groups.push(g) }
    g.items.push({ id: n.id, label: n.label, icon: n.icon, badge: n.badge, title: n.title })
  }
  const activeId = tab === 'setup' ? `setup:${setupSubTab}` : tab
  const goMenu = (id: string) => {
    if (id.startsWith('setup:')) { selectMenuTab('setup'); setSetupSubTab(id.slice('setup:'.length) as SetupSubTab) } else selectMenuTab(id as TabId)
  }
  const onSelect = (id: string) => { if (id === activeId) goMenu(id); else runGuarded(() => goMenu(id)) }

  // ── Main content ───────────────────────────────────────────────────────
  const content = (
      <>
        {tab === 'lenh-sx' && (isDirector || isProdMgr) && <LenhSXPage />}
        {tab === 'san-luong-xuong' && isProdMgr && <QlsxFloorPage key={`${floorSub ?? 'default'}-${floorNonce}`} initialTab={floorSub ?? undefined} />}
        {tab === 'so-bao-vuot-doan' && (isProdMgr || isDirector) && <SoBaoVuotDoanPage canResolve={isProdMgr} />}
        {tab === 'sat-sku-huy' && isProdMgr && <SatSkuHuyPage />}
        {tab === 'toi-uu-cat-sat' && isProdMgr && (
          <GomDotCatPage mode="qlsx" />
        )}
        {tab === 'tien-do-theo-ngay' && (isPhoi || isHan || isSon || isProdMgr || isDirector) && <StageDailyPage fixedStage={isPhoi ? 'PHOI' : isHan ? 'HAN' : isSon ? 'SON' : null} />}
        {tab === 'dong-bo-phoi-han' && (isPhoi || isHan) && <PieceSyncView />}
        {tab === 'xem-cac-to' && isProdMgr && <QlsxTeamViewsPage key={teamSub ?? 'default'} initialSub={teamSub ?? undefined} />}
        {tab === 'ke-hoach' && (isProdMgr || isDirector) && <ThongKePagePlan />}
        {tab === 'phoi-xac-nhan-nhan-sat' && (isPhoi || isDirector) && <XacNhanNhanSatPage readOnly={isDirector} />}
        {tab === 'phoi-lenh-sx' && (isPhoi || isHan || isSon || isDirector) && (isHan ? <LenhSanXuatHan readOnly={isDirector} /> : isSon ? <LenhSanXuatSon readOnly={isDirector} /> : <LenhSanXuatPhoi readOnly={isDirector} onOpenCuttingGuide={openHuongDanCat} />)}
        {tab === 'phoi-huong-dan-cat' && (isPhoi || isDirector) && (
          <HuongDanCatPage initialPiId={huongDanCatPiId} onConsumeInitialPi={() => setHuongDanCatPiId(null)} />
        )}
        {tab === 'phoi-dinh-muc-manh' && (isPhoi || isHan || isSon || isDirector) && <PhoiDinhMucManhPage stage={isSon ? 'SON' : isHan ? 'HAN' : 'PHOI'} />}
        {tab === 'phoi-kho-phoi' && (isPhoi || isDirector) && <KhoPhoiPage />}
        {tab === 'han-khung-han' && (isHan || isDirector) && <KhungHanPage />}
        {tab === 'son-manh-cho-dan' && (isSon || isDirector) && <ManhChoDanPage />}
        {tab === 'kcs-phoi' && isKcs && <KcsPhoiPage />}
        {tab === 'kcs-han' && isKcs && <KcsHanPage />}
        {tab === 'kcs-son' && isKcs && <KcsSonPage />}
        {tab === 'kcs-go' && isKcs && <KcsGoPage />}
        {tab === 'loi-kcs-phoi' && (isKcs || isDirector) && <QlsxKcsPhoiStats />}
        {tab === 'weaving-points' && canManageBom && <WeavingPointsPage readOnly />}
        {tab === 'sku-list' && isProdMgr && <SKUListPage readOnly />}
        {tab === 'materials' && canSeeWarehouses && <MfgAllMaterialsPage />}
        {tab === 'warehouses' && canSeeWarehouses && <MfgWarehousesPage />}
        {tab === 'nhap-san-luong' && canStatsEntry && <StatsEntryPage />}
        {tab === 'nhap-bang-cat' && cutImport.show && <CutImportPage onOpenStock={isPhoi ? () => setTab('phoi-kho-phoi') : undefined} />}
        {tab === 'setup' && user?.mfgRole === 'SPEC_STEEL' && setupSubTab === 'vat-tu' && <MaterialYieldRecipesPage canManageActive={false} />}
        {tab === 'setup' && user?.mfgRole === 'SPEC_STEEL' && setupSubTab !== 'vat-tu' && <SpecSteelPage subTab={setupSubTab as 'dinh-muc' | 'catalog'} />}
        {tab === 'setup' && user?.mfgRole === 'SPEC_ACCESSORY' && <SpecDetailQuotaPage subTab={setupSubTab as 'dinh-muc' | 'catalog'} onSubTabChange={setSetupSubTab} />}
      </>
  )


  return (
    <AppShell
      module="production"
      titleOverride={isSpecRole ? 'Quản lý định mức' : undefined}
      subtitle={user?.mfgRole === 'SPEC_STEEL' ? 'Định mức mảnh' : user?.mfgRole === 'SPEC_ACCESSORY' ? 'Định mức chi tiết' : undefined}
      moduleIcon={<Factory size={18} />}
      groups={groups}
      activeId={activeId}
      onSelect={onSelect}
      onBack={onBack && (() => runGuarded(onBack))}
      roleLabel={roleLabel}
      topSlot={(isPhoi || isHan || isSon || isKcs) ? <FloorStoppedBanner /> : undefined}
      maxWidth={1600}
    >
      {content}
    </AppShell>
  )
}
