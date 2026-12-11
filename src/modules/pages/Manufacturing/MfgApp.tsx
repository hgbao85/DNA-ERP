import { useEffect, useRef, useState, useCallback } from 'react'
import FloorStoppedBanner from '../../../components/FloorStoppedBanner'
import { useCloseNavOnNotification } from '../../../hooks/useCloseNavOnNotification'
import { QrCode, ClipboardList, Settings, LogOut, Grid, Package, Boxes, Warehouse, ClipboardCheck, Box, CalendarClock, Wrench, Flame, SprayCan, Check, Frame, Layers, Play, Ruler, Menu, X, AlertTriangle, Eye, Scissors, CalendarDays, ArrowLeftRight, PencilLine } from 'lucide-react'
import { useAuth } from '../../../context/AuthContext'
import { useIsCompact, useIsMobile } from '../../../hooks/useMediaQuery'
import { useUrlState } from '../../../hooks/useUrlState'
import { useWorkQueue } from '../../../context/WorkQueueContext'
import NotificationCenter from '../../../components/NotificationCenter'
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
import ThemeToggle from '../../../components/ThemeToggle'
import QlsxFloorPage from '../Floor/QlsxFloorPage'
import QlsxKcsPhoiStats from '../Floor/QlsxKcsPhoiStats'
import StageDailyPage from '../Floor/StageDailyPage'
import PieceSyncView from './PieceSyncView'
import StatsEntryPage from '../StatsEntry/StatsEntryPage'
import { canUseStatsEntry } from '../StatsEntry/statsEntryModel'
import { floorTabForUrl, qlsxTabForUrl, teamViewForUrl } from '../Floor/qlsxUi'
import { pickAllowedTab } from './pickAllowedTab'

// ── Module-level constants (không tạo lại mỗi render) ───────────────────────

type TabId =
  | 'lenh-sx' | 'ke-hoach' | 'phoi-xac-nhan-nhan-sat' | 'phoi-lenh-sx' | 'phoi-huong-dan-cat' | 'phoi-dinh-muc-manh' | 'phoi-kho-phoi'
  | 'han-khung-han' | 'son-manh-cho-dan'
  | 'weaving-points' | 'sku-list'
  | 'materials' | 'warehouses' | 'setup'
  | 'kcs-phoi' | 'kcs-han' | 'kcs-son' | 'loi-kcs-phoi'
  | 'san-luong-xuong' | 'so-bao-vuot-doan' | 'xem-cac-to' | 'sat-sku-huy' | 'tien-do-theo-ngay' | 'dong-bo-phoi-han' | 'nhap-san-luong'
  | 'toi-uu-cat-sat'

const TAB_VALUES: TabId[] = [
  'lenh-sx', 'ke-hoach', 'phoi-xac-nhan-nhan-sat', 'phoi-lenh-sx', 'phoi-huong-dan-cat', 'phoi-dinh-muc-manh', 'phoi-kho-phoi',
  'han-khung-han', 'son-manh-cho-dan',
  'weaving-points', 'sku-list',
  'materials', 'warehouses', 'setup',
  'kcs-phoi', 'kcs-han', 'kcs-son', 'loi-kcs-phoi', 'san-luong-xuong', 'so-bao-vuot-doan', 'xem-cac-to', 'sat-sku-huy', 'tien-do-theo-ngay',
  'dong-bo-phoi-han', 'nhap-san-luong', 'toi-uu-cat-sat',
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

// compact: drawer trên màn hẹp - nút cao hơn cho dễ chạm.
const navBtnStyle = (active: boolean, compact = false): React.CSSProperties => ({
  display: 'flex', alignItems: 'center', gap: 9, width: '100%',
  padding: compact ? '11px 10px' : '8px 10px', marginBottom: 2, border: 'none', borderRadius: 'var(--radius)',
  background: active ? 'var(--bg-fff3e0)' : 'transparent',
  color: active ? 'var(--fg-e65100)' : 'var(--text2)',
  fontWeight: active ? 600 : 400,
  fontSize: 13, textAlign: 'left', cursor: 'pointer', transition: 'background .1s',
})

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
  // Màn hình hẹp (< 900px): sidebar ẩn thành drawer mở qua nút ☰ - cùng idiom SalesApp/PurchasingApp/ProductionPlanApp.
  const isCompact = useIsCompact()
  const isMobile = useIsMobile()
  const [drawerOpen, setDrawerOpen] = useState(false)
  const closeNav = useCallback(() => setDrawerOpen(false), [])
  useCloseNavOnNotification(closeNav)
  // Đổi tab (kể cả nhảy tab từ trang con, vd "Xem hướng dẫn cắt") luôn đóng drawer.
  const setTab = (id: TabId) => { setTabState(id); setUrlTab(id); setDrawerOpen(false) }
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
    // 'pi-list' (PIListPage) đã bị gỡ; màn thay thế là LenhSXPage ở tab 'lenh-sx' (nhánh render dưới đã cho isDirector).
    ...(isDirector ? [{ id: 'lenh-sx' as TabId, label: 'Lệnh sản xuất mới', icon: <ClipboardList size={16} /> }] : []),
    ...(isDirector ? [{ id: 'ke-hoach' as TabId, label: 'Kế hoạch SX', icon: <CalendarClock size={16} /> }] : []),
    ...(isProdMgr ? [{ id: 'ke-hoach' as TabId, label: 'Tổng hợp lệnh SX', icon: <CalendarClock size={16} /> }] : []),
    ...(isProdMgr ? [{ id: 'lenh-sx' as TabId, label: 'Xử lý lệnh sản xuất', icon: <Play size={16} /> }] : []),
    // Gói 1 đổi cách làm (anh Nhân 08/12/2026, câu 1a): QLSX tính phương án cắt (luồng mới: không theo xưởng); KHSX chọn xưởng + tạo lệnh từ đó.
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
    ...((isKcs || isDirector) ? [{ id: 'loi-kcs-phoi' as TabId, label: 'Lỗi KCS Phôi', icon: <AlertTriangle size={16} /> }] : []),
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
  const { data: cutSuggestions } = useFetch(() => (isProdMgr ? getCuttingBatchSuggestions() : Promise.resolve([])), [isProdMgr])
  const cutBadge = (cutSuggestions ?? []).filter((s) => s.outcome === 'FIXED_BY_MERGE').length
  const badgeByTab: Partial<Record<TabId, number>> = {
    'lenh-sx': workQueue.qlsxProductionQueue,
    'toi-uu-cat-sat': isProdMgr ? cutBadge : undefined,
    'ke-hoach': isProdMgr ? workQueue.qlsxAwaitingFinish : undefined,
    'phoi-xac-nhan-nhan-sat': workQueue.phoiSteelReceiving,
    'kcs-phoi': workQueue.kcsPhoi,
    'kcs-han': workQueue.kcsHan,
    'kcs-son': workQueue.kcsSon,
  }
  const specQuotaBadge = user?.mfgRole === 'SPEC_STEEL' ? workQueue.specSteelQuota
    // Việc 6 (Màn Sếp 10/12, Q5): người làm định mức chi tiết thêm số SKU đã duyệt còn trống số bộ / cont mà đang có lệnh chưa xong (BE đếm).
    : user?.mfgRole === 'SPEC_ACCESSORY' ? (workQueue.specDetailQuota ?? 0) + (workQueue.specMissingLoadCont ?? 0)
    : undefined

  const appTitle = user?.mfgRole === 'SPEC_STEEL' || user?.mfgRole === 'SPEC_ACCESSORY' ? 'Quản lý định mức' : 'Sản xuất MES'

  const sidebar = (
      <div style={{
        width: 210, flexShrink: 0, height: '100%', background: 'var(--surface)', borderRight: '1px solid var(--border)',
        display: 'flex', flexDirection: 'column',
      }}>
        <div style={{ padding: '16px 16px 12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
            {onBack && (
              <button
                onClick={onBack}
                style={{ padding: 6, background: 'var(--surface2)', border: 'none', borderRadius: 'var(--radius)', display: 'flex', cursor: 'pointer' }}
                title="Trở về trang chủ"
              >
                <Grid size={16} color="var(--text)" />
              </button>
            )}
            <div style={{ fontWeight: 700, fontSize: 14, flex: 1 }}>{appTitle}</div>
            {isCompact && (
              <button onClick={() => setDrawerOpen(false)} aria-label="Đóng menu" style={{ padding: 4, background: 'transparent', border: 'none', display: 'flex' }}>
                <X size={18} />
              </button>
            )}
          </div>
          <div style={{ fontSize: 11, color: 'var(--text3)' }}>
            {user?.mfgRole === 'SPEC_STEEL' ? 'Định mức mảnh'
              : user?.mfgRole === 'SPEC_ACCESSORY' ? 'Định mức chi tiết'
                : 'Đông Nam Á Corp'}
          </div>
        </div>

        <nav style={{ flex: 1, padding: '4px 8px', overflowY: 'auto' }}>
          {TABS.map(t => {
            const active = tab === t.id

            // Tab "Quản lý định mức" cho SPEC_* roles → sub-items từ config
            if (t.id === 'setup' && user?.mfgRole && SPEC_SETUP_ITEMS[user.mfgRole]) {
              const specItems = SPEC_SETUP_ITEMS[user.mfgRole]
              const isSetup = tab === 'setup'
              return (
                <div key={t.id}>
                  {specItems.map(s => {
                    const subActive = isSetup && setupSubTab === s.id
                    const badge = s.id === 'dinh-muc' ? specQuotaBadge : undefined
                    return (
                      <button key={s.id}
                        onClick={() => { setTab('setup'); setSetupSubTab(s.id) }}
                        title={s.id === 'dinh-muc' && user?.mfgRole === 'SPEC_ACCESSORY' && badge ? `${workQueue.specDetailQuota ?? 0} SKU chờ nhập định mức · ${workQueue.specMissingLoadCont ?? 0} SKU thiếu số bộ / cont` : undefined}
                        style={navBtnStyle(subActive, isCompact)}
                        onMouseEnter={e => { if (!subActive) e.currentTarget.style.background = 'var(--surface2)' }}
                        onMouseLeave={e => { if (!subActive) e.currentTarget.style.background = 'transparent' }}
                      >
                        {SPEC_ICON[s.icon]}
                        <span style={{ flex: 1 }}>{s.label}</span>
                        {badge !== undefined && badge > 0 && (
                          <span style={{ minWidth: 18, height: 18, padding: '0 5px', borderRadius: 20, background: 'var(--bg-c62828)', color: '#fff', fontSize: 10, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                            {badge}
                          </span>
                        )}
                      </button>
                    )
                  })}
                </div>
              )
            }

            const badge = badgeByTab[t.id]
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                style={navBtnStyle(active, isCompact)}
                onMouseEnter={e => { if (!active) e.currentTarget.style.background = 'var(--surface2)' }}
                onMouseLeave={e => { if (!active) e.currentTarget.style.background = 'transparent' }}
              >
                {t.icon}
                <span style={{ flex: 1 }}>{t.label}</span>
                {badge !== undefined && badge > 0 && (
                  <span style={{ minWidth: 18, height: 18, padding: '0 5px', borderRadius: 20, background: 'var(--bg-c62828)', color: '#fff', fontSize: 10, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    {badge}
                  </span>
                )}
              </button>
            )
          })}
        </nav>

        <div style={{ padding: '12px 16px', borderTop: '1px solid var(--border)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <div style={{
              width: 28, height: 28, flexShrink: 0, borderRadius: '50%',
              background: 'var(--bg-fff3e0)', color: 'var(--fg-e65100)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 11, fontWeight: 700,
            }}>
              {user?.name.split(' ').pop()?.substring(0, 2).toUpperCase()}
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 12, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{user?.name}</div>
              <div style={{ fontSize: 10, color: 'var(--text3)' }}>{roleLabel}</div>
            </div>
            <ThemeToggle />
            {!isCompact && <NotificationCenter color="var(--text3)" />}
            <button onClick={logout} style={{ padding: 4, background: 'transparent', border: 'none', cursor: 'pointer', display: 'flex' }} title="Đăng xuất">
              <LogOut size={16} color="var(--text3)" />
            </button>
          </div>
        </div>
      </div>

  )

  // ── Main content ───────────────────────────────────────────────────────
  const content = (
      <>
        {(isPhoi || isHan || isSon || isKcs) && <FloorStoppedBanner />}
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
        {tab === 'loi-kcs-phoi' && (isKcs || isDirector) && <QlsxKcsPhoiStats />}
        {tab === 'weaving-points' && canManageBom && <WeavingPointsPage readOnly />}
        {tab === 'sku-list' && isProdMgr && <SKUListPage readOnly />}
        {tab === 'materials' && canSeeWarehouses && <MfgAllMaterialsPage />}
        {tab === 'warehouses' && canSeeWarehouses && <MfgWarehousesPage />}
        {tab === 'nhap-san-luong' && canStatsEntry && <StatsEntryPage />}
        {tab === 'setup' && user?.mfgRole === 'SPEC_STEEL' && setupSubTab === 'vat-tu' && <MaterialYieldRecipesPage canManageActive={false} />}
        {tab === 'setup' && user?.mfgRole === 'SPEC_STEEL' && setupSubTab !== 'vat-tu' && <SpecSteelPage subTab={setupSubTab as 'dinh-muc' | 'catalog'} />}
        {tab === 'setup' && user?.mfgRole === 'SPEC_ACCESSORY' && <SpecDetailQuotaPage subTab={setupSubTab as 'dinh-muc' | 'catalog'} onSubTabChange={setSetupSubTab} />}
      </>
  )

  if (!isCompact) {
    return (
      <div style={{ display: 'flex', height: '100vh', overflow: 'hidden' }}>
        {sidebar}
        {/* Đệm đáy 72px để nút nổi "Hướng dẫn" (góc phải dưới) không đè dòng cuối bảng khi cuộn hết trang (2026-10-20, mục 53). */}
        <div style={{ flex: 1, minWidth: 0, overflow: 'auto', padding: 'var(--space-6) var(--space-7) 72px' }}>{content}</div>
      </div>
    )
  }

  // Nhãn thanh trên: vai Định mức hiện mục con đang mở, các vai khác hiện tên tab.
  const specItem = tab === 'setup' && user?.mfgRole ? SPEC_SETUP_ITEMS[user.mfgRole]?.find(s => s.id === setupSubTab) : undefined
  const activeLabel = specItem?.label ?? TABS.find(t => t.id === tab)?.label
  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100dvh', overflow: 'hidden' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', background: 'var(--surface)', borderBottom: '1px solid var(--border)', flexShrink: 0 }}>
        <button onClick={() => setDrawerOpen(true)} aria-label="Mở menu" style={{ padding: 6, background: 'transparent', border: 'none', display: 'flex' }}>
          <Menu size={20} />
        </button>
        <div style={{ fontWeight: 700, fontSize: 14, flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {appTitle} {activeLabel && <span style={{ color: 'var(--text3)', fontWeight: 400 }}>· {activeLabel}</span>}
        </div>
        <NotificationCenter size={20} />
      </div>

      <div style={{ flex: 1, minWidth: 0, overflow: 'auto', padding: isMobile ? '16px 14px 80px' : '20px 24px 80px' }}>{content}</div>

      {drawerOpen && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 200, display: 'flex' }}>
          <div onClick={() => setDrawerOpen(false)} className="dna-drawer-backdrop-in" style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,.4)' }} />
          <div className="dna-drawer-panel-in" style={{ position: 'relative', height: '100%', boxShadow: '4px 0 20px rgba(0,0,0,.15)' }}>{sidebar}</div>
        </div>
      )}
    </div>
  )
}

