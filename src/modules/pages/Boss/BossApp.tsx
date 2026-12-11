'use client'
import { useCloseNavOnNotification } from '../../../hooks/useCloseNavOnNotification'
import { useEffect, useState, useCallback } from 'react'
import { Grid, LayoutDashboard, Package, LogOut, CalendarClock, CalendarDays, Warehouse, ClipboardCheck, Menu, X, Zap, PackageX, ShieldAlert, Ban, Users, ShoppingCart, Factory, ArrowUpRight } from 'lucide-react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useAuth } from '../../../context/AuthContext'
import { useIsCompact, useIsMobile } from '../../../hooks/useMediaQuery'
import { useUrlState, useUrlParamValue } from '../../../hooks/useUrlState'
import { useWorkQueue } from '../../../context/WorkQueueContext'
import NotificationCenter from '../../../components/NotificationCenter'
import SKUReviewPage from '../ProductionPlan/SKUReviewPage'
import SKUListPage from '../ProductionPlan/SKUListPage'
import VatTuDashboardPage from '../ProductionPlan/VatTuDashboardPage'
import ThongKePagePlan from '../Manufacturing/ThongKePagePlan'
import MfgWarehousesPage from '../Manufacturing/MfgWarehousesPage'
import StageDailyPage from '../Floor/StageDailyPage' // 02/12: Sếp xem Tiến độ theo ngày ngay trong menu Giám đốc
import LenhSXPage from '../ProductionPlan/LenhSXPage'
import DuyetDoiMocPage from './DuyetDoiMocPage' // Phần A – Đợt 9
import DuyetHuyLenhPage from './DuyetHuyLenhPage' // Huỷ lệnh theo SKU 23/11
import ThemeToggle from '../../../components/ThemeToggle'
import ThieuVatTuView from '../MaterialsDue/ThieuVatTuView' // 10/12: Sếp xem "Thiếu theo ngày" ngay trong menu Giám đốc (chỉ xem)
import QlsxKcsPhoiStats from '../Floor/QlsxKcsPhoiStats' // 10/12: Sếp xem "Lỗi KCS Phôi" ngay trong menu Giám đốc
import XemNhanhPage from './XemNhanhPage' // 10/12: trang mặc định của Giám đốc
import DaTuChoiPage from './DaTuChoiPage' // 10/12: xem lại lệnh / SKU đã từ chối
import { sectionLabel } from '../../../styles/typography'
import { BossPageHeader, CountBadge, UnderlineTabs, BOSS_ACCENT, BOSS_ACCENT_BG } from './bossUi'
import { BOSS_NAV, BOSS_NAV_GROUPS, BOSS_OTHER_MODULES, bossMenuQuery, buildBossQuery, isBossPage, resolveBossPage, type BossPage, type BossTarget, type BossLinkTarget } from './bossModel'


const ACCENT    = BOSS_ACCENT
const ACCENT_BG = BOSS_ACCENT_BG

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

      {filter === 'sku-moi'    && <SKUReviewPage />}
      {filter === 'lenh-sx'     && <LenhSXPage />}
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
export default function BossApp({ onBack, onOpenModule }: { onBack?: () => void; onOpenModule?: (mod: string) => void } = {}) {
  const { user, logout } = useAuth()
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
  // Màn hình hẹp (< 900px): sidebar ẩn thành drawer mở qua nút ☰ - cùng idiom SalesApp/PurchasingApp/ProductionPlanApp.
  const isCompact = useIsCompact()
  const isMobile  = useIsMobile()
  const [drawerOpen, setDrawerOpen] = useState(false)
  const closeNav = useCallback(() => setDrawerOpen(false), [])
  useCloseNavOnNotification(closeNav)
  // Bấm menu: bỏ hết tham số của trang trước (filter, view, focus...), chỉ giữ `m` và `p`.
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const [jumpFilter, setJumpFilter] = useState<ChoDuyetFilter | undefined>(undefined)
  const selectPage = (id: Page) => {
    setJumpFilter(undefined)
    setPageState(id)
    router.replace(`${pathname}?${bossMenuQuery(searchParams.toString(), id)}`, { scroll: false })
    setDrawerOpen(false)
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

  const sidebar = (
      <div style={{ width: 236, flexShrink: 0, height: '100%', background: 'var(--surface)', borderRight: '1px solid var(--border)', display: 'flex', flexDirection: 'column' }}>
        <div style={{ padding: '18px 16px 14px', display: 'flex', alignItems: 'center', gap: 10 }}>
          {/* 19/11/2026: nút về trang chọn phân hệ (cùng mẫu MfgApp) - trước đây Giám đốc không có đường về. */}
          {onBack ? (
            <button
              onClick={onBack}
              style={{ padding: 0, width: 40, height: 40, flexShrink: 0, alignItems: 'center', justifyContent: 'center', background: ACCENT_BG, border: 'none', borderRadius: 10, display: 'flex', cursor: 'pointer' }}
              title="Trở về trang chọn phân hệ"
              aria-label="Trở về trang chọn phân hệ"
            >
              <Grid size={18} color={ACCENT} />
            </button>
          ) : (
            <div aria-hidden style={{ width: 40, height: 40, flexShrink: 0, alignItems: 'center', justifyContent: 'center', background: ACCENT_BG, borderRadius: 10, display: 'flex' }}>
              <LayoutDashboard size={18} color={ACCENT} />
            </div>
          )}
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontWeight: 700, fontSize: 15, lineHeight: 1.25 }}>Giám đốc</div>
            <div style={{ fontSize: 12, color: 'var(--text3)', marginTop: 1 }}>Đông Nam Á Corp</div>
          </div>
          {isCompact && (
            <button onClick={() => setDrawerOpen(false)} aria-label="Đóng menu" style={{ padding: 0, width: 40, height: 40, alignItems: 'center', justifyContent: 'center', background: 'transparent', border: 'none', display: 'flex', cursor: 'pointer' }}>
              <X size={18} />
            </button>
          )}
        </div>

        <nav style={{ flex: 1, padding: '0 10px 8px', overflowY: 'auto' }}>
          {BOSS_NAV_GROUPS.map(group => (
            <div key={group.key} role="group" aria-label={group.label} style={{ marginBottom: 6 }}>
              <div style={{ ...sectionLabel, padding: '12px 10px 6px' }}>{group.label}</div>
              {NAV_ITEMS.filter(n => n.group === group.key).map(item => {
                const active = page === item.id
                const badge = badgeByPage[item.id]
                return (
                  <button
                    key={item.id}
                    onClick={() => selectPage(item.id)}
                    style={{
                      position: 'relative', display: 'flex', alignItems: 'center', gap: 10, width: '100%',
                      minHeight: isCompact ? 44 : 38, padding: '0 10px 0 12px', marginBottom: 2, border: 'none',
                      borderRadius: 8, cursor: 'pointer', textAlign: 'left', fontSize: 13,
                      background: active ? ACCENT_BG : 'transparent',
                      color: active ? ACCENT : 'var(--text)',
                      fontWeight: active ? 650 : 400,
                      transition: 'background .1s',
                    }}
                    onMouseEnter={e => { if (!active) e.currentTarget.style.background = 'var(--surface2)' }}
                    onMouseLeave={e => { if (!active) e.currentTarget.style.background = 'transparent' }}
                  >
                    {active && <span aria-hidden style={{ position: 'absolute', left: 0, top: 7, bottom: 7, width: 3, borderRadius: 3, background: ACCENT }} />}
                    {item.icon}
                    <span style={{ flex: 1 }}>{item.label}</span>
                    {badge !== undefined && <CountBadge value={badge} />}
                  </button>
                )
              })}
            </div>
          ))}
          {onOpenModule && (
            <div role="group" aria-label="Phân hệ khác" style={{ marginBottom: 6 }}>
              <div style={{ ...sectionLabel, padding: '12px 10px 6px' }}>Phân hệ khác</div>
              {BOSS_OTHER_MODULES.map(m => (
                <button
                  key={m.id}
                  onClick={() => { setDrawerOpen(false); onOpenModule(m.id) }}
                  title={`Mở phân hệ ${m.label}`}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 10, width: '100%', minHeight: isCompact ? 44 : 38,
                    padding: '0 10px 0 12px', marginBottom: 2, border: 'none', borderRadius: 8, cursor: 'pointer',
                    textAlign: 'left', fontSize: 13, background: 'transparent', color: 'var(--text)', transition: 'background .1s',
                  }}
                  onMouseEnter={e => { e.currentTarget.style.background = 'var(--surface2)' }}
                  onMouseLeave={e => { e.currentTarget.style.background = 'transparent' }}
                >
                  {OTHER_MODULE_ICONS[m.id]}
                  <span style={{ flex: 1 }}>{m.label}</span>
                  <ArrowUpRight size={14} color="var(--text3)" aria-hidden />
                </button>
              ))}
            </div>
          )}
        </nav>

        <div style={{ padding: '12px 16px 14px', borderTop: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ width: 32, height: 32, flexShrink: 0, borderRadius: '50%', background: ACCENT_BG, color: ACCENT, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 700 }}>
              {user?.name.split(' ').pop()?.substring(0, 2).toUpperCase()}
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div title={user?.name} style={{ fontSize: 13, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{user?.name}</div>
              <div style={{ fontSize: 12, color: 'var(--text3)' }}>Giám đốc</div>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <ThemeToggle style={{ padding: 0, width: 36, height: 36, alignItems: 'center', justifyContent: 'center', border: '1px solid var(--border)', borderRadius: 8 }} />
            {!isCompact && <NotificationCenter color="var(--text3)" buttonStyle={{ width: 36, height: 36, padding: 0, alignItems: 'center', justifyContent: 'center', border: '1px solid var(--border)', borderRadius: 8 }} />}
            <button onClick={logout} aria-label="Đăng xuất" title="Đăng xuất"
              style={{ padding: 0, width: 36, height: 36, background: 'transparent', border: '1px solid var(--border)', borderRadius: 8, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <LogOut size={16} color="var(--text3)" />
            </button>
          </div>
        </div>
      </div>

  )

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

  if (!isCompact) {
    return (
      <div style={{ display: 'flex', height: '100vh', overflow: 'hidden' }}>
        {sidebar}
        <div style={{ flex: 1, minWidth: 0, overflow: 'auto', background: 'var(--bg)', padding: '28px 32px' }}>
          <div style={{ maxWidth: 1360, margin: '0 auto' }}>{content}</div>
        </div>
      </div>
    )
  }

  const activeItem = NAV_ITEMS.find(n => n.id === page)
  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100dvh', overflow: 'hidden' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, height: 56, padding: '0 8px 0 6px', background: 'var(--surface)', borderBottom: '1px solid var(--border)', flexShrink: 0 }}>
        <button onClick={() => setDrawerOpen(true)} aria-label="Mở menu" style={{ padding: 0, width: 44, height: 44, alignItems: 'center', justifyContent: 'center', background: 'transparent', border: 'none', display: 'flex', cursor: 'pointer' }}>
          <Menu size={22} />
        </button>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 11, color: 'var(--text3)', lineHeight: 1.2 }}>Giám đốc</div>
          <div style={{ fontWeight: 700, fontSize: 15, lineHeight: 1.3, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{activeItem?.label}</div>
        </div>
        <div style={{ width: 44, height: 44, display: 'flex', alignItems: 'center', justifyContent: 'center' }}><NotificationCenter size={22} buttonStyle={{ width: 44, height: 44, padding: 0, alignItems: 'center', justifyContent: 'center' }} /></div>
      </div>

      <div style={{ flex: 1, minWidth: 0, overflow: 'auto', background: 'var(--bg)', padding: isMobile ? '16px 14px 80px' : '20px 24px 80px' }}>{content}</div>

      {drawerOpen && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 200, display: 'flex' }}>
          <div onClick={() => setDrawerOpen(false)} className="dna-drawer-backdrop-in" style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,.4)' }} />
          <div className="dna-drawer-panel-in" style={{ position: 'relative', height: '100%', boxShadow: '4px 0 20px rgba(0,0,0,.15)' }}>{sidebar}</div>
        </div>
      )}
    </div>
  )
}

