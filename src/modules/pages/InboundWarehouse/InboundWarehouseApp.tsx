import { useEffect, useState, useCallback } from 'react'
import FloorStoppedBanner from '../../../components/FloorStoppedBanner'
import { useCloseNavOnNotification } from '../../../hooks/useCloseNavOnNotification'
import { LogOut, Grid, Boxes, Warehouse, ArrowDownToLine, ArrowUpFromLine, ClipboardCheck, Box, BarChart3, MapPin, Share2, History, ArrowLeftRight, PenLine, PackageCheck, Menu, X, Scissors, LayoutGrid, Layers, ClipboardList } from 'lucide-react'
import { useAuth } from '../../../context/AuthContext'
import { useIsCompact, useIsMobile } from '../../../hooks/useMediaQuery'
import { useUrlState } from '../../../hooks/useUrlState'
import { useFetch } from '../../../hooks/useFetch'
import { useWorkQueue } from '../../../context/WorkQueueContext'
import { getWarehouses } from '../../../services/api'
import WarehouseLedgerHistory from '../../../components/WarehouseLedgerHistory'
import NotificationCenter from '../../../components/NotificationCenter'
import LoadingState from '../../../components/LoadingState'
import { pageTitle, pageSubtitle } from '../../../styles/typography'
// Tái dùng nguyên các màn kho đã có (trước đây nằm trong MES) — KHÔNG viết lại logic.
import MfgWarehousesPage from '../Manufacturing/MfgWarehousesPage'
import { isFamilyScope, isThanhPhamScope } from '../../../utils/warehouseFamily'
import { fixedWarehouseName, warehouseKindOf } from '../../../utils/warehouseKinds'
import MfgAllMaterialsPage from '../Manufacturing/MfgAllMaterialsPage'
import NhapKhoPage from '../Manufacturing/NhapKhoPage'
import KhoChuyenKiemPage from './KhoChuyenKiemPage'
import KhoDongGoiPage from './KhoDongGoiPage'
import ViTriKhoPage from './viTriKho/ViTriKhoPage'
import { useViTriKhoEnabled } from '../../../hooks/useViTriKhoEnabled'
import { useSegmentStocktakeKinds } from '../../../hooks/useSegmentStocktakeKinds'
import WarehouseXuatPage from './WarehouseXuatPage'
import PhanPhoiNoiBoPage from './PhanPhoiNoiBoPage'
import KhoPhoiPage from '../Phoi/KhoPhoiPage'
import KiemKeManhPage from './KiemKeManhPage'
import StatsEntryPage from '../StatsEntry/StatsEntryPage'
import { canUseStatsEntry } from '../StatsEntry/statsEntryModel'
import KhoXuatDanPage from './KhoXuatDanPage'
import KhoVatTuKemDanPage from './KhoVatTuKemDanPage'
import KhoNhapDanPage from './KhoNhapDanPage'
import QuanLyDiemDanPage from '../Manufacturing/QuanLyDiemDanPage'
import ChuyenKhoTuDoPage from './ChuyenKhoTuDoPage'
import OfficeSuppliesPage from './OfficeSuppliesPage'
import VatTuCanVePage from '../MaterialsDue/VatTuCanVePage'
import ThemeToggle from '../../../components/ThemeToggle'
import { switchWarehouse } from '../../../services/auth-api'
import { errMsg } from '../../../utils/errors'
import { canWriteWarehouse, isViewOnlyDirector } from '../../../utils/writeAccess'
import ChonKhoXem, { chonKhoHint } from './ChonKhoXem'
import { docKhoDaChon, khoDangXem, khoThat, luuKhoDaChon } from './chonKhoModel'

interface InboundWarehouseAppProps {
  onBack?: () => void // chỉ truyền nếu user có nhiều phân hệ; thủ kho thuần → khóa trong card này
}

// Phân hệ "Kho đầu vào" — gom toàn bộ thao tác kho của Thủ kho (WAREHOUSE_STAFF không mfgRole).
// Theme tím #4527A0 khớp màu card trong ModuleSelector.
const ACCENT = 'var(--fg-4527a0)'
const ACCENT_BG = 'var(--bg-ede7f6)'

export default function InboundWarehouseApp({ onBack }: InboundWarehouseAppProps) {
  const { user, logout } = useAuth()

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

  type TabId = 'materials' | 'warehouses' | 'nhap-kho' | 'xuat-kho' | 'chuyen-tu-do' | 'lich-su-kho' | 'xuat-sat' | 'chuyen-kiem' | 'dong-goi' | 'xuat-dan' | 'nhap-dan' | 'diem-dan' | 'vat-tu-van-phong' | 'vat-tu-can-ve' | 'ton-doan' | 'ton-manh' | 'vi-tri-kho' | 'nhap-san-luong'
  // Vị trí kho Thành phẩm (25/11/2026, VI_TRI_KHO_ENABLED): tab chỉ hiện cho thủ kho Thành phẩm khi BE bật công tắc.
  const viTriKho = useViTriKhoEnabled() === true && isThanhPhamScope(scope)
  // Tồn đoạn + kiểm kê đoạn: kho Phôi luôn có; kho Hàn chỉ khi BE bật giao nhận giữa tổ (đoạn giao sang kho Hàn bằng phiếu).
  const stocktakeKinds = useSegmentStocktakeKinds()
  const scopeKind = warehouseKindOf(scope)
  const tonDoan = scopeKind === 'PHOI' || (scopeKind === 'HAN' && !!stocktakeKinds?.includes('HAN'))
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
    // Tồn mảnh + kiểm kê mảnh (28/11/2026 - nghiệp vụ 27/11: Sơn chỉ đếm mảnh): thủ kho Sơn.
    ...(scopeKind === 'SON' ? [{ id: 'ton-manh' as TabId, label: 'Tồn mảnh', icon: <Layers size={16} /> }] : []),
    ...(canSeePacking ? [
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
    if (isFamilyScope(scope, 'phoi-son-han')) return ALL_TABS.filter(t => ['materials','nhap-kho','xuat-kho', ...(warehouseKindOf(scope) === 'PHOI' ? ['chuyen-tu-do'] : []),'lich-su-kho','xuat-sat','ton-doan','ton-manh','vat-tu-van-phong','vat-tu-can-ve'].includes(t.id))
    if (isThanhPhamScope(scope)) return ALL_TABS.filter(t => ['materials','nhap-kho','xuat-kho','chuyen-tu-do','lich-su-kho','chuyen-kiem','dong-goi','vi-tri-kho','nhap-dan','vat-tu-van-phong','vat-tu-can-ve'].includes(t.id))
    if (scope) return ALL_TABS.filter(t => t.id !== 'materials')
    // 19/11/2026: tổng kho / Giám đốc (scope null) không có kho cụ thể -> bỏ 2 tab chỉ vẽ được với kho thành phẩm / vật tư TP
    // (trước đây hiện mục nhưng bấm vào trang trắng). Link ?p=nhap-dan|diem-dan không thuộc TABS -> isValidTab false -> về tab mặc định.
    // 01/12/2026: Giám đốc thuần không có kho -> không có phiếu xuất nào để xem: bỏ tab "Xuất theo đơn hàng".
    return ALL_TABS.filter(t => t.id !== 'nhap-dan' && t.id !== 'diem-dan' && !(viewOnlyDirector && t.id === 'xuat-kho'))
  })()

  // Gói 2 (08/12/2026): tài khoản có statsStages (thủ kho được giao nhập sản lượng thay công nhân) thêm mục "Nhập sản lượng".
  const canStatsEntry = canUseStatsEntry(user)
  const TABS: typeof ALL_TABS = canStatsEntry
    ? [{ id: 'nhap-san-luong' as TabId, label: 'Nhập sản lượng', icon: <ClipboardList size={16} /> }, ...baseTabs] // 10/12/2026: đứng đầu menu
    : baseTabs

  const defaultTab: TabId = isFamilyScope(scope, 'vat-tu-tp') || isFamilyScope(scope, 'phoi-son-han') || isThanhPhamScope(scope) ? 'materials' : scope ? 'warehouses' : 'materials'
  // `p` trong query string - cho NotificationCenter mở đúng tab (vd PURCHASE_PROPOSAL_ITEM_RECEIVED
  // không gắn link vì đa vai trò, nhưng luồng "Hàng về" khác trong tương lai có thể trỏ tới đây) -
  // cùng cơ chế ProductionPlanApp/MfgApp/BossApp/PurchasingApp đã làm (mục 6.2/16 changelog
  // notification). Validate theo TABS đã lọc theo scope hiện tại - không dùng static TabId, vài
  // scope không có đủ mọi tab (vd 'materials' ẩn khi scope là 1 kho cụ thể).
  const [urlTab, setUrlTab] = useUrlState('p')
  const isValidTab = (v: string | null): v is TabId => !!v && TABS.some(t => t.id === v)
  const [tab, setTabState] = useState<TabId>(() => (isValidTab(urlTab) ? urlTab : defaultTab))
  // Màn hình hẹp (< 900px): sidebar ẩn thành drawer mở qua nút ☰ - cùng idiom SalesApp/PurchasingApp/MfgApp.
  const isCompact = useIsCompact()
  const isMobile = useIsMobile()
  const [drawerOpen, setDrawerOpen] = useState(false)
  const closeNav = useCallback(() => setDrawerOpen(false), [])
  useCloseNavOnNotification(closeNav)
  const setTab = (id: TabId) => { setTabState(id); setUrlTab(id); setDrawerOpen(false) }
  // Điều hướng TỪ BÊN NGOÀI (NotificationCenter gọi router.push('/?m=inbound_warehouse&p=...')).
  useEffect(() => {
    if (isValidTab(urlTab) && urlTab !== tab) setTabState(urlTab)
    // tonDoan: tab "Tồn đoạn" của thủ kho Hàn chỉ có sau khi hỏi BE xong - link ?p=ton-doan mở trước lúc đó phải vào lại đúng tab.
  }, [urlTab, tonDoan])
  const navBtn = (active: boolean): React.CSSProperties => ({
    display: 'flex', alignItems: 'center', gap: 9, width: '100%',
    padding: isCompact ? '11px 10px' : '8px 10px', marginBottom: 2, border: 'none', borderRadius: 'var(--radius)',
    background: active ? ACCENT_BG : 'transparent',
    color: active ? ACCENT : 'var(--text2)',
    fontWeight: active ? 600 : 400,
    fontSize: 13, textAlign: 'left', cursor: 'pointer', transition: 'background .1s',
  })
  // Nhãn chức vụ dưới chân sidebar
  const roleLabel = user?.role === 'BOSS'
    ? 'Giám đốc'
    // Đợt 7: 9 kho - hiện đúng tên kho của thủ kho (Kho Hàn Phước An...).
    : fixedWarehouseName(scope) ? `Thủ kho · ${fixedWarehouseName(scope)!.replace(/^Kho /, '')}`
    : isFamilyScope(scope, 'vat-tu-tp')    ? 'Thủ kho · Vật tư / TP'
    : isFamilyScope(scope, 'phoi-son-han') ? 'Thủ kho · Phôi Sơn Hàn'
    : isThanhPhamScope(scope) ? 'Thủ kho · Thành Phẩm'
    : scope ? `Thủ kho · ${scope}` : 'Thủ kho (tổng)'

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
            <div style={{ fontWeight: 700, fontSize: 14, flex: 1 }}>Kho đầu vào</div>
            {isCompact && (
              <button onClick={() => setDrawerOpen(false)} aria-label="Đóng menu" style={{ padding: 4, background: 'transparent', border: 'none', display: 'flex' }}>
                <X size={18} />
              </button>
            )}
          </div>
          <div style={{ fontSize: 11, color: 'var(--text3)' }}>Đông Nam Á Corp</div>
        </div>

        <nav style={{ flex: 1, padding: '4px 8px', overflowY: 'auto' }}>
          {TABS.map(t => {
            const active = tab === t.id
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                style={navBtn(active)}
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
          {/* Đợt 7 (9 kho): người giữ nhiều kho (vd kho Phôi + kho Hàn) đổi kho đang làm - BE cấp token mới, tải lại trang. */}
          {(user?.warehouseScopes?.length ?? 0) > 1 && (
            <label style={{ display: 'block', marginBottom: 8, fontSize: 10, color: 'var(--text3)' }}>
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
                style={{ display: 'block', width: '100%', marginTop: 3, padding: '4px 6px', fontSize: 12, borderRadius: 6, border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text)' }}>
                {user!.warehouseScopes!.map(code => (
                  <option key={code} value={code}>
                    {safeWarehouseName(code)}
                  </option>
                ))}
              </select>
            </label>
          )}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <div style={{
              width: 28, height: 28, flexShrink: 0, borderRadius: '50%',
              background: ACCENT_BG, color: ACCENT,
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
            {/* 05/12 (V11): chỉ hiện ở sidebar desktop; khổ hẹp sidebar là nội dung ngăn kéo (đang animation transform → panel chuông
                lệch), chuông nằm ở thanh trên (cùng cách AdminApp). */}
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
        {scope !== null && <FloorStoppedBanner />}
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
              <h2 style={{ ...pageTitle, marginBottom: 2 }}>Lịch sử kho</h2>
              {!scope && khoPicker}
              {viewWarehouse
                ? <>
                    <p style={{ ...pageSubtitle, marginBottom: 'var(--space-4)' }}>
                      Toàn bộ bút toán nhập/xuất của <b>{viewWarehouse.name}</b> — mua hàng về, xuất cho sản
                      xuất, chuyển kho nội bộ, phế liệu, điều chỉnh tay.
                    </p>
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
        {tab === 'ton-manh'   && scope && scopeKind === 'SON' && <KiemKeManhPage lockedWarehouseCode={scope} />}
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

  if (!isCompact) {
    return (
      <div style={{ display: 'flex', height: '100vh', overflow: 'hidden' }}>
        {sidebar}
        <div style={{ flex: 1, minWidth: 0, overflow: 'auto', padding: 'var(--space-6) var(--space-7)' }}>{content}</div>
      </div>
    )
  }

  const activeLabel = TABS.find(t => t.id === tab)?.label
  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100dvh', overflow: 'hidden' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', background: 'var(--surface)', borderBottom: '1px solid var(--border)', flexShrink: 0 }}>
        <button onClick={() => setDrawerOpen(true)} aria-label="Mở menu" style={{ padding: 6, background: 'transparent', border: 'none', display: 'flex' }}>
          <Menu size={20} />
        </button>
        <div style={{ fontWeight: 700, fontSize: 14, flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          Kho {activeLabel && <span style={{ color: 'var(--text3)', fontWeight: 400 }}>· {activeLabel}</span>}
        </div>
        <NotificationCenter color="var(--text3)" />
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

