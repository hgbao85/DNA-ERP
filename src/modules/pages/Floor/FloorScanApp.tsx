'use client'

/**
 * Trang công nhân `/floor` (09/12/2026, bỏ quét QR): công nhân đăng nhập ở trang đăng nhập chính bằng mật khẩu QLSX đặt, rồi chỉ
 * xem "Sản lượng của tôi" - số do thống kê / thủ kho nhập thay và ghi tên mình.
 *  - Tổ Phôi / Hàn / Sơn: tab sẵn có (scan/MyOutputTab).
 *  - Tổ Chuyền kiểm / Đóng gói: ckdg/MyFgOutputTab (số thủ kho thành phẩm nhập thay).
 *  - KCS chuyền kiểm: giữ màn chấm đợt (KcsChuyenKiemPanel).
 * Không còn nút / màn quét, không còn form báo, không còn màn đặt PIN. Link tem cũ (`?ws=`, `?pallet=`, `?loc=`) mở ra cũng chỉ
 * thấy trang này. Chưa đăng nhập thì chuyển về trang đăng nhập chính. Có nút Đổi mật khẩu và Đăng xuất.
 */

import { Suspense, useEffect, useRef, useState } from 'react'
import { KeyRound, LogOut } from 'lucide-react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useAuth } from '../../../context/AuthContext'
import MyOutputTab from './scan/MyOutputTab'
import ChangePasswordSheet from './ckdg/ChangePasswordSheet'
import KcsChuyenKiemPanel from './ckdg/KcsChuyenKiemPanel'
import MyFgOutputTab from './ckdg/MyFgOutputTab'
import { statsEntryUrlForTag } from '../StatsEntry/statsEntryModel'
import { STAGE_LABEL } from './scan/scanModel'
import { Banner } from './scan/ScanParts'
import { initialsOf } from '../../../components/shell/appShellModel'
import { btn, column, hint, loadingText, page, wrap } from './scan/scanUi'

/** Nút tròn 44 px (chữ cái đầu tên) ở góc trên phải; bấm mở menu nhỏ "Đổi mật khẩu" / "Đăng xuất" (A-24, rà giao diện 14/12/2026). */
function AccountMenu({ name, onChangePassword, onLogout }: { name: string; onChangePassword: () => void; onLogout: () => void }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent | TouchEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false) }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('touchstart', onDown)
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('touchstart', onDown); document.removeEventListener('keydown', onKey) }
  }, [open])
  const item: React.CSSProperties = {
    display: 'flex', alignItems: 'center', gap: 10, width: '100%', minHeight: 48, padding: '0 14px', border: 'none',
    background: 'transparent', borderRadius: 8, cursor: 'pointer', fontSize: 16, color: 'var(--text)', textAlign: 'left',
  }
  return (
    <div ref={ref} style={{ position: 'relative', flexShrink: 0 }}>
      <button type="button" onClick={() => setOpen(v => !v)} aria-haspopup="menu" aria-expanded={open} aria-label={`Tài khoản ${name}`}
        style={{ width: 44, height: 44, padding: 0, borderRadius: '50%', border: '1px solid var(--border2)', background: 'var(--surface2)', color: 'var(--text)', fontSize: 14, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        {initialsOf(name)}
      </button>
      {open && (
        <div role="menu" aria-label="Tài khoản" style={{ position: 'absolute', top: 'calc(100% + 6px)', right: 0, zIndex: 20, minWidth: 200, padding: 4, background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, boxShadow: 'var(--shadow-md, 0 8px 24px rgba(0,0,0,.12))' }}>
          <button type="button" role="menuitem" style={item} onClick={() => { setOpen(false); onChangePassword() }}>
            <KeyRound size={18} color="var(--text2)" />Đổi mật khẩu
          </button>
          <div style={{ height: 1, background: 'var(--border)', margin: '4px 0' }} />
          <button type="button" role="menuitem" style={{ ...item, color: 'var(--red)' }} onClick={() => { setOpen(false); onLogout() }}>
            <LogOut size={18} />Đăng xuất
          </button>
        </div>
      )}
    </div>
  )
}

function Header({ user, onChangePassword, onLogout }: {
  user: { name: string; mfgRole?: string | null } | null; onChangePassword: () => void; onLogout: () => void
}) {
  // A-11 (11/12/2026): KCS chuyền kiểm chấm đợt của người khác, không xem sản lượng của mình -> tiêu đề theo vai.
  const title = user?.mfgRole === 'KCS_CHUYEN_KIEM' ? 'DNA · KCS chuyền kiểm' : 'DNA · Sản lượng của tôi'
  useEffect(() => {
    if (user?.mfgRole === 'KCS_CHUYEN_KIEM') document.title = title
  }, [user?.mfgRole, title])
  return (
    <header style={{ background: 'var(--surface)', borderBottom: '1px solid var(--border)', position: 'sticky', top: 0, zIndex: 10 }}>
      <div style={{ ...wrap, paddingBottom: 8, paddingTop: 8, display: 'flex', alignItems: 'center', gap: 8, minHeight: 56 }}>
        <div style={{ flex: '1 1 0', minWidth: 0 }}>
          <h1 style={{ fontSize: 16, fontWeight: 700 }}>{title}</h1>
          {user && <div style={{ ...hint, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {user.name}{user.mfgRole && STAGE_LABEL[user.mfgRole] ? ` · tổ ${STAGE_LABEL[user.mfgRole]}` : ''}
          </div>}
        </div>
        {user && <AccountMenu name={user.name} onChangePassword={onChangePassword} onLogout={onLogout} />}
      </div>
    </header>
  )
}

function NotWorkerNotice() {
  return (
    <div style={{ ...column(12), marginTop: 16 }}>
      <Banner tone="warn">Màn quét đã bỏ - thống kê nhập ở mục Nhập sản lượng.</Banner>
      <Link href="/" style={{ ...btn(false), display: 'flex', alignItems: 'center', justifyContent: 'center', textDecoration: 'none' }}>
        Về trang chính
      </Link>
    </div>
  )
}

function FloorScanInner() {
  const { user, loading, logout } = useAuth()
  const router = useRouter()
  const ws = useSearchParams().get('ws')
  const [changingPassword, setChangingPassword] = useState(false)

  // Chưa đăng nhập: về trang đăng nhập chính (không còn màn đặt PIN riêng), kèm link đang mở (vd tem QR) để đăng nhập xong quay lại.
  useEffect(() => {
    if (!loading && !user) router.replace(`/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`)
  }, [loading, user, router])

  // Người thống kê / thủ kho quét tem bằng camera điện thoại: đưa thẳng tới "Nhập sản lượng" với máy chọn sẵn.
  const entryUrl = !loading && user ? statsEntryUrlForTag(user, ws) : null
  useEffect(() => {
    if (entryUrl) router.replace(entryUrl)
  }, [entryUrl, router])

  const role = user?.mfgRole ?? null
  let content: React.ReactNode
  if (loading || !user || entryUrl) content = <div style={{ marginTop: 24, ...loadingText }}>Đang tải…</div>
  else if (!user.isFloorWorker) content = <NotWorkerNotice />
  else if (changingPassword) content = <ChangePasswordSheet onClose={() => setChangingPassword(false)} />
  else if (role === 'KCS_CHUYEN_KIEM') content = <KcsChuyenKiemPanel />
  else if (role === 'CHUYEN_KIEM' || role === 'DONG_GOI') content = <MyFgOutputTab kind={role === 'DONG_GOI' ? 'PACKAGING' : 'TRANSFER_CHECK'} />
  else if (role === 'PHOI' || role === 'HAN' || role === 'SON') content = <MyOutputTab statsLocked />
  else {
    content = (
      <div style={{ ...column(12), marginTop: 16 }}>
        <Banner tone="warn">Tài khoản {user.name} chưa thuộc tổ nào. Báo QLSX gắn tổ cho bạn.</Banner>
      </div>
    )
  }

  return (
    <div style={page} className="floor-root">
      <Header user={user && user.isFloorWorker ? user : null} onChangePassword={() => setChangingPassword(true)} onLogout={logout} />
      <main style={wrap}>{content}</main>
    </div>
  )
}

export default function FloorScanApp() {
  return (
    <Suspense fallback={null}>
      <FloorScanInner />
    </Suspense>
  )
}
