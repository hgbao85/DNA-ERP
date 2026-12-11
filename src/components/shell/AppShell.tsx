'use client'

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Grid, LogOut, Menu, X } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useIsCompact, useIsMobile } from '../../hooks/useMediaQuery'
import { useCloseNavOnNotification } from '../../hooks/useCloseNavOnNotification'
import NotificationCenter from '../NotificationCenter'
import ThemeToggle from '../ThemeToggle'
import { CountBadge } from '../../modules/pages/Boss/bossUi'
import { sectionLabel } from '../../styles/typography'
import {
  DEFAULT_MODULE_SUB, MODULE_META, findNavItem, hasAnyBadge, initialsOf,
  type ModuleKey, type ShellNavGroupBase, type ShellNavItemBase,
} from './appShellModel'

export interface ShellNavItem extends ShellNavItemBase {
  icon: ReactNode
  /** Chú thích khi rê chuột (vd giải thích số đỏ). */
  title?: string
}
export type ShellNavGroup = ShellNavGroupBase<ShellNavItem>

export interface AppShellProps {
  /** Phân hệ - lấy tên + màu nhấn từ MODULE_META. */
  module: ModuleKey
  /** Đổi tên hiện ở đầu menu (vd Sản xuất với vai định mức: "Quản lý định mức"). */
  titleOverride?: string
  /** Dòng phụ dưới tên phân hệ (mặc định "Đông Nam Á Corp"; Kho có thể ghi tên kho đang làm). */
  subtitle?: string
  /** Biểu tượng ô đầu menu khi KHÔNG có nút về trang chọn phân hệ. */
  moduleIcon: ReactNode
  groups: ShellNavGroup[]
  activeId: string
  onSelect: (id: string) => void
  /** Có = ô đầu menu là nút "Về màn Giám đốc" (chỉ Giám đốc thuần có - 11/12/2026 bỏ trang chọn phân hệ). */
  onBack?: () => void
  /** Vai trò hiện dưới tên người dùng ở chân menu (chữ đầy đủ, không cắt). */
  roleLabel: string
  /** Khối riêng của phân hệ đặt trên hàng người dùng ở chân menu (vd ô chọn "Kho đang làm"). */
  footerExtra?: ReactNode
  /** Khối đặt trên nội dung, dưới thanh trên (vd băng "N lệnh đang tạm dừng"). */
  topSlot?: ReactNode
  /** Nội dung tối đa bao nhiêu px trên máy tính (mặc định 1360; bảng rất rộng có thể truyền 'none'). */
  maxWidth?: number | 'none'
  children: ReactNode
}

/**
 * Khung dùng chung mọi phân hệ (gói 3 rà giao diện 11/12/2026) - tách từ khung màn Giám đốc:
 * menu trái 236 px, đầu menu (ô biểu tượng / nút về trang chọn phân hệ + tên + dòng phụ), mục chia nhóm có tiêu đề, mục đang chọn
 * có vạch nhấn 3 px, số đỏ = CountBadge, chân menu 2 hàng (tên đầy đủ + vai trò; 3 nút 36 px có nhãn), nội dung nền var(--bg).
 * Dưới 900 px: thanh trên 56 px (☰ có chấm đỏ khi có việc, tên phân hệ nhỏ + tên trang đậm, chuông) + ngăn kéo menu.
 * Chữ e2e đang tìm giữ nguyên: "Mở menu", "Đóng menu", "Đăng xuất". Nút ô lưới: "Về màn Giám đốc".
 */
export default function AppShell({
  module, titleOverride, subtitle, moduleIcon, groups, activeId, onSelect, onBack, roleLabel, footerExtra, topSlot,
  maxWidth = 1360, children,
}: AppShellProps) {
  const { user, logout } = useAuth()
  const isCompact = useIsCompact()
  const isMobile = useIsMobile()
  const [drawerOpen, setDrawerOpen] = useState(false)
  // QA 11/12: menu dài (Quản trị 17 mục, Kho có ô chọn kho) - mục đang chọn luôn được cuộn vào tầm nhìn.
  const navRef = useRef<HTMLElement>(null)
  useEffect(() => {
    navRef.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: 'nearest' })
  }, [activeId, drawerOpen, isCompact])
  const closeNav = useCallback(() => setDrawerOpen(false), [])
  useCloseNavOnNotification(closeNav)

  const meta = MODULE_META[module]
  const accent = meta.fg
  const accentBg = meta.bg
  const title = titleOverride ?? meta.title
  const select = (id: string) => { onSelect(id); setDrawerOpen(false) }

  const iconBox: React.CSSProperties = {
    padding: 0, width: 40, height: 40, flexShrink: 0, alignItems: 'center', justifyContent: 'center',
    background: accentBg, border: 'none', borderRadius: 10, display: 'flex', color: accent,
  }
  const footBtn: React.CSSProperties = {
    padding: 0, width: 36, height: 36, background: 'transparent', border: '1px solid var(--border)', borderRadius: 8,
    cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
  }

  const sidebar = (
    <div style={{ width: 236, flexShrink: 0, height: '100%', background: 'var(--surface)', borderRight: '1px solid var(--border)', display: 'flex', flexDirection: 'column' }}>
      <div style={{ padding: '18px 16px 14px', display: 'flex', alignItems: 'center', gap: 10 }}>
        {onBack ? (
          <button onClick={onBack} style={{ ...iconBox, cursor: 'pointer' }} title="Về màn Giám đốc" aria-label="Về màn Giám đốc">
            <Grid size={18} color={accent} />
          </button>
        ) : (
          <div aria-hidden style={iconBox}>{moduleIcon}</div>
        )}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontWeight: 700, fontSize: 15, lineHeight: 1.25 }}>{title}</div>
          <div style={{ fontSize: 12, color: 'var(--text3)', marginTop: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={subtitle ?? DEFAULT_MODULE_SUB}>
            {subtitle ?? DEFAULT_MODULE_SUB}
          </div>
        </div>
        {isCompact && (
          <button onClick={() => setDrawerOpen(false)} aria-label="Đóng menu" style={{ padding: 0, width: 40, height: 40, alignItems: 'center', justifyContent: 'center', background: 'transparent', border: 'none', display: 'flex', cursor: 'pointer' }}>
            <X size={18} />
          </button>
        )}
      </div>

      <nav ref={navRef} style={{ flex: 1, padding: '0 10px 8px', overflowY: 'auto' }}>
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
                  title={item.title}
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
                  <span style={{ flex: 1, minWidth: 0 }}>{item.label}</span>
                  {item.badge !== undefined && <CountBadge value={item.badge} />}
                </button>
              )
            })}
          </div>
        ))}
      </nav>

      <div style={{ padding: '12px 16px 14px', borderTop: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: 10 }}>
        {footerExtra}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{ width: 32, height: 32, flexShrink: 0, borderRadius: '50%', background: accentBg, color: accent, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 700 }}>
            {initialsOf(user?.name)}
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div title={user?.name} style={{ fontSize: 13, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{user?.name}</div>
            <div style={{ fontSize: 12, color: 'var(--text3)', lineHeight: 1.35 }}>{roleLabel}</div>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <ThemeToggle style={{ ...footBtn }} />
          {!isCompact && <NotificationCenter color="var(--text3)" buttonStyle={{ width: 36, height: 36, padding: 0, alignItems: 'center', justifyContent: 'center', border: '1px solid var(--border)', borderRadius: 8 }} />}
          <button onClick={logout} aria-label="Đăng xuất" title="Đăng xuất" style={footBtn}>
            <LogOut size={16} color="var(--text3)" />
          </button>
        </div>
      </div>
    </div>
  )

  const inner = maxWidth === 'none' ? children : <div style={{ maxWidth, margin: '0 auto' }}>{children}</div>

  // Biến màu nhấn cho các khối bên trong (tab gạch chân, nút liên kết của bossUi) - mỗi phân hệ một màu.
  const accentVars = { '--module-accent': accent, '--module-accent-bg': accentBg } as React.CSSProperties

  if (!isCompact) {
    return (
      <div style={{ display: 'flex', height: '100vh', overflow: 'hidden', ...accentVars }}>
        {sidebar}
        <div style={{ flex: 1, minWidth: 0, overflow: 'auto', background: 'var(--bg)', padding: '28px 32px 80px' }}>
          {topSlot}
          {inner}
        </div>
      </div>
    )
  }

  const active = findNavItem(groups, activeId)
  const dot = hasAnyBadge(groups)
  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100dvh', overflow: 'hidden', ...accentVars }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, height: 56, padding: '0 8px 0 6px', background: 'var(--surface)', borderBottom: '1px solid var(--border)', flexShrink: 0 }}>
        <button onClick={() => setDrawerOpen(true)} aria-label="Mở menu" style={{ position: 'relative', padding: 0, width: 44, height: 44, alignItems: 'center', justifyContent: 'center', background: 'transparent', border: 'none', display: 'flex', cursor: 'pointer' }}>
          <Menu size={22} />
          {dot && <span aria-hidden style={{ position: 'absolute', top: 9, right: 9, width: 8, height: 8, borderRadius: '50%', background: 'var(--bg-c62828)' }} />}
        </button>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 11, color: accent, fontWeight: 600, lineHeight: 1.2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{title}</div>
          <div style={{ fontWeight: 700, fontSize: 15, lineHeight: 1.3, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{active?.label}</div>
        </div>
        <div style={{ width: 44, height: 44, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <NotificationCenter size={22} buttonStyle={{ width: 44, height: 44, padding: 0, alignItems: 'center', justifyContent: 'center' }} />
        </div>
      </div>

      <div style={{ flex: 1, minWidth: 0, overflow: 'auto', background: 'var(--bg)', padding: isMobile ? '16px 14px 80px' : '20px 24px 80px' }}>
        {topSlot}
        {children}
      </div>

      {drawerOpen && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 200, display: 'flex' }}>
          <div onClick={() => setDrawerOpen(false)} className="dna-drawer-backdrop-in" style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,.4)' }} />
          <div className="dna-drawer-panel-in" style={{ position: 'relative', height: '100%', boxShadow: '4px 0 20px rgba(0,0,0,.15)' }}>{sidebar}</div>
        </div>
      )}
    </div>
  )
}
