import { useEffect, useState } from 'react'
import FloorStoppedBanner from '../../../components/FloorStoppedBanner'
import { Boxes, Warehouse, ArrowDownToLine, ArrowUpFromLine, ClipboardCheck, Box, BarChart3, MapPin, Share2, History, ArrowLeftRight, PenLine, PackageCheck, Scissors, LayoutGrid, Layers, ClipboardList, Hammer, Axe, Factory } from 'lucide-react'
import { useAuth } from '../../../context/AuthContext'
import AppShell, { type ShellNavGroup } from '../../../components/shell/AppShell'
import { useUrlState } from '../../../hooks/useUrlState'
import { useFetch } from '../../../hooks/useFetch'
import { useWorkQueue } from '../../../context/WorkQueueContext'
import { getWarehouses } from '../../../services/api'
import WarehouseLedgerHistory from '../../../components/WarehouseLedgerHistory'
import LoadingState from '../../../components/LoadingState'
import { BossPageHeader } from '../Boss/bossUi'
// Tái dùng nguyên các màn kho đã có (trước đây nằm trong MES) — KHÔNG viết lại logic.
import MfgWarehousesPage from '../Manufacturing/MfgWarehousesPage'
import { isFamilyScope, isThanhPhamScope } from '../../../utils/warehouseFamily'
import { fixedWarehouseName, isOutsourcedWarehouse, warehouseKindOf } from '../../../utils/warehouseKinds'
import MfgAllMaterialsPage from '../Manufacturing/MfgAllMaterialsPage'
import NhapKhoPage from '../Manufacturing/NhapKhoPage'
import KhoChuyenKiemPage from './KhoChuyenKiemPage'
import KhoDongGoiPage from './KhoDongGoiPage'
import KhoLapRapPage from './KhoLapRapPage'
import ToGoBaoManhPage from './ToGoBaoManhPage'
import PhuTaiNhapKhungPage from './PhuTaiNhapKhungPage'
import ViTriKhoPage from './viTriKho/ViTriKhoPage'
import { useViTriKhoEnabled } from '../../../hooks/useViTriKhoEnabled'
import { useSegmentStocktakeKinds } from '../../../hooks/useSegmentStocktakeKinds'
import WarehouseXuatPage from './WarehouseXuatPage'
import PhanPhoiNoiBoPage from './PhanPhoiNoiBoPage'
import KhoPhoiPage from '../Phoi/KhoPhoiPage'
import KiemKeManhPage from './KiemKeManhPage'
import StatsEntryPage from '../StatsEntry/StatsEntryPage'
import { canUseStatsEntry } from '../StatsEntry/statsEntryModel'
import { canReceiveSteel } from '../StatsEntry/steelReceiveModel'
import CutImportPage from '../CutImport/CutImportPage'
import { useCutImportStatus } from '../CutImport/useCutImportStatus'
import { runGuarded } from '../../../utils/leaveGuard'
import KhoXuatDanPage from './KhoXuatDanPage'
import KhoVatTuKemDanPage from './KhoVatTuKemDanPage'
import KhoNhapDanPage from './KhoNhapDanPage'
import QuanLyDiemDanPage from '../Manufacturing/QuanLyDiemDanPage'
import ChuyenKhoTuDoPage from './ChuyenKhoTuDoPage'
import OfficeSuppliesPage from './OfficeSuppliesPage'
import VatTuCanVePage from '../MaterialsDue/VatTuCanVePage'
import { switchWarehouse } from '../../../services/auth-api'
import { errMsg } from '../../../utils/errors'
import { canWriteWarehouse, isViewOnlyDirector } from '../../../utils/writeAccess'
import ChonKhoXem, { chonKhoHint } from './ChonKhoXem'
import { docKhoDaChon, khoDangXem, khoThat, luuKhoDaChon } from './chonKhoModel'

interface InboundWarehouseAppProps {
  onBack?: () => void // chỉ truyền nếu user có nhiều phân hệ; thủ kho thuần → khóa trong card này
}

// Phân hệ "Kho đầu vào" — gom toàn bộ thao tác kho của Thủ kho (WAREHOUSE_STAFF không mfgRole).
// Khung (menu, chân menu, thanh trên điện thoại, ngăn kéo) là AppShell dùng chung - gói 3 rà giao diện 11/12/2026; màu nhấn lấy từ MODULE_META.

export default function InboundWarehouseApp({ onBack }: InboundWarehouseAppProps) {
  const { user } = useAuth()

  // Tài khoản kho bị giới hạn vào 1 nhóm kho (warehouseScope). null = tổng kho / Giám đốc → thấy hết.
  const scope = user?.warehouseScope ?? null
  // 01/12/2026: Giám đốc thuần (không kho) chỉ xem - ẩn nút / form ghi ở Chuyển kho, Nhập kho, Chuyền kiểm, Đóng gói; bỏ tab Xuất theo đơn hàng.
  const viewOnly = !canWriteWarehouse(user)
  const viewOnlyDirector = isViewOnlyDirector(user)
  // Kho vật lý ứng với scope - cần `id` để đọc sổ kho (GET /stock-ledger?warehouseId=...), scope
  // chỉ là `code`. Kho phụ (thanh-pham-2...) là bản ghi Warehouse riêng nên khớp thẳng theo code.
  const { data: allWarehouses, isLoading: warehousesLoading } = useFetch(() => getWarehouses(), [])
  const myWarehouse = (Array.isArray(allWarehouses) ? allWarehouses : []).find(w => w.code === scope) ?? null
  // V21: tài khoản không gắn kho (Giám đốc, Admin) tự chọn kho để xem ở tab Lịch sử kho / Văn phòng phẩm; nhớ lựa chọn trong trình duyệt.
  const [pickedCode, setPickedCode] = useState('')
  useEffect(() => { if (!scope) setPickedCode(docKhoDaChon()) }, [scope])
  const pickWarehouses = khoThat(Array.isArray(allWarehouses) ? allWarehouses : [])
  const viewWarehouse = khoDangXem(scope, pickWarehouses, pickedCode)
  const khoPicker = (
    <ChonKhoXem warehouses={pickWarehouses} selected={viewWarehouse}
      onSelect={w => { setPickedCode(w.code); luuKhoDaChon(w.code) }} />
  )
  const [switchingKho, setSwitchingKho] = useState(false)
  const safeWarehouseName = (code: string) =>
    (Array.isArray(allWarehouses) ? allWarehouses : []).find(w => w.code === code)?.name ?? fixedWarehouseName(code) ?? code

  // Chuyền kiểm + Đóng gói: kho thành phẩm + tổng kho (scope null). GĐ cũng thấy.
  // 2026-09-03: so khớp theo GIA ĐÌNH (isFamilyScope) thay vì đúng 1 literal - mọi kho phụ
  // (phoi-son-han-2, vat-tu-tp-2...) giờ cũng thấy đúng bộ tab của gia đình mình, trước đây rơi
  // vào nhánh generic bên dưới (mất tab "Tổng hợp vật tư", lộ nhầm tab đặc thù vat-tu-tp).
  const canSeePacking = scope === null || isThanhPhamScope(scope) || isFamilyScope(scope, 'vat-tu-tp') || isFamilyScope(scope, 'phoi-son-han')

  type TabId = 'materials' | 'warehouses' | 'nhap-kho' | 'xuat-kho' | 'chuyen-tu-do' | 'lich-su-kho' | 'xuat-sat' | 'lap-rap' | 'chuyen-kiem' | 'dong-goi' | 'xuat-dan' | 'nhap-dan' | 'diem-dan' | 'vat-tu-van-phong' | 'vat-tu-can-ve' | 'ton-doan' | 'ton-manh' | 'vi-tri-kho' | 'nhap-san-luong' | 'nhap-bang-cat' | 'kho-phoi' | 'to-go' | 'phu-tai'
  // Vị trí kho Thành phẩm (25/11/2026, VI_TRI_KHO_ENABLED): tab chỉ hiện cho thủ kho Thành phẩm khi BE bật công tắc.
  const viTriKho = useViTriKhoEnabled() === true && isThanhPhamScope(scope)
  // Tồn đoạn + kiểm kê đoạn: kho Phôi luôn có; kho Hàn chỉ khi BE bật giao nhận giữa tổ (đoạn giao sang kho Hàn bằng phiếu).
  const stocktakeKinds = useSegmentStocktakeKinds()
  const scopeKind = warehouseKindOf(scope)
  const tonDoan = scopeKind === 'PHOI' || (scopeKind === 'HAN' && !!stocktakeKinds?.includes('HAN'))
  // Thống kê tổ Phôi đang gắn kho khác (29/12/2026): xem kho Phôi của xưởng mình và nhập khúc thừa. Đang ở kho Phôi thì dùng "Tồn đoạn".
  const khoPhoi = scopeKind !== 'PHOI' && canReceiveSteel(user)
  // Tổ gỗ (12/12/2026): thủ kho kho Gỗ báo mảnh gỗ tổ gỗ làm xong, giữ mảnh đạt KCS, chuyển sang kho Thành phẩm.
  const isGoScope = isFamilyScope(scope, 'go')
  // Phú Tài (14/12/2026): tài khoản xưởng gia công ngoài (kho đang làm = Kho Hàn / Phôi Phú Tài) nhập khung hàn xong, nhận phiếu chuyển
  // sắt, chuyển khung sang Kho Sơn Phú An - không thấy các màn nội bộ khác.
  const isOutsourceScope = isOutsourcedWarehouse(scope)
  // Badge "việc chờ tôi" (changelog notification 2026-09-25 mục 6.3/27) - gộp vào ĐÚNG 1 tab
  // 'nhap-kho' vì cả 2 việc chờ (hàng mua chờ nhận + phiếu chuyển "Nhập nội bộ" chờ xác nhận) đều
  // là sub-tab BÊN TRONG NhapKhoPage.tsx, không phải 2 tab riêng (khác 'chuyen-tu-do' - đó là màn
  // TẠO phiếu chuyển đi, không phải hàng đang CHỜ mình xử lý).
  const { counts: workQueue } = useWorkQueue()
  const nhapKhoBadge = (workQueue.warehouseTransferPending ?? 0) + (workQueue.warehousePurchaseReceiving ?? 0)
  const ALL_TABS: { id: TabId; label: string; icon: React.ReactNode; badge?: number }[] = [
    { id: 'materials',  label: 'Tổng hợp vật tư',    icon: <Boxes size={16} /> },
    { id: 'warehouses', label: 'Tổng hợp kho',        icon: <Warehouse size={16} /> },
    { id: 'nhap-kho',   label: 'Nhập kho',            icon: <ArrowDownToLine size={16} />, badge: nhapKhoBadge },
    // Đổi tên 2026-09-15 (song song với "Chuyển kho ngoài đơn hàng" bên dưới) - người dùng thực tế
    // hay lẫn 2 tab này vì cùng là "xuất" - "theo đơn hàng" nêu rõ tab này gắn với PO/PI cụ thể
    // (giới hạn theo định mức, cập nhật tiến độ đơn), khác "Chuyển kho tự do" không gắn đơn nào.
    { id: 'xuat-kho',   label: 'Xuất theo đơn hàng',  icon: <ArrowUpFromLine size={16} />, badge: workQueue.warehouseToPaintPending },
    // Chuyển kho tự do (2026-09-15) - vật tư/số lượng/kho nguồn-đích bất kỳ, không còn ràng buộc
    // chuỗi Phôi sơn hàn → Vật tư TP → Thành phẩm như "Phân phối nội bộ" (xuat-sat, riêng cho sắt).
    // Đổi nhãn cùng ngày - "ngoài đơn hàng" đối lập trực tiếp với "Xuất theo đơn hàng" ở trên, để
    // thủ kho không nhầm dùng tab này thay cho xuất đóng gói/giao khách (mất dấu tiến độ đơn).
    { id: 'chuyen-tu-do', label: 'Chuyển kho ngoài đơn hàng', icon: <ArrowLeftRight size={16} /> },
    // Sổ kho (stock_ledger) của chính kho mình - 2026-09-12. Trước đây thủ kho KHÔNG có đường nào
    // xem được lịch sử nhập xuất thật: "Tổng hợp kho" (MfgWarehousesPage, có tab Lịch sử) không
    // nằm trong bộ tab của 3 scope kho, còn tab "Lịch sử" trong màn Xuất kho chỉ là giao dịch
    // trong phiên, mất sạch khi tải lại trang.
    { id: 'lich-su-kho', label: 'Lịch sử kho',        icon: <History size={16} /> },
    ...(isFamilyScope(scope, 'phoi-son-han') ? [{ id: 'xuat-sat' as TabId, label: 'Phân phối nội bộ', icon: <Share2 size={16} /> }] : []),
    // Tồn đoạn theo lệnh (13/11/2026): thủ kho Phôi xem tồn / giữ cho lệnh / dư theo mã đoạn và kiểm kê đoạn. Thủ kho Hàn thấy khi
    // bật giao nhận giữa tổ (nghiệp vụ 27/11: Hàn cũng đếm thanh phôi).
    ...(tonDoan ? [{ id: 'ton-doan' as TabId, label: 'Tồn đoạn', icon: <Scissors size={16} /> }] : []),
    // Tồn mảnh + kiểm kê mảnh (28/11/2026 - nghiệp vụ 27/11: Sơn chỉ đếm mảnh): thủ kho Sơn; kho Gỗ (12/12/2026) giữ mảnh gỗ.
    ...(scopeKind === 'SON' || isGoScope ? [{ id: 'ton-manh' as TabId, label: 'Tồn mảnh', icon: <Layers size={16} /> }] : []),
    ...(isGoScope ? [{ id: 'to-go' as TabId, label: 'Tổ gỗ báo mảnh', icon: <Axe size={16} /> }] : []),
    ...(isOutsourceScope ? [{ id: 'phu-tai' as TabId, label: 'Phú Tài nhập khung', icon: <Factory size={16} /> }] : []),
    ...(canSeePacking ? [
      // Hàng gỗ/sofa (11/12/2026): thủ kho báo số bộ lắp ráp xong.
      { id: 'lap-rap' as TabId, label: 'Lắp ráp', icon: <Hammer size={16} /> },
      { id: 'chuyen-kiem' as TabId, label: 'Chuyền kiểm', icon: <ClipboardCheck size={16} /> },
      { id: 'dong-goi'    as TabId, label: 'Đóng gói',    icon: <Box size={16} /> },
    ] : []),
    ...(viTriKho ? [{ id: 'vi-tri-kho' as TabId, label: 'Vị trí kho', icon: <LayoutGrid size={16} /> }] : []),
    // Kho Phụ kiện (09/11/2026): chỉ còn cấp dây, gỗ, đinh, nút kèm mảnh - mảnh xuất đan từ kho Sơn.
    { id: 'xuat-dan' as TabId, label: isFamilyScope(scope, 'vat-tu-tp') ? 'Vật tư kèm đan' : 'Theo dõi xuất đan', icon: <BarChart3 size={16} /> },
    { id: 'nhap-dan' as TabId, label: 'Theo dõi nhập đan',  icon: <ArrowDownToLine size={16} /> },
    { id: 'diem-dan' as TabId, label: 'Quản lý điểm đan',   icon: <MapPin size={16} /> },
    // Vật tư sinh hoạt/văn phòng (bút, giấy...) - 2026-09-17. RIÊNG theo ĐÚNG kho vật lý của tài
    // khoản (warehouseCode=scope, không gộp theo family như "materials") - hiện cho mọi scope kho
    // cụ thể, xem TABS bên dưới. scope null (Boss/tổng kho) vẫn thấy tab nhưng
    // OfficeSuppliesPage.tsx tự hiện thông báo "chưa hỗ trợ" (không có kho cụ thể để lọc).
    { id: 'vat-tu-van-phong' as TabId, label: 'Văn phòng phẩm', icon: <PenLine size={16} /> },
    // Phần A – Đợt 4: vật tư chờ về (chỉ xem), hiện cho MỌI phạm vi kho; BE tự lọc theo kho của tài khoản.
    { id: 'vat-tu-can-ve' as TabId, label: 'Vật tư cần về', icon: <PackageCheck size={16} />, badge: workQueue.materialsDueNow },
  ]

  // bao-bi-tp: 5 tab cố định (tổng hợp vật tư, nhập/xuất, chuyền kiểm, đóng gói)
  // Scoped khác: ẩn materials.
  const baseTabs = (() => {
    if (isFamilyScope(scope, 'vat-tu-tp'))    return ALL_TABS.filter(t => ['materials','nhap-kho','xuat-kho','chuyen-tu-do','lich-su-kho','xuat-dan','diem-dan','vat-tu-van-phong','vat-tu-can-ve'].includes(t.id))
    // Phôi Sơn Hàn không được dùng "Chuyển kho tự do" (2026-09-15, quyết định nghiệp vụ) - họ chỉ
    // xuất sắt cho SX qua "Phân phối nội bộ" (xuat-sat), không tự ý chuyển vật tư đi kho khác.
    // Đợt 7: riêng kho Phôi mở "Chuyển kho" để chuyển đá cắt sang kho Hàn cùng xưởng (trang tự giới hạn kho đích).
    if (isOutsourceScope) return ALL_TABS.filter(t => ['phu-tai','nhap-kho','xuat-kho','warehouses','lich-su-kho'].includes(t.id))
    if (isFamilyScope(scope, 'phoi-son-han')) return ALL_TABS.filter(t => ['materials','nhap-kho','xuat-kho', ...(warehouseKindOf(scope) === 'PHOI' ? ['chuyen-tu-do'] : []),'lich-su-kho','xuat-sat','ton-doan','ton-manh','vat-tu-van-phong','vat-tu-can-ve'].includes(t.id))
    // Kho Gỗ: báo mảnh tổ gỗ (gửi KCS), tồn mảnh, chuyển mảnh đạt sang kho Thành phẩm (Xuất theo đơn hàng), sổ kho.
    if (isGoScope) return ALL_TABS.filter(t => ['to-go','ton-manh','warehouses','xuat-kho','lich-su-kho','vat-tu-van-phong','vat-tu-can-ve'].includes(t.id))
    if (isThanhPhamScope(scope)) return ALL_TABS.filter(t => ['materials','nhap-kho','xuat-kho','chuyen-tu-do','lich-su-kho','lap-rap','chuyen-kiem','dong-goi','vi-tri-kho','nhap-dan','vat-tu-van-phong','vat-tu-can-ve'].includes(t.id))
    if (scope) return ALL_TABS.filter(t => t.id !== 'materials')
    // 19/11/2026: tổng kho / Giám đốc (scope null) không có kho cụ thể -> bỏ 2 tab chỉ vẽ được với kho thành phẩm / vật tư TP
    // (trước đây hiện mục nhưng bấm vào trang trắng). Link ?p=nhap-dan|diem-dan không thuộc TABS -> isValidTab false -> về tab mặc định.
    // 01/12/2026: Giám đốc thuần không có kho -> không có phiếu xuất nào để xem: bỏ tab "Xuất theo đơn hàng".
    return ALL_TABS.filter(t => t.id !== 'nhap-dan' && t.id !== 'diem-dan' && !(viewOnlyDirector && t.id === 'xuat-kho'))
  })()

  // Gói 2 (08/12/2026): tài khoản có statsStages (thủ kho được giao nhập sản lượng thay công nhân) thêm mục "Nhập sản lượng".
  const canStatsEntry = canUseStatsEntry(user)
  // 26/12/2026: "Nhập bảng cắt" đứng ngay sau "Nhập sản lượng"; chỉ có khi BE bật nhập từ tool và tài khoản được nhập.
  const cutImport = useCutImportStatus()
  const TABS: typeof ALL_TABS = [
    ...(canStatsEntry ? [{ id: 'nhap-san-luong' as TabId, label: 'Nhập sản lượng', icon: <ClipboardList size={16} /> }] : []), // 10/12/2026: đứng đầu menu
    ...(cutImport.show ? [{ id: 'nhap-bang-cat' as TabId, label: 'Nhập bảng cắt', icon: <Scissors size={16} />, badge: cutImport.badge }] : []),
    ...(khoPhoi ? [{ id: 'kho-phoi' as TabId, label: 'Kho phôi', icon: <Warehouse size={16} /> }] : []),
    ...baseTabs,
  ]

  const defaultTab: TabId = isGoScope ? 'to-go' : isOutsourceScope ? 'phu-tai' : isFamilyScope(scope, 'vat-tu-tp') || isFamilyScope(scope, 'phoi-son-han') || isThanhPhamScope(scope) ? 'materials' : scope ? 'warehouses' : 'materials'
  // `p` trong query string - cho NotificationCenter mở đúng tab (vd PURCHASE_PROPOSAL_ITEM_RECEIVED
  // không gắn link vì đa vai trò, nhưng luồng "Hàng về" khác trong tương lai có thể trỏ tới đây) -
  // cùng cơ chế ProductionPlanApp/MfgApp/BossApp/PurchasingApp đã làm (mục 6.2/16 changelog
  // notification). Validate theo TABS đã lọc theo scope hiện tại - không dùng static TabId, vài
  // scope không có đủ mọi tab (vd 'materials' ẩn khi scope là 1 kho cụ thể).
  const [urlTab, setUrlTab] = useUrlState('p')
  const isValidTab = (v: string | null): v is TabId => !!v && TABS.some(t => t.id === v)
  const [tab, setTabState] = useState<TabId>(() => (isValidTab(urlTab) ? urlTab : defaultTab))
  const setTab = (id: TabId) => { setTabState(id); setUrlTab(id) }
  // Điều hướng TỪ BÊN NGOÀI (NotificationCenter gọi router.push('/?m=inbound_warehouse&p=...')).
  useEffect(() => {
    if (isValidTab(urlTab) && urlTab !== tab) setTabState(urlTab)
    // tonDoan: tab "Tồn đoạn" của thủ kho Hàn chỉ có sau khi hỏi BE xong - link ?p=ton-doan mở trước lúc đó phải vào lại đúng tab.
    // G-04 (11/12/2026): Vị trí kho / Tồn mảnh / Chuyền kiểm / Nhập sản lượng cũng chỉ có sau khi BE trả công tắc -> phải theo dõi cả các giá trị này, không thì F5 hoặc mở link ?p=vi-tri-kho bị rơi về Tổng hợp vật tư.
  }, [urlTab, tonDoan, khoPhoi, viTriKho, canStatsEntry, cutImport.show, scopeKind, canSeePacking, isGoScope, isOutsourceScope])
  // Nhãn chức vụ dưới chân sidebar
  const roleLabel = user?.role === 'BOSS'
    ? 'Giám đốc'
    // Đợt 7: 9 kho - hiện đúng tên kho của thủ kho (Kho Hàn Phước An...).
    : fixedWarehouseName(scope) ? `Thủ kho · ${fixedWarehouseName(scope)!.replace(/^Kho /, '')}`
    : isFamilyScope(scope, 'vat-tu-tp')    ? 'Thủ kho · Vật tư / TP'
    : isFamilyScope(scope, 'phoi-son-han') ? 'Thủ kho · Phôi Sơn Hàn'
    : isThanhPhamScope(scope) ? 'Thủ kho · Thành Phẩm'
    : scope ? `Thủ kho · ${scope}` : 'Thủ kho (tổng)'

  // G-07 (11/12/2026): menu chia nhóm có tiêu đề; thứ tự các mục TRONG nhóm giữ như cũ, nhãn không đổi.
  const GROUP_OF: Record<TabId, string> = {
    'nhap-san-luong': 'nhap-lieu', 'nhap-bang-cat': 'nhap-lieu', 'to-go': 'nhap-lieu', 'phu-tai': 'nhap-lieu', 'nhap-kho': 'nhap-xuat', 'xuat-kho': 'nhap-xuat', 'chuyen-tu-do': 'nhap-xuat', 'xuat-sat': 'nhap-xuat',
    'lap-rap': 'chuyen', 'chuyen-kiem': 'chuyen', 'dong-goi': 'chuyen', 'vi-tri-kho': 'chuyen', 'xuat-dan': 'chuyen', 'nhap-dan': 'chuyen', 'diem-dan': 'chuyen',
    'materials': 'ton', 'warehouses': 'ton', 'lich-su-kho': 'ton', 'ton-doan': 'ton', 'kho-phoi': 'ton', 'ton-manh': 'ton', 'vat-tu-van-phong': 'ton', 'vat-tu-can-ve': 'ton',
  }
  // Thứ tự nhóm (Lead 11/12): Nhập sản lượng đứng đầu như chốt 10/12; trang mặc định Tổng hợp vật tư ở nhóm kế tiếp.
  const GROUP_LABELS: { key: string; label: string }[] = [
    { key: 'nhap-lieu', label: 'Nhập liệu' },
    { key: 'ton', label: 'Tồn & tra cứu' },
    { key: 'nhap-xuat', label: 'Nhập / xuất' },
    { key: 'chuyen', label: 'Theo dõi chuyền' },
  ]
  const toItem = (t: (typeof TABS)[number]) => ({ id: t.id, label: t.label, icon: t.icon, badge: t.badge })
  // Menu ít hơn 6 mục thì không chia nhóm (không cần tiêu đề).
  const navGroups: ShellNavGroup[] = TABS.length >= 6
    ? GROUP_LABELS.map(g => ({ key: g.key, label: g.label, items: TABS.filter(t => GROUP_OF[t.id] === g.key).map(toItem) }))
    : [{ key: 'all', items: TABS.map(toItem) }]

  // F-11: tên kho đang làm = dòng phụ của khung; người giữ nhiều kho đổi kho ở chân menu (ô chọn cao 40 px, nhãn 12 px).
  const subtitle = scope ? safeWarehouseName(scope) : undefined
  const footerExtra = (user?.warehouseScopes?.length ?? 0) > 1 ? (
    <label style={{ display: 'block', fontSize: 12, color: 'var(--text3)' }}>
      Kho đang làm
      <select value={scope ?? ''} disabled={switchingKho}
        onChange={async e => {
          setSwitchingKho(true)
          try {
            await switchWarehouse(e.target.value)
            window.location.reload()
          } catch (err) {
            alert(errMsg(err))
            setSwitchingKho(false)
          }
        }}
        style={{ display: 'block', width: '100%', minHeight: 40, marginTop: 4, padding: '6px 8px', fontSize: 13, borderRadius: 8, border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text)' }}>
        {user!.warehouseScopes!.map(code => (
          <option key={code} value={code}>
            {safeWarehouseName(code)}
          </option>
        ))}
      </select>
    </label>
  ) : undefined

  // ── Main content ───────────────────────────────────────────────────────
  const content = (
      <>
        {/* Tổng hợp vật tư đọc thẳng danh mục Material theo ĐÚNG 1 kho cụ thể (warehouseCode =
            scope, không quy về kho gốc của gia đình) - các kho cùng họ (thanh-pham-2...) hoạt
            động độc lập, số liệu không gộp vào nhau (xem VatTuDashboardPage.tsx). scope null
            (Boss/Tổng kho) = xem toàn bộ mọi kho. */}
        {tab === 'materials'  && (isFamilyScope(scope, 'vat-tu-tp') || isFamilyScope(scope, 'phoi-son-han') || isThanhPhamScope(scope) || !scope) && (
          <MfgAllMaterialsPage warehouseCode={scope ?? undefined} />
        )}
        {tab === 'warehouses' && <MfgWarehousesPage groupKey={scope} />}
        {tab === 'nhap-kho'   && <NhapKhoPage lockedGroup={scope} readOnly={viewOnly} />}
        {/* Thủ kho luôn có scope (2026-08-28): form tạo tài khoản Admin bắt buộc chọn "Kho phụ trách"
            cho mọi nhân viên loại Kho (UsersPage.tsx validate 'Chọn kho phụ trách'). Riêng Giám đốc
            (scope null) vào được phân hệ này qua thẻ "Kho đầu vào" ở trang chọn phân hệ (BossApp có
            nút về từ 19/11/2026) nên nhánh scope null ở đây là thật: hiện thông báo thay vì "xuất kho"
            giả - trước đây render XuatKhoPage, 1 màn chỉ setState cục bộ, không hề gọi API (đã xoá,
            xem audit-2026-08-26-mua-hang-kho-toan-dien.html Vấn đề #2). */}
        {tab === 'xuat-kho'   && (scope
          ? <WarehouseXuatPage scope={scope} />
          : <div style={{ padding: 48, textAlign: 'center', color: 'var(--text3)', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, fontSize: 14 }}>
              Tài khoản không gán kho phụ trách cụ thể chưa có chức năng xuất kho — đăng nhập bằng
              tài khoản thủ kho của đúng kho cần xuất.
            </div>
        )}
        {tab === 'lich-su-kho' && (warehousesLoading
          ? <LoadingState />
          : !scope || myWarehouse
          ? <div>
              <BossPageHeader
                title="Lịch sử kho"
                subtitle={viewWarehouse && <>Toàn bộ bút toán nhập/xuất của <b>{viewWarehouse.name}</b> — mua hàng về, xuất cho sản xuất, chuyển kho nội bộ, phế liệu, điều chỉnh tay.</>}
              />
              {!scope && khoPicker}
              {viewWarehouse
                ? <>
                    <WarehouseLedgerHistory key={viewWarehouse.id} warehouseId={String(viewWarehouse.id)} warehouseCode={viewWarehouse.code} />
                  </>
                : <div style={chonKhoHint}>Chọn kho để xem.</div>}
            </div>
          : <div style={chonKhoHint}>
              Không tìm thấy kho phụ trách — liên hệ Admin kiểm tra lại tài khoản.
            </div>
        )}
        {tab === 'chuyen-tu-do' && <ChuyenKhoTuDoPage scope={scope} readOnly={viewOnly} />}
        {tab === 'xuat-sat'   && isFamilyScope(scope, 'phoi-son-han') && <PhanPhoiNoiBoPage />}
        {tab === 'ton-doan'   && scope && tonDoan && <KhoPhoiPage canStocktake lockedWarehouseCode={scope} />}
        {tab === 'kho-phoi'   && khoPhoi && <KhoPhoiPage />}
        {tab === 'ton-manh'   && scope && (scopeKind === 'SON' || isGoScope) && <KiemKeManhPage lockedWarehouseCode={scope} />}
        {tab === 'to-go'      && isGoScope && <ToGoBaoManhPage readOnly={viewOnly} />}
        {tab === 'phu-tai'    && isOutsourceScope && <PhuTaiNhapKhungPage readOnly={viewOnly} />}
        {tab === 'lap-rap'     && canSeePacking && <KhoLapRapPage warehouseScope={scope} readOnly={viewOnly} />}
        {tab === 'chuyen-kiem' && canSeePacking && <KhoChuyenKiemPage warehouseScope={scope} readOnly={viewOnly} />}
        {tab === 'dong-goi'    && canSeePacking && <KhoDongGoiPage warehouseScope={scope} readOnly={viewOnly} />}
        {tab === 'vi-tri-kho'  && viTriKho && <ViTriKhoPage />}
        {/* Nghiệp vụ 09/11/2026: kho Phụ kiện không xuất mảnh nữa (mảnh xuất đan từ kho Sơn - Phân phối nội bộ > Xuất đan) - chỉ
            lập phiếu dây, gỗ, đinh, nút kèm. Tổng kho xem tiến độ xuất đan (chỉ đọc). */}
        {tab === 'xuat-dan'   && isFamilyScope(scope, 'vat-tu-tp')   && <KhoVatTuKemDanPage />}
        {tab === 'xuat-dan'   && scope === null                      && <KhoXuatDanPage readOnly />}
        {tab === 'nhap-dan'   && isThanhPhamScope(scope) && <KhoNhapDanPage warehouseScope={scope} />}
        {tab === 'diem-dan'   && isFamilyScope(scope, 'vat-tu-tp')   && <QuanLyDiemDanPage />}
        {tab === 'vat-tu-can-ve' && <VatTuCanVePage />}
        {tab === 'nhap-san-luong' && canStatsEntry && <StatsEntryPage />}
        {tab === 'nhap-bang-cat' && cutImport.show && <CutImportPage onOpenStock={() => setTab(khoPhoi ? 'kho-phoi' : 'ton-doan')} />}
        {tab === 'vat-tu-van-phong' && (scope
          ? <OfficeSuppliesPage warehouseCode={scope} />
          : <>
              {khoPicker}
              {/* Không gắn kho thì BE chặn mọi thao tác ghi văn phòng phẩm -> chỉ xem. */}
              {viewWarehouse
                ? <OfficeSuppliesPage key={viewWarehouse.code} warehouseCode={viewWarehouse.code} readOnly />
                : <div style={chonKhoHint}>Chọn kho để xem.</div>}
            </>
        )}
      </>
  )

  return (
    <AppShell module="inbound_warehouse" subtitle={subtitle} moduleIcon={<Warehouse size={18} />}
      groups={navGroups} activeId={tab} onSelect={id => { if (id === tab) setTab(id as TabId); else runGuarded(() => setTab(id as TabId)) }} onBack={onBack && (() => runGuarded(onBack))} roleLabel={roleLabel}
      footerExtra={footerExtra} topSlot={scope !== null ? <FloorStoppedBanner /> : undefined}>
      {content}
    </AppShell>
  )
}
