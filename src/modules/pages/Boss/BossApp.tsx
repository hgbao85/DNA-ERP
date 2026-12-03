'use client'
import { useCloseNavOnNotification } from '../../../hooks/useCloseNavOnNotification'
import { useEffect, useState, useCallback } from 'react'
import { Grid, LayoutDashboard, Package, LogOut, CalendarClock, CalendarDays, Warehouse, ClipboardCheck, Menu, X } from 'lucide-react'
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


const ACCENT    = 'var(--fg-2e7d32)'
const ACCENT_BG = 'var(--bg-e8f5e9)'

type Page           = 'cho-duyet' | 'thong-ke' | 'tien-do-theo-ngay' | 'sku-list' | 'vat-tu' | 'kho'
type ChoDuyetFilter = 'sku-moi' | 'lenh-sx' | 'doi-moc' | 'huy-lenh' // Phần A – Đợt 9: thêm 'doi-moc'; 23/11: 'huy-lenh'
const PAGE_VALUES: Page[] = ['cho-duyet', 'thong-ke', 'tien-do-theo-ngay', 'sku-list', 'vat-tu', 'kho']
const isChoDuyetFilter = (v: string | null): v is ChoDuyetFilter => v === 'sku-moi' || v === 'lenh-sx' || v === 'doi-moc' || v === 'huy-lenh'
const isPage = (v: string | null): v is Page => !!v && (PAGE_VALUES as string[]).includes(v)


// ── Tổng hợp chờ duyệt section ────────────────────────────────────────────────

// Mục "So sánh giá" đã gỡ 2026-08-27: Sếp chốt việc so sánh giá + duyệt mua diễn ra NGOÀI phần
// mềm (phiếu Excel in ra, ký tay). Mua hàng tự tải file đã ký lên ở màn "Lệnh mua vật tư" - không
// còn bước nào của Sếp trong hệ thống cho đề xuất mua. 2 mục còn lại không liên quan, giữ nguyên.
const CHO_DUYET_FILTERS: { key: ChoDuyetFilter; label: string }[] = [
  { key: 'sku-moi',    label: 'SKU mới'       },
  { key: 'lenh-sx',     label: 'Lệnh sản xuất'  },
  { key: 'doi-moc',     label: 'Đổi mốc lệnh SX' }, // Phần A – Đợt 9
  { key: 'huy-lenh',    label: 'Huỷ lệnh SX' }, // Huỷ lệnh theo SKU 23/11
]

function ChoDuyetSection({ skuBadge, lenhSxBadge, doiMocBadge, huyLenhBadge }: { skuBadge?: number; lenhSxBadge?: number; doiMocBadge?: number; huyLenhBadge?: number }) {
  // Phần A – Đợt 9: nút lọc đọc / ghi URL (`filter`) để link thông báo `filter=doi-moc` mở đúng mục.
  const [urlFilter, setUrlFilter] = useUrlState('filter')
  const [filter, setFilterState] = useState<ChoDuyetFilter>(isChoDuyetFilter(urlFilter) ? urlFilter : 'sku-moi')
  // Người dùng/đường link đã chọn tab thì không tự đổi nữa (test tay 09/11 điểm 16).
  const [picked, setPicked] = useState(isChoDuyetFilter(urlFilter))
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
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 20 }}>
        {CHO_DUYET_FILTERS.map(f => {
          const active = filter === f.key
          const badge = badgeByKey[f.key]
          return (
            <button
              key={f.key}
              onClick={() => setFilter(f.key)}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: 6,
                padding: '6px 16px', fontSize: 13, fontWeight: active ? 600 : 400,
                border: `1px solid ${active ? ACCENT : 'var(--border)'}`,
                borderRadius: 20, cursor: 'pointer',
                background: active ? ACCENT_BG : 'var(--surface)',
                color: active ? ACCENT : 'var(--text2)',
                transition: 'all .15s',
              }}
            >
              {f.label}
              {badge !== undefined && badge > 0 && (
                <span style={{ minWidth: 18, height: 18, padding: '0 5px', borderRadius: 20, background: 'var(--bg-c62828)', color: '#fff', fontSize: 10, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  {badge}
                </span>
              )}
            </button>
          )
        })}
      </div>

      {filter === 'sku-moi'    && <SKUReviewPage />}
      {filter === 'lenh-sx'     && <LenhSXPage />}
      {filter === 'doi-moc'     && <DuyetDoiMocPage />}
      {filter === 'huy-lenh'    && <DuyetHuyLenhPage />}
    </div>
  )
}

// ── Main app ──────────────────────────────────────────────────────────────────

const NAV_ITEMS: { id: Page; label: string; icon: React.ReactNode }[] = [
  { id: 'cho-duyet', label: 'Tổng hợp chờ duyệt', icon: <ClipboardCheck  size={16} /> },
  { id: 'thong-ke',  label: 'Tổng hợp lệnh SX',   icon: <CalendarClock   size={16} /> },
  // 02/12: trước đây Sếp phải chuyển sang phân hệ Sản xuất mới thấy màn này.
  { id: 'tien-do-theo-ngay', label: 'Tiến độ theo ngày', icon: <CalendarDays size={16} /> },
  { id: 'sku-list',  label: 'Danh sách SKU',       icon: <LayoutDashboard size={16} /> },
  { id: 'vat-tu',    label: 'Tổng hợp vật tư',     icon: <Package         size={16} /> },
  { id: 'kho',       label: 'Tổng hợp kho',        icon: <Warehouse       size={16} /> },
]

export default function BossApp({ onBack }: { onBack?: () => void } = {}) {
  const { user, logout } = useAuth()
  // `p` trong query string - cho NotificationCenter mở đúng tab (vd SKU_SENT_TO_BOSS trỏ tới
  // module 'boss' + page 'cho-duyet', xem notification-types.ts bên BE) - cùng cơ chế
  // ProductionPlanApp/MfgApp đã làm (mục 6.2/12/12.5.B changelog notification 2026-09-25/26).
  const [urlPage, setUrlPage] = useUrlState('p')
  const [page, setPageState]  = useState<Page>(() => (isPage(urlPage) ? urlPage : 'cho-duyet'))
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
  const setPage = (id: Page) => { setPageState(id); setUrlPage(id) }
  const selectPage = (id: Page) => { setPage(id); setDrawerOpen(false) }
  // Điều hướng TỪ BÊN NGOÀI (NotificationCenter gọi router.push('/?m=boss&p=...') từ sâu trong
  // cây) - đổi tab theo urlPage khi nó đổi và khác tab hiện tại.
  useEffect(() => {
    if (isPage(urlPage) && urlPage !== page) setPageState(urlPage)
  }, [urlPage])

  const sidebar = (
      <div style={{ width: 210, flexShrink: 0, height: '100%', background: 'var(--surface)', borderRight: '1px solid var(--border)', display: 'flex', flexDirection: 'column' }}>
        <div style={{ padding: '16px 16px 12px', display: 'flex', alignItems: 'flex-start', gap: 8 }}>
          {/* 19/11/2026: nút về trang chọn phân hệ (cùng mẫu MfgApp) - trước đây Giám đốc không có đường về. */}
          {onBack && (
            <button
              onClick={onBack}
              style={{ padding: 6, background: 'var(--surface2)', border: 'none', borderRadius: 'var(--radius)', display: 'flex', cursor: 'pointer' }}
              title="Trở về trang chọn phân hệ"
              aria-label="Trở về trang chọn phân hệ"
            >
              <Grid size={16} color="var(--text)" />
            </button>
          )}
          <div style={{ flex: 1 }}>
            <div style={{ fontWeight: 700, fontSize: 14 }}>Giám đốc</div>
            <div style={{ fontSize: 11, color: 'var(--text3)', marginTop: 2 }}>Đông Nam Á Corp</div>
          </div>
          {isCompact && (
            <button onClick={() => setDrawerOpen(false)} aria-label="Đóng menu" style={{ padding: 4, background: 'transparent', border: 'none', display: 'flex' }}>
              <X size={18} />
            </button>
          )}
        </div>

        <nav style={{ flex: 1, padding: '4px 8px', overflowY: 'auto' }}>
          {NAV_ITEMS.map(item => {
            const active = page === item.id
            const badge = badgeByPage[item.id]
            return (
              <button
                key={item.id}
                onClick={() => selectPage(item.id)}
                style={{
                  display: 'flex', alignItems: 'center', gap: 9, width: '100%',
                  padding: isCompact ? '11px 10px' : '8px 10px', marginBottom: 2, border: 'none',
                  borderRadius: 'var(--radius)', cursor: 'pointer', textAlign: 'left', fontSize: 13,
                  background: active ? ACCENT_BG : 'transparent',
                  color: active ? ACCENT : 'var(--text)',
                  fontWeight: active ? 600 : 400,
                  transition: 'background .1s',
                }}
                onMouseEnter={e => { if (!active) e.currentTarget.style.background = 'var(--surface2)' }}
                onMouseLeave={e => { if (!active) e.currentTarget.style.background = 'transparent' }}
              >
                {item.icon}
                <span style={{ flex: 1 }}>{item.label}</span>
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
            <div style={{ width: 28, height: 28, flexShrink: 0, borderRadius: '50%', background: ACCENT_BG, color: ACCENT, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 700 }}>
              {user?.name.split(' ').pop()?.substring(0, 2).toUpperCase()}
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 12, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{user?.name}</div>
              <div style={{ fontSize: 10, color: 'var(--text3)' }}>Giám đốc</div>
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

  const content = (
    <>
      {page === 'cho-duyet' && <ChoDuyetSection skuBadge={workQueue.bossSkuApproval} lenhSxBadge={workQueue.bossProductionApproval} doiMocBadge={workQueue.bossDeadlineChange} huyLenhBadge={workQueue.bossOrderCancel} />}
      {page === 'thong-ke'  && <ThongKePagePlan />}
      {page === 'tien-do-theo-ngay' && <StageDailyPage fixedStage={null} />}
      {page === 'sku-list'  && <SKUListPage readOnly />}
      {page === 'vat-tu'    && <VatTuDashboardPage />}
      {page === 'kho'       && <MfgWarehousesPage />}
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

  const activeItem = NAV_ITEMS.find(n => n.id === page)
  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100dvh', overflow: 'hidden' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', background: 'var(--surface)', borderBottom: '1px solid var(--border)', flexShrink: 0 }}>
        <button onClick={() => setDrawerOpen(true)} aria-label="Mở menu" style={{ padding: 6, background: 'transparent', border: 'none', display: 'flex' }}>
          <Menu size={20} />
        </button>
        <div style={{ fontWeight: 700, fontSize: 14, flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          Giám đốc <span style={{ color: 'var(--text3)', fontWeight: 400 }}>· {activeItem?.label}</span>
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

