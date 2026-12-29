'use client'

/** Nhập khúc thừa xưởng giữ lại vào kho Phôi: nhiều dòng một lần, lưu thành cây lẻ để phần cắt dùng tiếp. */
import { useState } from 'react'
import { X } from 'lucide-react'
import * as api from '../../../services/api'
import type { BePhoiOffcuts } from '../../../services/phoi-offcuts-api'
import Modal from '../../../components/Modal'
import Button from '../../../components/ui/Button'
import { useIsMobile } from '../../../hooks/useMediaQuery'
import { useRetrySafeKey } from '../../../hooks/useRetrySafeKey'
import { errMsg } from '../../../utils/errors'
import { fmtNum } from '../../../utils/numberFormat'
import { NoteList } from '../Boss/bossUi'
import { daiSeLuu, docDai, docKhucThua, type DongKhucThua } from './khucThuaModel'

const DONG_TRONG: DongKhucThua = { materialId: '', dai: '', soCay: '' }

export default function NhapKhucThuaModal({ kho, steels, onClose, onDone }: {
  kho: BePhoiOffcuts['editableWarehouses'][number]
  steels: BePhoiOffcuts['steels']
  onClose: () => void
  onDone: () => void
}) {
  const isMobile = useIsMobile()
  const retry = useRetrySafeKey()
  const [dong, setDong] = useState<DongKhucThua[]>([DONG_TRONG])
  const [ghiChu, setGhiChu] = useState('')
  const [busy, setBusy] = useState(false)
  const [loi, setLoi] = useState<string | null>(null)
  const sua = (i: number, moi: Partial<DongKhucThua>) => setDong(ds => ds.map((d, idx) => (idx === i ? { ...d, ...moi } : d)))

  const luu = async () => {
    const doc = docKhucThua(dong)
    setLoi(doc.loi)
    if (doc.loi) return
    const data = { warehouseId: kho.id, lines: doc.lines, note: ghiChu.trim() || undefined }
    setBusy(true)
    try {
      await api.addPhoiOffcuts(data, retry.take(data))
      retry.settle()
      onDone()
    } catch (e) {
      retry.settle(e)
      setLoi(errMsg(e, 'Không lưu được khúc thừa'))
      setBusy(false)
    }
  }

  const input: React.CSSProperties = {
    width: '100%', minWidth: 0, height: isMobile ? 44 : 36, padding: '0 10px', boxSizing: 'border-box', borderRadius: 8,
    border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text)', fontSize: 13, fontFamily: 'inherit',
  }
  return (
    <Modal open onClose={busy ? undefined : onClose} maxWidth={560} zIndex={2000}>
      <h3 style={{ margin: '0 0 6px', fontSize: 16, fontWeight: 700 }}>Nhập khúc thừa · {kho.name}</h3>
      <div style={{ margin: '0 0 14px', fontSize: 13, color: 'var(--text2)' }}>
        <NoteList items={[
          'Khúc còn dài, xưởng giữ lại để cắt tiếp.',
          'Đoạn cắt dư đã tự vào kho, không nhập ở đây.',
        ]} />
      </div>
      <div style={{ display: 'grid', gap: isMobile ? 14 : 8 }}>
        {dong.map((d, i) => {
          const dai = docDai(d.dai)
          return (
            <div key={i} style={{ display: 'grid', gap: '4px 8px', alignItems: 'center', gridTemplateColumns: `${isMobile ? 'minmax(0, 1fr) minmax(0, 1fr)' : 'minmax(0, 1fr) 120px 90px'}${dong.length > 1 ? ' 36px' : ''}` }}>
              <select value={d.materialId} onChange={e => sua(i, { materialId: e.target.value })} aria-label={`Loại sắt dòng ${i + 1}`}
                style={{ ...input, ...(isMobile && { gridColumn: '1 / -1' }) }}>
                <option value="">Chọn loại sắt</option>
                {steels.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
              </select>
              <input value={d.dai} onChange={e => sua(i, { dai: e.target.value })} inputMode="decimal" placeholder="Dài (mm)" aria-label={`Chiều dài dòng ${i + 1} (mm)`} style={input} />
              <input value={d.soCay} onChange={e => sua(i, { soCay: e.target.value })} inputMode="numeric" placeholder="Số cây" aria-label={`Số cây dòng ${i + 1}`} style={input} />
              {dong.length > 1 && (
                <button type="button" onClick={() => setDong(ds => ds.filter((_, idx) => idx !== i))} aria-label={`Bỏ dòng ${i + 1}`}
                  style={{ height: 36, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', border: 'none', background: 'none', color: 'var(--text3)', cursor: 'pointer' }}>
                  <X size={16} />
                </button>
              )}
              {dai !== null && dai >= 50 && daiSeLuu(dai) !== dai && (
                <div style={{ gridColumn: '1 / -1', fontSize: 12, color: 'var(--text2)', textAlign: isMobile ? 'left' : 'right' }}>
                  Lưu {fmtNum(daiSeLuu(dai))} mm (làm tròn xuống bội 50)
                </div>
              )}
            </div>
          )
        })}
        {/* Nhiều khúc thường cùng một loại sắt nên dòng mới giữ loại sắt của dòng trên. */}
        <Button size="sm" style={{ justifySelf: 'start' }} onClick={() => setDong(ds => [...ds, { ...DONG_TRONG, materialId: ds[ds.length - 1].materialId }])}>
          Thêm dòng
        </Button>
        <input value={ghiChu} onChange={e => setGhiChu(e.target.value)} maxLength={500} placeholder="Ghi chú (không bắt buộc)" aria-label="Ghi chú" style={input} />
      </div>
      {loi && <div role="alert" style={{ marginTop: 10, color: 'var(--fg-c62828)', fontSize: 13 }}>{loi}</div>}
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 16 }}>
        <Button size={isMobile ? 'lg' : 'md'} onClick={onClose} disabled={busy}>Hủy</Button>
        <Button variant="primary" size={isMobile ? 'lg' : 'md'} onClick={() => void luu()} disabled={busy}>{busy ? 'Đang lưu...' : 'Lưu vào kho'}</Button>
      </div>
    </Modal>
  )
}
