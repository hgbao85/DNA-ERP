'use client'
import { useEffect, useState } from 'react'
import { LayoutDashboard, Package, CalendarClock, CalendarDays, Warehouse, ClipboardCheck, Zap, PackageX, ShieldAlert, Ban, Users, ShoppingCart, Factory, ArrowUpRight } from 'lucide-react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useUrlState, useUrlParamValue } from '../../../hooks/useUrlState'
import { useWorkQueue } from '../../../context/WorkQueueContext'
import AppShell, { type ShellNavGroup } from '../../../components/shell/AppShell'
import SKUReviewPage from '../ProductionPlan/SKUReviewPage'
import SKUListPage from '../ProductionPlan/SKUListPage'
import VatTuDashboardPage from '../ProductionPlan/VatTuDashboardPage'
import ThongKePagePlan from '../Manufacturing/ThongKePagePlan'
import MfgWarehousesPage from '../Manufacturing/MfgWarehousesPage'
import StageDailyPage from '../Floor/StageDailyPage' // 02/12: Sếp xem Tiến độ theo ngày ngay trong menu Giám đốc
import LenhSXPage from '../ProductionPlan/LenhSXPage'
import DuyetDoiMocPage from './DuyetDoiMocPage' // Phần A – Đợt 9
import DuyetHuyLenhPage from './DuyetHuyLenhPage' // Huỷ lệnh theo SKU 23/11
import ThieuVatTuView from '../MaterialsDue/ThieuVatTuView' // 10/12: Sếp xem "Thiếu theo ngày" ngay trong menu Giám đốc (chỉ xem)
import QlsxKcsPhoiStats from '../Floor/QlsxKcsPhoiStats' // 10/12: Sếp xem "Lỗi KCS Phôi" ngay trong menu Giám đốc
import XemNhanhPage from './XemNhanhPage' // 10/12: trang mặc định của Giám đốc
import DaTuChoiPage from './DaTuChoiPage' // 10/12: xem lại lệnh / SKU đã từ chối
import { BossPageHeader, UnderlineTabs } from './bossUi'
import { BOSS_NAV, BOSS_NAV_GROUPS, BOSS_OTHER_MODULES, bossMenuQuery, buildBossQuery, isBossPage, resolveBossPage, type BossPage, type BossTarget, type BossLinkTarget } from './bossModel'


type Page           = BossPage
type ChoDuyetFilter = 'sku-moi' | 'lenh-sx' | 'doi-moc' | 'huy-lenh' // Phần A – Đợt 9: thêm 'doi-moc'; 23/11: 'huy-lenh'
const isChoDuyetFilter = (v: string | null): v is ChoDuyetFilter => v === 'sku-moi' || v === 'lenh-sx' || v === 'doi-moc' || v === 'huy-lenh'
const isPage = (v: string | null): v is Page => isBossPage(v)


// ── Tổng hợp chờ duyệt section ────────────────────────────────────────────────

// Mục "So sánh giá" đã gỡ 2026-08-27: Sếp chốt việc so sánh giá + duyệt mua diễn ra NGOÀI phần
// mềm (phiếu Excel in ra, ký tay). Mua hàng tự tải file đã ký lên ở màn "Lệnh mua vật tư" - không
// còn bước nào của Sếp trong hệ thống cho đề xuất mua. 2 mục còn lại không liên quan, giữ nguyên.
// `short`: nhãn ngắn ở điện thoại để 4 tab nằm 1 hàng (giao diện 11/12).
const CHO_DUYET_FILTERS: { key: ChoDuyetFilter; label: string; short: string }[] = [
  { key: 'sku-moi',    label: 'SKU mới',         short: 'SKU mới'  },
  { key: 'lenh-sx',     label: 'Lệnh sản xuất',   short: 'Lệnh SX'  },
  { key: 'doi-moc',     label: 'Đổi mốc lệnh SX', short: 'Đổi mốc'  }, // Phần A – Đợt 9
  { key: 'huy-lenh',    label: 'Huỷ lệnh SX',     short: 'Huỷ lệnh' }, // Huỷ lệnh theo SKU 23/11
]

function ChoDuyetSection({ skuBadge, lenhSxBadge, doiMocBadge, huyLenhBadge, initialFilter }: { skuBadge?: number; lenhSxBadge?: number; doiMocBadge?: number; huyLenhBadge?: number; initialFilter?: ChoDuyetFilter }) {
  // Phần A – Đợt 9: nút lọc đọc / ghi URL (`filter`) để link thông báo `filter=doi-moc` mở đúng mục.
  const [urlFilter, setUrlFilter] = useUrlState('filter')
  // `initialFilter`: nhảy từ Xem nhanh - URL chưa kịp có `filter` ở lần vẽ đầu nên lấy từ đích bấm (không nháy "SKU mới").
  const startFilter: ChoDuyetFilter | null = isChoDuyetFilter(urlFilter) ? urlFilter : (initialFilter ?? null)
  const [filter, setFilterState] = useState<ChoDuyetFilter>(startFilter ?? 'sku-moi')
  // Người dùng/đường link đã chọn tab thì không tự đổi nữa (test tay 09/11 điểm 16).
  const [picked, setPicked] = useState(startFilter !== null)
  const setFilter = (f: ChoDuyetFilter) => { setPicked(true); setFilterState(f); setUrlFilter(f) }
  useEffect(() => { if (isChoDuyetFilter(urlFilter)) { setPicked(true); setFilterState(urlFilter) } }, [urlFilter])
  // Mặc định mở tab ĐẦU TIÊN có việc chờ (số đếm về trễ thì chuyển khi có số); không tab nào có việc thì giữ 'SKU mới'.
  useEffect(() => {
    if (picked) return
    const first = CHO_DUYET_FILTERS.find(f => ({ 'sku-moi': skuBadge, 'lenh-sx': lenhSxBadge, 'doi-moc': doiMocBadge, 'huy-lenh': huyLenhBadge }[f.key] ?? 0) > 0)
    if (first) setFilterState(first.key)
  }, [picked, skuBadge, lenhSxBadge, doiMocBadge, huyLenhBadge])
  // Bấm thông báo mở thẳng đúng mục (focus=<entityType>:<id>): mục nằm ở tab con nào thì mở tab đó, không thì
  // dòng cần nháy sáng không được render. SKU chờ duyệt -> 'SKU mới'; PI chờ duyệt -> 'Lệnh sản xuất'.
  const focusHint = useUrlParamValue('focus')
  useEffect(() => {
    if (focusHint?.startsWith('PRODUCTION_INVOICE')) setFilter('lenh-sx')
    else if (focusHint?.startsWith('SKU')) setFilter('sku-moi')
  }, [focusHint])
  const badgeByKey: Record<ChoDuyetFilter, number | undefined> = { 'sku-moi': skuBadge, 'lenh-sx': lenhSxBadge, 'doi-moc': doiMocBadge, 'huy-lenh': huyLenhBadge }

  return (
    <div>
      <BossPageHeader
        title="Tổng hợp chờ duyệt"
        subtitle={`Việc đang chờ Giám đốc quyết · ${(skuBadge ?? 0) + (lenhSxBadge ?? 0) + (doiMocBadge ?? 0) + (huyLenhBadge ?? 0)} việc`}
      />
      <UnderlineTabs
        ariaLabel="Loại việc chờ duyệt"
        items={CHO_DUYET_FILTERS.map(f => ({ key: f.key, label: f.label, shortLabel: f.short === f.label ? undefined : f.short, badge: badgeByKey[f.key] }))}
        value={filter}
        onChange={setFilter}
      />

      {filter === 'sku-moi'    && <SKUReviewPage embedded />}
      {filter === 'lenh-sx'     && <LenhSXPage embedded />}
      {filter === 'doi-moc'     && <DuyetDoiMocPage />}
      {filter === 'huy-lenh'    && <DuyetHuyLenhPage />}
    </div>
  )
}

// ── Main app ──────────────────────────────────────────────────────────────────

// Thứ tự + nhãn lấy từ BOSS_NAV (bossModel.ts, có test); ở đây chỉ gắn biểu tượng.
// 02/12: "Tiến độ theo ngày" - trước đây Sếp phải chuyển sang phân hệ Sản xuất mới thấy màn này.
// 10/12: thêm Xem nhanh (đầu menu), Thiếu theo ngày, Lỗi KCS Phôi, Đã từ chối.
const NAV_ICONS: Record<Page, React.ReactNode> = {
  'xem-nhanh':         <Zap             size={16} />,
  'cho-duyet':         <ClipboardCheck  size={16} />,
  'thong-ke':          <CalendarClock   size={16} />,
  'tien-do-theo-ngay': <CalendarDays    size={16} />,
  'sku-list':          <LayoutDashboard size={16} />,
  'vat-tu':            <Package         size={16} />,
  'thieu-theo-ngay':   <PackageX        size={16} />,
  'kho':               <Warehouse       size={16} />,
  'loi-kcs-phoi':      <ShieldAlert     size={16} />,
  'da-tu-choi':        <Ban             size={16} />,
}
const NAV_ITEMS: { id: Page; label: string; group: string; icon: React.ReactNode }[] = BOSS_NAV.map(n => ({ ...n, icon: NAV_ICONS[n.id] }))
// Biểu tượng nhóm "Phân hệ khác" (cùng biểu tượng thẻ của trang chọn phân hệ cũ).
const OTHER_MODULE_ICONS: Record<(typeof BOSS_OTHER_MODULES)[number]['id'], React.ReactNode> = {
  sales:             <Users         size={16} />,
  production_plan:   <LayoutDashboard size={16} />,
  purchasing:        <ShoppingCart  size={16} />,
  inbound_warehouse: <Package       size={16} />,
  production:        <Factory       size={16} />,
}

// `onBack`: giữ cho tương thích (không còn trang chọn phân hệ - 11/12/2026 page.tsx không truyền nữa).
// `onOpenModule`: mở phân hệ khác (nhóm "Phân hệ khác" cuối menu) - chỉ truyền khi là Giám đốc thuần.
export default function BossApp({ onOpenModule }: { onBack?: () => void; onOpenModule?: (mod: string) => void } = {}) {
  // `p` trong query string - cho NotificationCenter mở đúng tab (vd SKU_SENT_TO_BOSS trỏ tới
  // module 'boss' + page 'cho-duyet', xem notification-types.ts bên BE) - cùng cơ chế
  // ProductionPlanApp/MfgApp đã làm (mục 6.2/12/12.5.B changelog notification 2026-09-25/26).
  const [urlPage] = useUrlState('p')
  // 10/12: không có / sai `?p=` thì vào "Xem nhanh" (mục đầu menu).
  const [page, setPageState]  = useState<Page>(() => resolveBossPage(urlPage))
  // Badge "việc chờ tôi" (changelog notification 2026-09-25 mục 6.3/27) - 'cho-duyet' gộp cả 2 loại
  // (SKU mới + Lệnh SX) vì đây là 1 mục menu DUY NHẤT, tách lại thành 2 badge riêng ở đúng 2 nút lọc
  // bên trong (xem ChoDuyetSection/CHO_DUYET_FILTERS).
  const { counts: workQueue } = useWorkQueue()
  const choDuyetBadge = (workQueue.bossSkuApproval ?? 0) + (workQueue.bossProductionApproval ?? 0) + (workQueue.bossDeadlineChange ?? 0) + (workQueue.bossOrderCancel ?? 0) // Phần A – Đợt 9; 23/11 huỷ lệnh
  const badgeByPage: Partial<Record<Page, number>> = { 'cho-duyet': choDuyetBadge }
  // Bấm menu: bỏ hết tham số của trang trước (filter, view, focus...), chỉ giữ `m` và `p`.
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const [jumpFilter, setJumpFilter] = useState<ChoDuyetFilter | undefined>(undefined)
  const selectPage = (id: Page) => {
    setJumpFilter(undefined)
    setPageState(id)
    router.replace(`${pathname}?${bossMenuQuery(searchParams.toString(), id)}`, { scroll: false })
  }
  // Nhảy từ thẻ Xem nhanh sang màn chi tiết: đặt `p` + `filter` / `view` trong MỘT lần đổi URL (2 lần `useUrlState` riêng sẽ đè nhau).
  // Đích có `href` là màn của phân hệ khác (vd Vật tư cần về): đi thẳng tới đường dẫn đó.
  const goTo = (t: BossTarget | BossLinkTarget) => {
    if ('href' in t) { router.push(t.href); return }
    setJumpFilter(t.filter)
    setPageState(t.page)
    const qs = buildBossQuery(searchParams.toString(), t)
    router.replace(`${pathname}?${qs}`, { scroll: false })
  }
  // Điều hướng TỪ BÊN NGOÀI (NotificationCenter gọi router.push('/?m=boss&p=...') từ sâu trong
  // cây) - đổi tab theo urlPage khi nó đổi và khác tab hiện tại.
  useEffect(() => {
    if (isPage(urlPage) && urlPage !== page) setPageState(urlPage)
  }, [urlPage])

  // Khung dùng chung (AppShell): menu trái + thanh trên + chân tài khoản; ở đây chỉ khai báo nhóm mục.
  const groups: ShellNavGroup[] = BOSS_NAV_GROUPS.map(g => ({
    key: g.key,
    label: g.label,
    items: NAV_ITEMS.filter(n => n.group === g.key).map(n => ({ id: n.id, label: n.label, icon: n.icon, badge: badgeByPage[n.id] })),
  }))
  if (onOpenModule) {
    groups.push({
      key: 'phan-he-khac',
      label: 'Phân hệ khác',
      items: BOSS_OTHER_MODULES.map(m => ({ id: `mod:${m.id}`, label: m.label, icon: OTHER_MODULE_ICONS[m.id], title: `Mở phân hệ ${m.label}`, trailing: <ArrowUpRight size={14} color="var(--text3)" aria-hidden /> })),
    })
  }
  const onShellSelect = (id: string) => {
    if (id.startsWith('mod:')) { onOpenModule?.(id.slice(4)); return }
    selectPage(id as Page)
  }

  const content = (
    <>
      {page === 'xem-nhanh' && <XemNhanhPage onNavigate={goTo} />}
      {page === 'cho-duyet' && <ChoDuyetSection skuBadge={workQueue.bossSkuApproval} lenhSxBadge={workQueue.bossProductionApproval} doiMocBadge={workQueue.bossDeadlineChange} huyLenhBadge={workQueue.bossOrderCancel} initialFilter={jumpFilter} />}
      {page === 'thong-ke'  && <ThongKePagePlan />}
      {page === 'tien-do-theo-ngay' && <StageDailyPage fixedStage={null} />}
      {page === 'sku-list'  && <SKUListPage readOnly />}
      {page === 'vat-tu'    && <VatTuDashboardPage />}
      {page === 'thieu-theo-ngay' && <ThieuVatTuView />}
      {page === 'kho'       && <MfgWarehousesPage />}
      {page === 'loi-kcs-phoi' && <QlsxKcsPhoiStats />}
      {page === 'da-tu-choi' && <DaTuChoiPage />}
    </>
  )

  return (
    <AppShell
      module="boss"
      moduleIcon={<LayoutDashboard size={18} />}
      roleLabel="Giám đốc"
      groups={groups}
      activeId={page}
      onSelect={onShellSelect}
    >
      {content}
    </AppShell>
  )
}
