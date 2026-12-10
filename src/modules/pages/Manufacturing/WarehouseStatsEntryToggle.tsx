'use client'

import { useState } from 'react'
import Modal from '../../../components/Modal'
import { btnSecondary } from '../../../styles/buttons'
import { errMsg } from '../../../utils/errors'
import { setWarehouseStatsEntry } from '../../../services/warehouses-api'

/**
 * Kho thành phẩm còn cờ "nhập thay công nhân" đang bật (chốt 09/12: chuyền kiểm / đóng gói không ghi tên công nhân).
 * Không còn đường bật trên giao diện; kho đang tắt thì không hiện gì. Kho đang bật chỉ có dòng báo + nút Tắt (có hỏi xác nhận).
 * Chỉ Admin thấy.
 */
export default function WarehouseStatsEntryToggle({ wh, onChanged }: {
  wh: { id: string; name: string; statsEntryEnabled?: boolean }
  onChanged: () => void
}) {
  const [open, setOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  if (!wh.statsEntryEnabled) return null
  const close = () => { if (!saving) { setOpen(false); setErr(null) } }
  const confirm = async () => {
    if (saving) return
    setSaving(true)
    setErr(null)
    try {
      await setWarehouseStatsEntry(wh.id, false)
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
      <span style={{ flex: '1 1 140px', minWidth: 0, color: 'var(--text2)' }}>
        Kho này đang bật nhập thay công nhân - chuyền kiểm / đóng gói không ghi tên (chốt 09/12)
      </span>
      <button type="button" onClick={() => { setErr(null); setOpen(true) }} style={{ ...btnSecondary, padding: '4px 10px', fontSize: 12 }}>
        Tắt
      </button>

      <Modal open={open} onClose={close} maxWidth={460}>
        <h3 style={{ margin: '0 0 8px', fontSize: 16, fontWeight: 700 }}>Tắt nhập thay công nhân — {wh.name}</h3>
        <p style={{ margin: 0, fontSize: 13, color: 'var(--text2)', lineHeight: 1.5 }}>
          Tắt thì thủ kho kho này <b>nhập số cho cả tổ, không cần ghi tên công nhân</b>. Số đã nhập kèm tên công nhân vẫn giữ nguyên.
        </p>
        {err && <div style={{ color: 'var(--fg-c62828)', fontSize: 12, marginTop: 12 }}>{err}</div>}
        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 20 }}>
          <button onClick={close} disabled={saving} style={btnSecondary}>Hủy</button>
          <button
            onClick={() => void confirm()} disabled={saving}
            style={{ padding: '8px 18px', border: 'none', borderRadius: 8, fontSize: 13, fontWeight: 600, color: '#fff', background: 'var(--bg-3949ab)', cursor: saving ? 'not-allowed' : 'pointer', opacity: saving ? 0.7 : 1 }}
          >
            {saving ? 'Đang lưu...' : 'Tắt'}
          </button>
        </div>
      </Modal>
    </div>
  )
}
