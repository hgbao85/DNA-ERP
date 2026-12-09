'use client'

/** Hộp "Đổi mật khẩu" của công nhân ở trang /floor (POST /auth/change-password). Đổi xong máy chủ thu hồi mọi phiên (kể cả máy này) nên phải đăng nhập lại. */

import { useEffect, useState } from 'react'
import { useAuth } from '../../../../context/AuthContext'
import { changePassword } from '../../../../services/auth-api'
import { errText } from '../scan/scanModel'
import { Banner } from '../scan/ScanParts'
import { btn, card, column, fieldInput, hint, label } from '../scan/scanUi'
import { changePasswordError } from './myFgOutputModel'

export default function ChangePasswordSheet({ onClose }: { onClose: () => void }) {
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [again, setAgain] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [done, setDone] = useState(false)
  const { logout } = useAuth()

  // Máy chủ đã thu hồi mọi phiên: báo xong rồi tự đăng xuất, trang /floor tự chuyển về đăng nhập.
  useEffect(() => {
    if (!done) return
    const t = setTimeout(logout, 2500)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [done])

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const bad = changePasswordError(current, next, again)
    if (bad) { setErr(bad); return }
    setBusy(true); setErr(null)
    try {
      await changePassword(current, next)
      setDone(true)
    } catch (e2) { setErr(errText(e2)) } finally { setBusy(false) }
  }

  return (
    <form onSubmit={submit} style={{ ...card, ...column(12), marginTop: 16 }} aria-label="Đổi mật khẩu">
      <div style={{ fontSize: 18, fontWeight: 700 }}>Đổi mật khẩu</div>
      {done ? (
        <>
          <Banner tone="info">Đã đổi mật khẩu - đăng nhập lại bằng mật khẩu mới</Banner>
          <button type="button" style={btn(true)} onClick={logout}>Đăng nhập lại</button>
        </>
      ) : (
        <>
          <label><div style={label}>Mật khẩu hiện tại</div>
            <input type="password" autoComplete="current-password" style={fieldInput} value={current} onChange={(e) => setCurrent(e.target.value)} /></label>
          <label><div style={label}>Mật khẩu mới</div>
            <input type="password" autoComplete="new-password" style={fieldInput} value={next} onChange={(e) => setNext(e.target.value)} /></label>
          <label><div style={label}>Nhập lại mật khẩu mới</div>
            <input type="password" autoComplete="new-password" style={fieldInput} value={again} onChange={(e) => setAgain(e.target.value)} /></label>
          <div style={hint}>Mật khẩu mới tối thiểu 8 ký tự.</div>
          {err && <Banner tone="err">{err}</Banner>}
          <button type="submit" disabled={busy} style={btn(true, busy)}>{busy ? 'Đang lưu…' : 'Lưu mật khẩu mới'}</button>
          <button type="button" disabled={busy} style={btn(false)} onClick={onClose}>Hủy</button>
        </>
      )}
    </form>
  )
}
