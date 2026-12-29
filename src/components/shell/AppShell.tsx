'use client'

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Grid, HelpCircle, LogOut, Menu, Moon, MoreHorizontal, Sun, X } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useTheme } from '../../context/ThemeContext'
import { useIsCompact, useIsMobile } from '../../hooks/useMediaQuery'
import { useCloseNavOnNotification } from '../../hooks/useCloseNavOnNotification'
import ErrorBoundary from '../ErrorBoundary'
import NotificationCenter from '../NotificationCenter'
import { CountBadge } from '../../modules/pages/Boss/bossUi'
import { sectionLabel } from '../../styles/typography'
import { runGuarded } from '../../utils/leaveGuard'
import {
  DEFAULT_MODULE_SUB, MODULE_META, displayName, findNavItem, hasAnyBadge, initialsOf,
  type ModuleKey, type ShellNavGroupBase, type ShellNavItemBase,
} from './appShellModel'

export interface ShellNavItem extends ShellNavItemBase {
  icon: ReactNode
  /** Chú thích khi rê chuột (vd giải thích số đỏ). */
  title?: string
  /** Biểu tượng nhỏ cuối dòng (vd ↗ cho mục mở phân hệ khác). */
  trailing?: ReactNode
}
export type ShellNavGroup = ShellNavGroupBase<ShellNavItem>

export interface AppShellProps {
  /** Phân hệ - lấy tên + màu nhấn từ MODULE_META. */
  module: ModuleKey
  /** Đổi tên hiện ở đầu menu (vd Sản xuất với vai định mức: "Quản lý định mức"). */
  titleOverride?: string
  /** Dòng phụ dưới tên phân hệ (mặc định "Đông Nam Á Corp"; Kho có thể ghi tên kho đang làm). */
  subtitle?: string
  /** Biểu tượng ô đầu menu khi KHÔNG có nút về màn Giám đốc. */
  moduleIcon: ReactNode
  groups: ShellNavGroup[]
  activeId: string
  onSelect: (id: string) => void
  /** Có = ô đầu menu là nút "Về màn Giám đốc" (chỉ Giám đốc thuần có - 11/12/2026 bỏ trang chọn phân hệ). */
  onBack?: () => void
  /** Chữ của nút quay lại (title / aria-label); mặc định "Về màn Giám đốc" (Admin làm thay: "Về Quản trị"). */
  backLabel?: string
  /** Vai trò hiện dưới tên người dùng ở chân menu (chữ đầy đủ, không cắt). */
  roleLabel: string
  /** Khối riêng của phân hệ đặt trên hàng người dùng ở chân menu (vd ô chọn "Kho đang làm"). */
  footerExtra?: ReactNode
  /** Khối nhỏ đặt ở thanh trên của vùng nội dung, bên trái (vd chip "N lệnh đang tạm dừng"). */
  topSlot?: ReactNode
  /** Nội dung tối đa bao nhiêu px trên máy tính (mặc định 1360; bảng rất rộng có thể truyền 'none'). */
  maxWidth?: number | 'none'
  children: ReactNode
}

// Admin và Quản lý vật tư có hướng dẫn riêng nhúng trong phân hệ - không hiện nút "?" mở /guide (như nút nổi cũ).
const GUIDE_HIDDEN_MODULES = ['admin', 'materials_manager']

/**
 * Khung dùng chung mọi phân hệ (gói 3 rà giao diện 11/12/2026; làm lại khu tài khoản + thanh trên 14/12/2026):
 * - Menu trái 236 px: đầu menu (ô biểu tượng / nút về màn Giám đốc + tên + dòng phụ), mục chia nhóm có tiêu đề, mục đang chọn
 *   có vạch nhấn 3 px, số đỏ = CountBadge.
 * - Chân menu 1 hàng: chữ tắt + tên + vai trò + "⋯"; bấm mở menu nhỏ (đổi giao diện sáng / tối, Đăng xuất chữ đỏ ở cuối).
 * - Thanh trên của vùng nội dung (máy tính 52 px, điện thoại 56 px): bên trái chip của phân hệ (topSlot), bên phải nút "?"
 *   (Hướng dẫn, mở /guide ở tab mới) + chuông. Thay cho nút tròn nổi đè lên nội dung (bỏ 14/12/2026).
 * Chữ e2e đang tìm: "Mở menu", "Đóng menu", "Đăng xuất" (nay nằm trong menu tài khoản - bấm nút tài khoản trước), "Về màn Giám đốc".
 */
export default function AppShell({
  module, titleOverride, subtitle, moduleIcon, groups, activeId, onSelect, onBack, backLabel = 'Về màn Giám đốc', roleLabel, footerExtra, topSlot,
  maxWidth = 1360, children,
}: AppShellProps) {
  const { user, logout } = useAuth()
  const { mode, cycleMode } = useTheme()
  const isCompact = useIsCompact()
  const isMobile = useIsMobile()
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [accountOpen, setAccountOpen] = useState(false)
  // QA 11/12: menu dài (Quản trị 17 mục, Kho có ô chọn kho) - mục đang chọn luôn được cuộn vào tầm nhìn.
  const navRef = useRef<HTMLElement>(null)
  useEffect(() => {
    navRef.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: 'nearest' })
  }, [activeId, drawerOpen, isCompact])
  // Menu cuộn dọc: còn mục khuất bên dưới thì mờ 24 px ở đáy.
  const [moreBelow, setMoreBelow] = useState(false)
  useEffect(() => {
    const el = navRef.current
    if (!el) return
    const update = () => setMoreBelow(el.scrollTop + el.clientHeight < el.scrollHeight - 16)
    update()
    el.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', update)
    return () => { el.removeEventListener('scroll', update); window.removeEventListener('resize', update) }
  }, [groups, activeId, drawerOpen, isCompact])
  const closeNav = useCallback(() => { setDrawerOpen(false); setAccountOpen(false) }, [])
  useCloseNavOnNotification(closeNav)

  // Menu tài khoản: bấm ra ngoài hoặc Esc thì đóng.
  const accountRef = useRef<HTMLDivElement>(null)
  const accountBtnRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!accountOpen) return
    const onDown = (e: MouseEvent) => { if (!accountRef.current?.contains(e.target as Node)) setAccountOpen(false) }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setAccountOpen(false); accountBtnRef.current?.focus() } }
    accountRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus()
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey) }
  }, [accountOpen])

  const meta = MODULE_META[module]
  const accent = meta.fg
  const accentBg = meta.bg
  const title = titleOverride ?? meta.title
  const select = (id: string) => { onSelect(id); setDrawerOpen(false) }
  const showGuide = !GUIDE_HIDDEN_MODULES.includes(module)
  const name = displayName(user?.name)

  const iconBox: React.CSSProperties = {
    padding: 0, width: 40, height: 40, flexShrink: 0, alignItems: 'center', justifyContent: 'center',
    background: accentBg, border: 'none', borderRadius: 10, display: 'flex', color: accent,
  }
  const barBtn: React.CSSProperties = {
    padding: 0, width: isCompact ? 44 : 36, height: isCompact ? 44 : 36, borderRadius: 8, border: 'none', background: 'transparent',
    display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: 'var(--text2)', textDecoration: 'none',
  }
  const menuItem: React.CSSProperties = {
    display: 'flex', alignItems: 'center', gap: 10, width: '100%', minHeight: isCompact ? 44 : 36, padding: '0 12px',
    border: 'none', background: 'transparent', borderRadius: 6, cursor: 'pointer', fontSize: 13, color: 'var(--text)', textAlign: 'left',
  }

  const helpLink = showGuide ? (
    <a href="/guide" target="_blank" rel="noopener noreferrer" title="Hướng dẫn sử dụng" aria-label="Mở hướng dẫn sử dụng ở tab mới" style={barBtn}>
      <HelpCircle size={isCompact ? 22 : 18} />
    </a>
  ) : null
  const bell = (
    <NotificationCenter
      size={isCompact ? 22 : 18}
      color="var(--text2)"
      buttonStyle={{ width: isCompact ? 44 : 36, height: isCompact ? 44 : 36, padding: 0, alignItems: 'center', justifyContent: 'center', borderRadius: 8 }}
    />
  )

  const account = (
    <div ref={accountRef} style={{ position: 'relative', padding: '8px 10px 10px', borderTop: '1px solid var(--border)' }}>
      {accountOpen && (
        <div role="menu" aria-label="Tài khoản" style={{
          position: 'absolute', left: 10, right: 10, bottom: 'calc(100% - 4px)', zIndex: 20, padding: 4,
          background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10, boxShadow: 'var(--shadow-md, 0 8px 24px rgba(0,0,0,.12))',
        }}>
          <button type="button" role="menuitem" style={menuItem} onClick={() => { cycleMode() }}
            onMouseEnter={e => { e.currentTarget.style.background = 'var(--surface2)' }} onMouseLeave={e => { e.currentTarget.style.background = 'transparent' }}>
            {mode === 'dark' ? <Sun size={16} color="var(--text2)" /> : <Moon size={16} color="var(--text2)" />}
            {mode === 'dark' ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'}
          </button>
          <div style={{ height: 1, background: 'var(--border)', margin: '4px 0' }} />
          <button type="button" role="menuitem" aria-label="Đăng xuất" style={{ ...menuItem, color: 'var(--red)' }} onClick={() => runGuarded(logout)}
            onMouseEnter={e => { e.currentTarget.style.background = 'var(--red-bg)' }} onMouseLeave={e => { e.currentTarget.style.background = 'transparent' }}>
            <LogOut size={16} />
            Đăng xuất
          </button>
        </div>
      )}
      <button
        ref={accountBtnRef}
        type="button"
        onClick={() => setAccountOpen(v => !v)}
        aria-haspopup="menu"
        aria-expanded={accountOpen}
        aria-label={`Tài khoản ${name} - ${roleLabel}`}
        style={{
          display: 'flex', alignItems: 'center', gap: 10, width: '100%', minHeight: 48, padding: '6px 8px', border: 'none',
          borderRadius: 8, cursor: 'pointer', textAlign: 'left', background: accountOpen ? 'var(--surface2)' : 'transparent',
        }}
        onMouseEnter={e => { if (!accountOpen) e.currentTarget.style.background = 'var(--surface2)' }}
        onMouseLeave={e => { if (!accountOpen) e.currentTarget.style.background = 'transparent' }}
      >
        <span style={{ width: 32, height: 32, flexShrink: 0, borderRadius: '50%', background: accentBg, color: accent, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 700 }}>
          {initialsOf(user?.name)}
        </span>
        <span style={{ flex: 1, minWidth: 0 }}>
          <span title={user?.name} style={{ display: 'block', fontSize: 13, fontWeight: 600, color: 'var(--text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name}</span>
          <span style={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', fontSize: 12, color: 'var(--text2)', lineHeight: 1.35, overflow: 'hidden' }} title={roleLabel}>{roleLabel}</span>
        </span>
        <MoreHorizontal size={16} color="var(--text2)" aria-hidden />
      </button>
    </div>
  )

  const sidebar = (
    <div style={{ width: 236, flexShrink: 0, height: '100%', background: 'var(--surface)', borderRight: '1px solid var(--border)', display: 'flex', flexDirection: 'column' }}>
      <div style={{ padding: '18px 16px 14px', display: 'flex', alignItems: 'center', gap: 10 }}>
        {onBack ? (
          <button onClick={() => runGuarded(onBack)} style={{ ...iconBox, cursor: 'pointer' }} title={backLabel} aria-label={backLabel}>
            <Grid size={18} color={accent} />
          </button>
        ) : (
          <div aria-hidden style={iconBox}>{moduleIcon}</div>
        )}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontWeight: 700, fontSize: 15, lineHeight: 1.25 }}>{title}</div>
          <div style={{ fontSize: 12, color: 'var(--text2)', marginTop: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={subtitle ?? DEFAULT_MODULE_SUB}>
            {subtitle ?? DEFAULT_MODULE_SUB}
          </div>
        </div>
        {isCompact && (
          <button onClick={() => setDrawerOpen(false)} aria-label="Đóng menu" style={{ padding: 0, width: 40, height: 40, alignItems: 'center', justifyContent: 'center', background: 'transparent', border: 'none', display: 'flex', cursor: 'pointer' }}>
            <X size={18} />
          </button>
        )}
      </div>

      <nav ref={navRef} style={{ flex: 1, padding: '0 10px 8px', overflowY: 'auto', ...(moreBelow ? { maskImage: 'linear-gradient(to bottom, #000 calc(100% - 24px), transparent)', WebkitMaskImage: 'linear-gradient(to bottom, #000 calc(100% - 24px), transparent)' } : null) }}>
        {groups.filter(g => g.items.length > 0).map((group, gi) => (
          <div key={group.key} role="group" aria-label={group.label ?? title} style={{ marginBottom: 6 }}>
            {group.label
              ? <div style={{ ...sectionLabel, padding: isCompact ? '12px 10px 6px' : '10px 10px 4px' }}>{group.label}</div>
              : gi > 0 && <div style={{ height: 8 }} />}
            {group.items.map(item => {
              const active = activeId === item.id
              return (
                <button
                  key={item.id}
                  onClick={() => select(item.id)}
                  title={item.title ?? item.label}
                  aria-current={active ? 'page' : undefined}
                  style={{
                    position: 'relative', display: 'flex', alignItems: 'center', gap: 10, width: '100%',
                    minHeight: isCompact ? 44 : 34, padding: '5px 10px 5px 12px', marginBottom: 2, border: 'none',
                    borderRadius: 8, cursor: 'pointer', textAlign: 'left', fontSize: 13, lineHeight: 1.3,
                    background: active ? accentBg : 'transparent',
                    color: active ? accent : 'var(--text)',
                    fontWeight: active ? 650 : 400,
                    transition: 'background .1s',
                  }}
                  onMouseEnter={e => { if (!active) e.currentTarget.style.background = 'var(--surface2)' }}
                  onMouseLeave={e => { if (!active) e.currentTarget.style.background = 'transparent' }}
                >
                  {active && <span aria-hidden style={{ position: 'absolute', left: 0, top: 7, bottom: 7, width: 3, borderRadius: 3, background: accent }} />}
                  <span style={{ display: 'flex', flexShrink: 0 }}>{item.icon}</span>
                  <span style={{ flex: 1, minWidth: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{item.label}</span>
                  {item.badge !== undefined && <CountBadge value={item.badge} />}
                  {item.trailing}
                </button>
              )
            })}
          </div>
        ))}
      </nav>

      {footerExtra && <div style={{ padding: '10px 16px', borderTop: '1px solid var(--border)' }}>{footerExtra}</div>}
      {account}
    </div>
  )

  // Biến màu nhấn cho các khối bên trong (tab gạch chân, nút liên kết của bossUi, nút chính) - mỗi phân hệ một màu.
  const accentVars = { '--module-accent': accent, '--module-accent-bg': accentBg, '--module-accent-solid': meta.solid } as React.CSSProperties

  const active = findNavItem(groups, activeId)
  const dot = hasAnyBadge(groups)
  // Một cây phần tử cho cả máy tính lẫn điện thoại: thu / phóng cửa sổ qua mốc 900 px mà đổi cây thì màn đang mở bị dựng lại, mất hết số đang nhập.
  return (
    <div style={{ display: 'flex', height: isCompact ? '100dvh' : '100vh', overflow: 'hidden', ...accentVars }}>
      {!isCompact && sidebar}
      <div key="main" style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', background: 'var(--bg)' }}>
        {isCompact ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 4, height: 56, padding: '0 6px', background: 'var(--surface)', borderBottom: '1px solid var(--border)', flexShrink: 0 }}>
            <button onClick={() => setDrawerOpen(true)} aria-label="Mở menu" style={{ position: 'relative', padding: 0, width: 44, height: 44, alignItems: 'center', justifyContent: 'center', background: 'transparent', border: 'none', display: 'flex', cursor: 'pointer' }}>
              <Menu size={22} />
              {dot && <span aria-hidden style={{ position: 'absolute', top: 9, right: 9, width: 8, height: 8, borderRadius: '50%', background: 'var(--bg-c62828)' }} />}
            </button>
            <div style={{ flex: 1, minWidth: 0, paddingLeft: 2 }}>
              <div style={{ fontSize: 11, color: accent, fontWeight: 600, lineHeight: 1.2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{title}</div>
              <div style={{ fontWeight: 700, fontSize: 15, lineHeight: 1.3, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{active?.label}</div>
            </div>
            {helpLink}
            {bell}
          </div>
        ) : (
          <div style={{ height: 52, flexShrink: 0, display: 'flex', alignItems: 'center', gap: 8, padding: '0 24px 0 32px', background: 'var(--surface)', borderBottom: '1px solid var(--border)' }}>
            <div style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center' }}>{topSlot}</div>
            {helpLink}
            {bell}
          </div>
        )}
        <div style={{ flex: 1, minWidth: 0, overflow: 'auto', padding: isMobile ? '12px 14px 32px' : isCompact ? '16px 24px 40px' : '24px 32px 48px' }}>
          {isCompact && topSlot && <div style={{ marginBottom: 12 }}>{topSlot}</div>}
          <div key="content" style={isCompact || maxWidth === 'none' ? { display: 'contents' } : { maxWidth, margin: '0 auto' }}>
            {/* Một màn lỗi thì chỉ vùng nội dung báo lỗi, menu vẫn dùng được; chuyển mục thì vẽ lại. */}
            <ErrorBoundary resetKey={activeId}>{children}</ErrorBoundary>
          </div>
        </div>
      </div>

      {isCompact && drawerOpen && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 200, display: 'flex' }}>
          <div onClick={() => setDrawerOpen(false)} className="dna-drawer-backdrop-in" style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,.4)' }} />
          <div className="dna-drawer-panel-in" style={{ position: 'relative', height: '100%', boxShadow: '4px 0 20px rgba(0,0,0,.15)' }}>{sidebar}</div>
        </div>
      )}
    </div>
  )
}
