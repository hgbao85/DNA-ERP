'use client'

import { useState } from 'react'
import Modal from '../../../components/Modal'
import { btnSecondary } from '../../../styles/buttons'
import { errMsg } from '../../../utils/errors'
import { setWarehouseStatsEntry } from '../../../services/warehouses-api'

/**
 * Công tắc "Nhập thay công nhân chuyền kiểm / đóng gói" của MỘT kho thành phẩm (10/12/2026, chuyển từ trang Người dùng sang
 * Quản lý kho, đặt cạnh từng kho). Bật thì thủ kho kho đó phải chọn công nhân mỗi lần nhập chuyền kiểm / đóng gói.
 * Có hộp xác nhận nói rõ hệ quả. Chỉ Admin thấy.
 */
export default function WarehouseStatsEntryToggle({ wh, onChanged }: {
  wh: { id: string; name: string; statsEntryEnabled?: boolean }
  onChanged: () => void
}) {
  const [open, setOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const on = !!wh.statsEntryEnabled
  const turnOn = !on
  const close = () => { if (!saving) { setOpen(false); setErr(null) } }
  const confirm = async () => {
    if (saving) return
    setSaving(true)
    setErr(null)
    try {
      await setWarehouseStatsEntry(wh.id, turnOn)
      setOpen(false)
      onChanged()
    } catch (e) {
      setErr(errMsg(e, 'Không đổi được'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginTop: 6, fontSize: 12 }}>
      <span style={{ flex: '1 1 140px', minWidth: 0, color: 'var(--text2)' }}>Nhập thay công nhân: <b>{on ? 'đang bật' : 'đang tắt'}</b></span>
      <button type="button" onClick={() => { setErr(null); setOpen(true) }} style={{ ...btnSecondary, padding: '4px 10px', fontSize: 12 }}>
        {on ? 'Tắt' : 'Bật'}
      </button>
      <span style={{ flexBasis: '100%', color: 'var(--text3)' }}>Bật thì thủ kho phải chọn công nhân đã làm khi nhập chuyền kiểm / đóng gói.</span>

      <Modal open={open} onClose={close} maxWidth={460}>
        <h3 style={{ margin: '0 0 8px', fontSize: 16, fontWeight: 700 }}>
          {turnOn ? 'Bật' : 'Tắt'} nhập thay công nhân — {wh.name}
        </h3>
        {turnOn ? (
          <p style={{ margin: 0, fontSize: 13, color: 'var(--text2)', lineHeight: 1.5 }}>
            Từ lúc bật, thủ kho kho này <b>phải chọn công nhân đã làm</b> mỗi lần nhập chuyền kiểm / đóng gói, không chọn thì không lưu được.
            Chỉ bật khi quản lý sản xuất đã tạo đủ tài khoản công nhân chuyền kiểm / đóng gói cho kho này.
          </p>
        ) : (
          <p style={{ margin: 0, fontSize: 13, color: 'var(--text2)', lineHeight: 1.5 }}>
            Tắt thì thủ kho kho này <b>nhập như trước, không cần ghi tên công nhân</b>. Số đã nhập kèm tên công nhân vẫn giữ nguyên.
          </p>
        )}
        {err && <div style={{ color: 'var(--fg-c62828)', fontSize: 12, marginTop: 12 }}>{err}</div>}
        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 20 }}>
          <button onClick={close} disabled={saving} style={btnSecondary}>Hủy</button>
          <button
            onClick={() => void confirm()} disabled={saving}
            style={{ padding: '8px 18px', border: 'none', borderRadius: 8, fontSize: 13, fontWeight: 600, color: '#fff', background: 'var(--bg-3949ab)', cursor: saving ? 'not-allowed' : 'pointer', opacity: saving ? 0.7 : 1 }}
          >
            {saving ? 'Đang lưu...' : turnOn ? 'Bật' : 'Tắt'}
          </button>
        </div>
      </Modal>
    </div>
  )
}
