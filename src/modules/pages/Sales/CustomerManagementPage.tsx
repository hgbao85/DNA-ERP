import { useState } from 'react'
import { useFetch } from '../../../hooks/useFetch'
import { useConfirm } from '../../../hooks/useConfirm'
import * as api from '../../../services/api'
import { Plus, Pencil, Trash2, X, Users } from 'lucide-react'
import type { SalesCustomer, SalesOrder } from '../../../types/sales'
import Modal from '../../../components/Modal'
import EmptyState from '../../../components/EmptyState'
import LoadingState from '../../../components/LoadingState'
import LoadErrorState from '../../../components/LoadErrorState'
import { btnSecondary } from '../../../styles/buttons'
import { BossPageHeader } from '../Boss/bossUi'
import { buttonStyle } from '../../../components/ui/Button'
import { tableWrap, tableScrollBox, th as tableTh } from '../../../styles/table'
import { useIsMobile } from '../../../hooks/useMediaQuery'
import { useRealtimeRefetch } from '../../../realtime/hooks'
import { errMsg } from '../../../utils/errors'
import { getSalesStaff } from '../../../services/customers-api'
import { completedPoCount } from './customerPoCount'
import { fmtQty } from '../../../utils/numberFormat'

// salesOwnerId '' = chưa khai Sales phụ trách (lượt 6c).
const EMPTY_FORM = { name: '', phone: '', email: '', address: '', note: '', salesOwnerId: '' }

// Số PO đã hoàn thành (quyết định 24/09, bỏ dòng SKU đã huỷ): xem customerPoCount.ts.

// 01/12/2026: readOnly (Giám đốc chỉ xem) ẩn nút thêm / sửa / xoá.
export default function CustomerManagementPage({ readOnly = false }: { readOnly?: boolean } = {}) {
  const { data: customers, isLoading, error, refetch } = useFetch<SalesCustomer[]>(() => api.getSalesCustomers())
  const { data: pos, refetch: refetchPos } = useFetch<SalesOrder[]>(() => api.getSalesOrders())
  useRealtimeRefetch(['sales-orders'], refetchPos)
  const { data: salesStaff } = useFetch(() => getSalesStaff())
  const [modal, setModal] = useState<'new' | SalesCustomer | null>(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const isMobile = useIsMobile()
  const { ask, confirmModal } = useConfirm()

  const openNew = () => { setForm(EMPTY_FORM); setSaveError(''); setModal('new') }
  const openEdit = (c: SalesCustomer) => {
    setForm({
      name: c.name, phone: c.phone ?? '', email: c.email ?? '', address: c.address ?? '', note: c.note ?? '',
      salesOwnerId: c.salesOwnerId ?? '',
    })
    setSaveError('')
    setModal(c)
  }

  const handleSave = async () => {
    setSaving(true)
    setSaveError('')
    try {
      const payload = {
        name: form.name.trim(),
        phone: form.phone.trim(),
        email: form.email.trim() || undefined,
        address: form.address.trim() || undefined,
        note: form.note.trim() || undefined,
        salesOwnerId: form.salesOwnerId || null,
      }
      if (modal === 'new') await api.createSalesCustomer(payload)
      else await api.updateSalesCustomer((modal as SalesCustomer).id, payload)
      await refetch()
      setModal(null)
    } catch (e) {
      // 01/12/2026: trước đây không bắt lỗi -> BE từ chối (403, trùng mã, sai dữ liệu) mà màn không báo gì.
      setSaveError(errMsg(e, 'Không lưu được khách hàng'))
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = (c: SalesCustomer) => {
    ask(
      { title: 'Xoá khách hàng', message: `Xoá khách hàng "${c.name}"? Hành động này không thể hoàn tác.`, danger: true, confirmLabel: 'Xoá' },
      async () => {
        await api.deleteSalesCustomer(c.id)
        await refetch()
      },
    )
  }

  if (isLoading) return <LoadingState />
  if (error || !customers) return <LoadErrorState error={error ?? 'Không rõ nguyên nhân'} onRetry={refetch} />

  return (
    <div>
      <BossPageHeader
        title="Quản lí khách hàng"
        subtitle={`${customers?.length ?? 0} khách hàng`}
        actions={!readOnly && (
          <button onClick={openNew} style={buttonStyle('primary', isMobile ? 'lg' : 'md')}>
            <Plus size={14} /> Thêm khách hàng
          </button>
        )}
      />

      {isMobile ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {(customers ?? []).map((c) => (
            <div key={c.id} className="card" style={{ padding: '12px 14px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 700, wordBreak: 'break-word' }}>{c.name}</div>
                  <div style={{ fontSize: 13, marginTop: 2 }}>{c.phone}</div>
                </div>
                {!readOnly && <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                  <button onClick={() => openEdit(c)} aria-label="Sửa khách hàng" style={{ padding: 8, border: '1px solid var(--border)', borderRadius: 'var(--radius)', background: 'transparent', cursor: 'pointer', display: 'flex', alignItems: 'center' }}>
                    <Pencil size={14} />
                  </button>
                  <button onClick={() => handleDelete(c)} aria-label="Xoá khách hàng" style={{ padding: 8, border: '1px solid var(--fg-fca5a5)', borderRadius: 'var(--radius)', background: 'transparent', cursor: 'pointer', display: 'flex', alignItems: 'center', color: 'var(--fg-e24b4a)' }}>
                    <Trash2 size={14} />
                  </button>
                </div>}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 2, marginTop: 8, fontSize: 12, color: 'var(--text2)', wordBreak: 'break-word' }}>
                {c.email && <span>{c.email}</span>}
                {c.address && <span>{c.address}</span>}
                <span>PO đã hoàn thành: <b style={{ color: 'var(--text)' }}>{fmtQty(completedPoCount((pos ?? []).filter((p) => p.customerId === String(c.id))))}</b></span>
              </div>
            </div>
          ))}
          {(customers ?? []).length === 0 && (
            <EmptyState icon={<Users size={28} />} message="Chưa có khách hàng nào" />
          )}
        </div>
      ) : (
      <div style={tableWrap}><div style={tableScrollBox}>
        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
          <thead>
            <tr style={{ borderBottom: '1px solid var(--border)', background: 'var(--surface2)' }}>
              {['Mã khách hàng', 'SĐT', 'Email', 'Địa chỉ', 'Sales phụ trách', 'PO đã hoàn thành', ...(readOnly ? [] : ['Hành động'])].map(h => (
                <th key={h} style={{ ...tableTh, padding: '10px 12px', ...(h === 'PO đã hoàn thành' ? { textAlign: 'right' } : null) }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {(customers ?? []).map((c) => (
              <tr key={c.id} style={{ borderBottom: '1px solid var(--border)' }}>
                <td style={{ padding: '10px 12px', fontWeight: 600 }}>{c.name}</td>
                <td style={{ padding: '10px 12px', fontSize: 13 }}>{c.phone || '—'}</td>
                <td style={{ padding: '10px 12px', fontSize: 13 }}>{c.email || '—'}</td>
                <td style={{ padding: '10px 12px', fontSize: 13 }}>{c.address || '—'}</td>
                <td style={{ padding: '10px 12px', fontSize: 13 }}>{c.salesOwnerName || '—'}</td>
                <td style={{ padding: '10px 12px', fontSize: 13, fontWeight: 600, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>
                  {fmtQty(completedPoCount((pos ?? []).filter((p) => p.customerId === String(c.id))))}
                </td>
                {!readOnly && <td style={{ padding: '10px 12px' }}>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button onClick={() => openEdit(c)} title="Sửa" aria-label="Sửa khách hàng" style={{ width: 32, height: 32, padding: 0, border: '1px solid var(--border)', borderRadius: 'var(--radius)', background: 'transparent', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <Pencil size={14} />
                    </button>
                    <button onClick={() => handleDelete(c)} title="Xoá" aria-label="Xoá khách hàng" style={{ width: 32, height: 32, padding: 0, border: '1px solid var(--fg-fca5a5)', borderRadius: 'var(--radius)', background: 'transparent', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--fg-e24b4a)' }}>
                      <Trash2 size={14} />
                    </button>
                  </div>
                </td>}
              </tr>
            ))}
            {(customers ?? []).length === 0 && (
              <tr><td colSpan={readOnly ? 6 : 7} style={{ padding: 32, textAlign: 'center', color: 'var(--text2)' }}><div className="table-empty-msg">Chưa có khách hàng nào</div></td></tr>
            )}
          </tbody>
        </table>
      </div></div>
      )}

      <Modal open={!!modal} onClose={() => setModal(null)} maxWidth={480}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-5)' }}>
              <div style={{ fontWeight: 700, fontSize: 17 }}>{modal === 'new' ? 'Thêm khách hàng mới' : 'Cập nhật khách hàng'}</div>
              <button onClick={() => setModal(null)} style={{ background: 'transparent', border: 'none', cursor: 'pointer' }}><X size={18} /></button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
              <Field label="Mã khách hàng *">
                <input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} placeholder="Mã khách hàng" />
              </Field>
              <Field label="Số điện thoại *">
                <input value={form.phone} onChange={e => setForm(f => ({ ...f, phone: e.target.value }))} placeholder="09xxxxxxxx" />
              </Field>
              <Field label="Email">
                <input value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} placeholder="email@vidu.com" />
              </Field>
              <Field label="Địa chỉ">
                <input value={form.address} onChange={e => setForm(f => ({ ...f, address: e.target.value }))} placeholder="Địa chỉ" />
              </Field>
              <Field label="Ghi chú">
                <input value={form.note} onChange={e => setForm(f => ({ ...f, note: e.target.value }))} placeholder="Ghi chú" />
              </Field>
              <Field label="Sales phụ trách">
                <select value={form.salesOwnerId} onChange={e => setForm(f => ({ ...f, salesOwnerId: e.target.value }))} aria-label="Sales phụ trách">
                  <option value="">Chưa khai (Sales nào cũng gán hàng “chưa rõ PO” được)</option>
                  {(salesStaff ?? []).map((u) => <option key={u.id} value={u.id}>{u.name} ({u.username})</option>)}
                </select>
              </Field>
            </div>

            {saveError && <div style={{ marginTop: 'var(--space-4)', fontSize: 13, color: 'var(--fg-dc2626)', whiteSpace: 'pre-line' }}>{saveError}</div>}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 'var(--space-6)' }}>
              <button onClick={() => setModal(null)} style={btnSecondary}>Hủy</button>
              <button onClick={handleSave} disabled={saving || !form.name.trim() || !form.phone.trim()} style={buttonStyle('primary', 'md', saving || !form.name.trim() || !form.phone.trim())}>
                {saving ? 'Đang lưu...' : 'Lưu'}
              </button>
            </div>
      </Modal>

      {confirmModal}
    </div>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--text2)', display: 'block', marginBottom: 6 }}>{label}</label>
      {children}
    </div>
  )
}
