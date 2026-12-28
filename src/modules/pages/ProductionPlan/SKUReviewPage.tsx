import { useEffect, useState } from 'react'
import { focusAttr } from '../../../utils/notificationLink'
import { fmtDateTime } from '../../../utils/dateFormat'
import { useUrlDetail } from '../../../hooks/useUrlState'
import { useFetch } from '../../../hooks/useFetch'
import * as api from '../../../services/api'
import { ImagePlus, Plus, X } from 'lucide-react'
import { useAuth } from '../../../context/AuthContext'
import type { Sku, CreateSkuPayload } from '../../../types/sku'
import { showLoadContMissingTag, LOAD_CONT_MISSING_LABEL } from '../../../utils/containerLoad'
import { SKUDetail, SkuMobileCard, SkuStatusBadge, STATUS_MAP, needsManhReview, needsDetailReview } from './SKUDetail'
import { useIsMobile } from '../../../hooks/useMediaQuery'
import SearchInput from '../../../components/SearchInput'
import SearchableSelect from '../../../components/SearchableSelect'
import FilterPills from '../../../components/FilterPills'
import LoadingState from '../../../components/LoadingState'
import LoadErrorState from '../../../components/LoadErrorState'
import { ACCENT_SOLID, buttonStyle } from '../../../components/ui/Button'
import EmptyState from '../../../components/EmptyState'
import { AllClear, BossPageHeader } from '../Boss/bossUi'
import { listTh as thStyle, listTd as tdStyle } from '../../../styles/table'
import type { SalesCustomer } from '../../../types/sales'
import { useRealtimeRefetch } from '../../../realtime/hooks'
import DialogOverlay from '../../../components/DialogOverlay'

// KHSX theo dõi toàn bộ vòng đời SKU; Sếp chỉ cần thấy các item đang chờ mình duyệt. Bước QLSX
// duyệt cục bộ đã bị bỏ khỏi pipeline - trang này giờ chỉ còn 2 role: KHSX và Sếp.
const isPlannerPending = (p: Sku) => p.status !== 'APPROVED' && p.status !== 'DRAFT'
const isBossPending = (p: Sku) => p.status === 'WAITING_BOSS_APPROVAL'

type StatusFilter = 'all' | 'manh' | 'chitiet' | 'boss'
const FILTER_PREDICATES: Record<Exclude<StatusFilter, 'all'>, (p: Sku) => boolean> = {
  manh: needsManhReview,
  chitiet: needsDetailReview,
  boss: isBossPending,
}

const PLANNER_FILTERS: { key: StatusFilter; label: string; color?: string; bg?: string }[] = [
  { key: 'all',     label: 'Tất cả' },
  { key: 'manh',    label: 'Chờ duyệt mảnh',     color: 'var(--fg-c2410c)', bg: 'var(--bg-ffedd5)' },
  { key: 'chitiet', label: 'Chờ duyệt chi tiết', color: 'var(--fg-b45309)', bg: 'var(--bg-fef3c7)' },
  { key: 'boss',    label: STATUS_MAP.WAITING_BOSS_APPROVAL.label, color: STATUS_MAP.WAITING_BOSS_APPROVAL.color, bg: STATUS_MAP.WAITING_BOSS_APPROVAL.bg },
]
const BOSS_FILTERS: { key: StatusFilter; label: string; color?: string; bg?: string }[] = [
  { key: 'all',  label: 'Tất cả' },
  { key: 'boss', label: STATUS_MAP.WAITING_BOSS_APPROVAL.label, color: STATUS_MAP.WAITING_BOSS_APPROVAL.color, bg: STATUS_MAP.WAITING_BOSS_APPROVAL.bg },
]

const emptyForm = (): CreateSkuPayload => ({
  mfgProductId: '', note: '',
})

/** `embedded`: nhúng trong Tổng hợp chờ duyệt của Giám đốc - không vẽ tiêu đề trang thứ hai, rỗng dùng khối chung. */
export default function SKUReviewPage({ embedded = false }: { embedded?: boolean } = {}) {
  const { isBoss } = useAuth()
  const isPending = isBoss ? isBossPending : isPlannerPending
  const FILTERS = isBoss ? BOSS_FILTERS : PLANNER_FILTERS
  const { data: skus = [], isLoading, error: skusError, refetch } = useFetch(() => api.getSkus(), [])
  // Realtime: SKU mới/đổi trạng thái -> làm mới hàng chờ duyệt.
  useRealtimeRefetch(['skus'], refetch)
  const { data: customers } = useFetch<SalesCustomer[]>(() => api.getSalesCustomers(), [])

  const [search, setSearch]             = useState('')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  // SKU đang mở nằm trên URL (?sku=) để nút Back / F5 / gửi link giữ đúng SKU. `freshPf`: bản lúc mở / vừa duyệt / sửa / tải lại,
  // dùng thay dòng trong danh sách (duyệt xong SKU có thể rời hàng chờ nhưng người dùng vẫn đang xem).
  const [skuParam, openSku, closeSku]   = useUrlDetail('sku')
  const [freshPf, setFreshPf]           = useState<Sku | null>(null)
  const selectedPf = skuParam === null ? null
    // Vào bằng link / F5: chỉ mở SKU còn trong hàng chờ, như lúc bấm từ danh sách.
    : freshPf?.id === skuParam ? freshPf : ((skus ?? []) as Sku[]).find(p => p.id === skuParam && isPending(p)) ?? null
  // Rời chi tiết bằng nút Back của trình duyệt: bỏ bản cũ, lần mở sau lấy dữ liệu mới.
  useEffect(() => { if (skuParam === null) setFreshPf(null) }, [skuParam])
  const closeSelected = () => { setFreshPf(null); closeSku() }
  const isMobile = useIsMobile()

  // Create form state
  const [showForm, setShowForm]         = useState(false)
  const [form, setForm]                 = useState<CreateSkuPayload>(emptyForm)
  const [customerName, setCustomerName] = useState('')
  // Ảnh chỉ giữ ở trình duyệt cho tới khi bấm "Thêm SKU" (upload lúc đó, xem doCreateSku) —
  // đóng form/huỷ thì không có gì lên Cloudinary.
  const [imageFile, setImageFile]       = useState<File | null>(null)
  const [imagePreview, setImagePreview] = useState<string | null>(null)
  const [submitting, setSubmitting]     = useState(false)
  const [formError, setFormError]       = useState<string | null>(null)
  const [success, setSuccess]           = useState(false)
  const [refreshingSelected, setRefreshingSelected] = useState(false)

  useEffect(() => {
    if (!imageFile) { setImagePreview(null); return }
    const url = URL.createObjectURL(imageFile)
    setImagePreview(url)
    return () => URL.revokeObjectURL(url)
  }, [imageFile])

  const closeForm = () => { setShowForm(false); setForm(emptyForm()); setCustomerName(''); setImageFile(null); setFormError(null) }

  const pickImage = (file: File | undefined) => {
    if (!file) return
    setFormError(null)
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type)) { setFormError('Chỉ chấp nhận ảnh JPEG/PNG/WEBP/GIF'); return }
    if (file.size > 5 * 1024 * 1024) { setFormError('Ảnh tối đa 5MB'); return }
    setImageFile(file)
  }

  // Edit form state — sửa SKU + khách hàng, chỉ mở được khi SKU đang IN_PROGRESS (BE chặn ở mọi
  // trạng thái khác, xem SkusService.update()). Chỉ 1 ô "SKU" (khớp UX lúc tạo mới, xem
  // doCreateSku) — gán cùng giá trị cho cả factoryCode lẫn name, không tách 2 ô như dữ liệu BE
  // thật vì tạo mới cũng chưa từng cho phép 2 giá trị khác nhau.
  const [editingPf, setEditingPf]               = useState<Sku | null>(null)
  const [editSkuCode, setEditSkuCode]           = useState('')
  const [editCustomerName, setEditCustomerName] = useState('')
  const [editSubmitting, setEditSubmitting]     = useState(false)
  const [editError, setEditError]               = useState<string | null>(null)

  const openEdit = (pf: Sku, e: React.MouseEvent) => {
    e.stopPropagation()
    setEditingPf(pf)
    setEditSkuCode(pf.mfgProduct?.factoryCode ?? '')
    setEditCustomerName(pf.customerName ?? '')
    setEditError(null)
  }
  const closeEdit = () => { setEditingPf(null); setEditError(null) }

  const handleEditSubmit = async () => {
    if (!editingPf) return
    const skuCode = editSkuCode.trim()
    if (!skuCode) { setEditError('Vui lòng nhập SKU'); return }

    setEditSubmitting(true)
    setEditError(null)
    try {
      const updated = await api.updateSku(editingPf.id, {
        factoryCode: skuCode,
        name: skuCode,
        customerName: editCustomerName.trim() || undefined,
      })
      closeEdit()
      refetch()
      if (selectedPf?.id === editingPf.id) setFreshPf(updated)
    } catch (e: unknown) {
      setEditError(e instanceof Error ? e.message : 'Không thể sửa SKU')
    } finally {
      setEditSubmitting(false)
    }
  }

  const doCreateSku = async (mfgProductId: string, skuCode: string) => {
    const imageUrl = imageFile ? await api.uploadImage(imageFile) : undefined
    const createdSku = await api.createSku({
      mfgProductId,
      note: skuCode,
      customerName:  customerName.trim() || undefined,
      imageUrl,
    })
    if (createdSku?.id != null) {
    }
    closeForm()
    setSuccess(true)
    refetch()
    setTimeout(() => setSuccess(false), 4000)
  }

  const handleSubmit = async () => {
    const skuCode = (form.note ?? '').trim()
    if (!skuCode) { setFormError('Vui lòng nhập SKU'); return }

    setSubmitting(true)
    setFormError(null)
    try {
      // Mỗi lần "Tạo SKU mới" luôn là 1 sản phẩm (MfgProduct) riêng, KHÔNG tái dùng sản phẩm cùng
      // mã: 2 khách có thể dùng cùng 1 mã SKU cho 2 kết cấu khác nhau (VD "J55.T4 MỚI (BÀN 4)"
      // GOPLUS vs MEYING) — gộp chung sẽ dùng chung BOM/định mức. BE đã bỏ unique factoryCode.
      const product = await api.createMfgProduct({ factoryCode: skuCode, name: skuCode })
      await doCreateSku(product.id, skuCode)
    } catch (e: unknown) {
      setFormError(e instanceof Error ? e.message : 'Không thể tạo SKU')
    } finally {
      setSubmitting(false)
    }
  }

  // Trừ Sku sinh tự động khi PM "xác nhận sản xuất" (LenhSXPage) — không phải SKU do KHSX tạo,
  // chỉ phục vụ "Lệnh kiểm tra vật tư".
  const pending = ((skus ?? []) as Sku[]).filter(p => isPending(p) && p.origin !== 'PRODUCTION_CONFIRM')
  const countByStatus = (s: StatusFilter) => s === 'all' ? pending.length : pending.filter(FILTER_PREDICATES[s]).length

  const afterFilter = statusFilter === 'all' ? pending : pending.filter(FILTER_PREDICATES[statusFilter])
  const q = search.trim().toLowerCase()
  const displayed = q
    ? afterFilter.filter(p =>
        [p.mfgProduct?.factoryCode, p.mfgProduct?.name, p.customerName]
          .some(v => v?.toLowerCase().includes(q))
      )
    : afterFilter

  const handleApproveDetail = async () => {
    if (!selectedPf) return
    const updated = await api.approveDetailSku(selectedPf.id)
    refetch()
    setFreshPf(updated)
  }

  // Việc duyệt từng nhóm định mức mảnh (và ghi log) đã xảy ra ngay trong SKUDetail trước khi gọi
  // callback này — ở đây chỉ cần xác nhận nhánh mảnh đã forward xong (độc lập với chi tiết, xem
  // advanceForwardedTrack ở BE) và làm mới dữ liệu.
  const handleApproveParts = async () => {
    if (!selectedPf) return
    const updated = await api.approvePartsSku(selectedPf.id)
    refetch()
    setFreshPf(updated)
  }

  // Sếp duyệt lần cuối — SKU chính thức bắt đầu sản xuất. KHÔNG tự bắt lỗi ở đây - ném lên cho
  // FinalReviewAction (SKUDetail.tsx) hiện inline ngay trong modal xác nhận (giữ modal mở tới khi
  // biết chắc thành công), thay vì tự alert() rồi để modal đóng ngay như đã duyệt xong.
  const handleApproveBossRequest = async () => {
    if (!selectedPf) return
    await api.approveFullSku(selectedPf.id)
    refetch()
    closeSelected()
  }

  // Sếp từ chối toàn bộ SKU — trả về cho KHSX duyệt lại từng mục (không bắt bộ phận chuyên trách
  // nào nhập lại, xem rejectToDetailReview ở service). Cùng lý do không tự bắt lỗi như trên.
  const handleBossReject = async (reason?: string) => {
    if (!selectedPf) return
    await api.rejectSkuByBoss(selectedPf.id, reason)
    refetch()
    closeSelected()
  }

  // Lấy lại đúng SKU đang xem — cần khi 1 trong 4 account chuyên trách vừa nhập/duyệt định mức
  // ở phiên đăng nhập khác, để cập nhật trạng thái + dữ liệu mới nhất mà không phải tải lại cả trang.
  const handleRefreshSelected = async () => {
    if (!selectedPf) return
    setRefreshingSelected(true)
    try {
      const fresh = await api.getSku(selectedPf.id)
      setFreshPf(fresh)
      refetch()
    } finally {
      setRefreshingSelected(false)
    }
  }

  const editModal = editingPf && (
    <DialogOverlay
      onClose={() => closeEdit()}
      style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 12 }}
    >
      <div style={{ background: 'var(--surface)', borderRadius: 14, width: '100%', maxWidth: 480, boxShadow: '0 8px 40px rgba(0,0,0,0.18)' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '16px 20px', background: 'var(--bg-f0fdf4)', borderBottom: '1px solid var(--fg-bbf7d0)', borderTopLeftRadius: 14, borderTopRightRadius: 14 }}>
          <span style={{ fontSize: 15, fontWeight: 700, color: 'var(--fg-15803d)' }}>Sửa SKU</span>
          <button onClick={closeEdit} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 4, color: 'var(--text3)', display: 'flex' }}>
            <X size={18} />
          </button>
        </div>
        <div style={{ padding: '20px 20px 8px', display: 'flex', flexDirection: 'column', gap: 4 }}>
          <div>
            <label style={labelStyle}>SKU <span style={{ color: 'var(--fg-dc2626)' }}>*</span></label>
            <input
              autoFocus type="text" value={editSkuCode}
              onChange={e => setEditSkuCode(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') handleEditSubmit() }}
              placeholder="Nhập SKU"
              style={inputStyle}
            />
          </div>
          <div>
            <label style={labelStyle}>Mã khách hàng</label>
            <SearchableSelect
              displayValue={editCustomerName}
              options={customers ?? []}
              getKey={c => String(c.id)}
              getSearchText={c => `${c.name} ${c.phone}`}
              renderOption={c => <><strong>{c.name}</strong> <span style={{ color: 'var(--text3)' }}>— {c.phone}</span></>}
              onSelect={c => setEditCustomerName(c.name)}
              onQueryChange={setEditCustomerName}
              placeholder="Tìm hoặc nhập Mã khách hàng"
              emptyText="Không tìm thấy — có thể nhập tên mới"
            />
          </div>
          {editError && (
            <div style={{ padding: '8px 12px', fontSize: 12.5, color: 'var(--fg-c62828)', background: 'rgba(198,40,40,.08)', border: '1px solid rgba(198,40,40,.3)', borderRadius: 8 }}>{editError}</div>
          )}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 8, padding: '16px 20px', borderTop: '1px solid var(--fg-e7f9ee)', marginTop: 12 }}>
          <button onClick={closeEdit} style={{ padding: '8px 18px', fontSize: 13, fontWeight: 600, borderRadius: 8, border: '1px solid var(--border)', background: 'var(--surface2)', color: 'var(--text)', cursor: 'pointer' }}>
            Hủy
          </button>
          <button
            onClick={handleEditSubmit} disabled={editSubmitting}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 20px', background: ACCENT_SOLID, color: '#fff', border: 'none', borderRadius: 8, fontWeight: 600, fontSize: 13, cursor: editSubmitting ? 'not-allowed' : 'pointer', opacity: editSubmitting ? 0.7 : 1 }}
          >
            {editSubmitting ? 'Đang lưu...' : 'Lưu'}
          </button>
        </div>
      </div>
    </DialogOverlay>
  )

  if (selectedPf) {
    return (
      <>
        <SKUDetail
          key={`${selectedPf.id}-${selectedPf.status}`}
          pf={selectedPf}
          onBack={() => { closeSelected(); refetch() }}
          onApproveDetail={handleApproveDetail}
          onApproveParts={handleApproveParts}
          onApproveBossRequest={handleApproveBossRequest}
          onBossReject={handleBossReject}
          onRefresh={handleRefreshSelected}
          refreshing={refreshingSelected}
          onEdit={e => openEdit(selectedPf, e)}
        />
        {editModal}
      </>
    )
  }

  return (
    <div>
      {embedded ? (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: success ? 12 : 0, flexWrap: 'wrap' }}>
          <div>
            {success && <span style={{ fontSize: 13, color: 'var(--fg-16a34a)', fontWeight: 600, display: 'block' }}>✓ Đã thêm thành công</span>}
          </div>
          {/* Chỉ KHSX mới được tạo SKU mới — Sếp chỉ duyệt. */}
          {!isBoss && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <button
              onClick={() => setShowForm(true)}
              style={{ ...buttonStyle('primary', 'md'), whiteSpace: 'nowrap' }}
            >
              <Plus size={14} /> Tạo SKU mới
            </button>
            </div>
          )}
        </div>
      ) : (
        <BossPageHeader
          title="Duyệt SKU"
          subtitle={success ? <span style={{ color: 'var(--fg-16a34a)', fontWeight: 600 }}>✓ Đã thêm thành công</span> : undefined}
          /* Chỉ KHSX mới được tạo SKU mới — Sếp chỉ duyệt. */
          actions={!isBoss ? (
            <button
              onClick={() => setShowForm(true)}
              style={{ ...buttonStyle('primary', 'md'), whiteSpace: 'nowrap' }}
            >
              <Plus size={14} /> Tạo SKU mới
            </button>
          ) : undefined}
        />
      )}

      {/* Create form modal */}
      {showForm && (
        <DialogOverlay
          onClose={() => closeForm()}
          style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 12 }}
        >
          <div style={{ background: 'var(--surface)', borderRadius: 14, width: '100%', maxWidth: 480, boxShadow: '0 8px 40px rgba(0,0,0,0.18)' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '16px 20px', background: 'var(--bg-f0fdf4)', borderBottom: '1px solid var(--fg-bbf7d0)', borderTopLeftRadius: 14, borderTopRightRadius: 14 }}>
              <span style={{ fontSize: 15, fontWeight: 700, color: 'var(--fg-15803d)' }}>Thông tin SKU mới</span>
              <button onClick={closeForm} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 4, color: 'var(--text3)', display: 'flex' }}>
                <X size={18} />
              </button>
            </div>
            <div style={{ padding: '20px 20px 8px', display: 'flex', flexDirection: 'column', gap: 4 }}>
              <div>
                <label style={labelStyle}>SKU <span style={{ color: 'var(--fg-dc2626)' }}>*</span></label>
                <input
                  autoFocus type="text" value={form.note}
                  onChange={e => setForm({ ...form, note: e.target.value })}
                  onKeyDown={e => { if (e.key === 'Enter') handleSubmit() }}
                  placeholder="Nhập SKU"
                  style={inputStyle}
                />
              </div>
              <div>
                <label style={labelStyle}>Mã khách hàng</label>
                <SearchableSelect
                  displayValue={customerName}
                  options={customers ?? []}
                  getKey={c => String(c.id)}
                  getSearchText={c => `${c.name} ${c.phone}`}
                  renderOption={c => <><strong>{c.name}</strong> <span style={{ color: 'var(--text3)' }}>— {c.phone}</span></>}
                  onSelect={c => setCustomerName(c.name)}
                  onQueryChange={setCustomerName}
                  placeholder="Tìm hoặc nhập Mã khách hàng"
                  emptyText="Không tìm thấy — có thể nhập tên mới"
                />
              </div>
              <div>
                <label style={labelStyle}>Ảnh sản phẩm</label>
                {imagePreview ? (
                  <div style={{ position: 'relative', display: 'inline-block' }}>
                    <img src={imagePreview} alt="Ảnh SKU" style={{ display: 'block', maxWidth: '100%', maxHeight: 180, borderRadius: 8, border: '1px solid var(--border)', objectFit: 'contain' }} />
                    <button
                      type="button" onClick={() => setImageFile(null)} title="Bỏ ảnh"
                      style={{ position: 'absolute', top: 6, right: 6, width: 24, height: 24, borderRadius: '50%', border: 'none', background: 'rgba(0,0,0,0.55)', color: '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0 }}
                    >
                      <X size={14} />
                    </button>
                  </div>
                ) : (
                  <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, padding: '14px 10px', border: '1px dashed var(--border)', borderRadius: 6, fontSize: 13, color: 'var(--text3)', cursor: 'pointer', background: 'var(--surface)' }}>
                    <ImagePlus size={16} /> Chọn ảnh (JPEG/PNG/WEBP/GIF, tối đa 5MB)
                    <input
                      type="file" accept="image/jpeg,image/png,image/webp,image/gif" hidden
                      onChange={e => { pickImage(e.target.files?.[0]); e.target.value = '' }}
                    />
                  </label>
                )}
              </div>
              {formError && (
                <div style={{ padding: '8px 12px', fontSize: 12.5, color: 'var(--fg-c62828)', background: 'rgba(198,40,40,.08)', border: '1px solid rgba(198,40,40,.3)', borderRadius: 8 }}>{formError}</div>
              )}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 8, padding: '16px 20px', borderTop: '1px solid var(--fg-e7f9ee)', marginTop: 12 }}>
              <button onClick={closeForm} style={{ padding: '8px 18px', fontSize: 13, fontWeight: 600, borderRadius: 8, border: '1px solid var(--border)', background: 'var(--surface2)', color: 'var(--text)', cursor: 'pointer' }}>
                Hủy
              </button>
              <button
                onClick={handleSubmit} disabled={submitting}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 20px', background: ACCENT_SOLID, color: '#fff', border: 'none', borderRadius: 8, fontWeight: 600, fontSize: 13, cursor: submitting ? 'not-allowed' : 'pointer', opacity: submitting ? 0.7 : 1 }}
              >
                <Plus size={14} />
                {submitting ? 'Đang lưu...' : 'Thêm SKU'}
              </button>
            </div>
          </div>
        </DialogOverlay>
      )}

      {editModal}

      {/* Status filter + search */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 14, flexWrap: 'wrap' }}>
        <FilterPills options={FILTERS} active={statusFilter} onChange={setStatusFilter} countFor={countByStatus} />
        <div style={{ marginLeft: 'auto', display: 'flex', minWidth: 0, maxWidth: '100%', width: isMobile ? '100%' : 280 }}>
          <SearchInput value={search} onChange={setSearch} placeholder="Tìm SKU, sản phẩm, khách hàng..." width={isMobile ? 1000 : 280} />
        </div>
      </div>

      {isLoading ? (
        <LoadingState />
      ) : skusError ? (
        <LoadErrorState error={skusError} onRetry={refetch} />
      ) : isMobile ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {displayed.map(pf => (
            <SkuMobileCard key={pf.id} pf={pf} onClick={() => { setFreshPf(pf); openSku(pf.id) }}
              note={(pf.bossRejectReason || pf.reopened || showLoadContMissingTag(pf.status, pf.containerLoad)) && (
                <>
                  {pf.reopened && <div style={{ marginTop: 4 }}><span style={{ display: 'inline-block', padding: '2px 8px', fontSize: 11, fontWeight: 700, borderRadius: 20, background: 'var(--bg-eef2ff)', color: 'var(--fg-3949ab)', whiteSpace: 'nowrap' }}>Sửa lại mã đã duyệt</span></div>}
                  {pf.bossRejectReason && (
                    <div style={{ marginTop: 4, fontSize: 12, color: 'var(--fg-dc2626)', fontStyle: 'italic', wordBreak: 'break-word' }}>⚠ Sếp từ chối: {pf.bossRejectReason}</div>
                  )}
                  {showLoadContMissingTag(pf.status, pf.containerLoad) && <div style={{ marginTop: 4 }}><span style={{ display: 'inline-block', padding: '2px 8px', fontSize: 11, fontWeight: 700, borderRadius: 20, background: 'var(--bg-fef3c7)', color: 'var(--fg-b45309)', border: '1px solid var(--fg-d97706)', whiteSpace: 'nowrap' }}>{LOAD_CONT_MISSING_LABEL}</span></div>}
                </>
              )} />
          ))}
          {displayed.length === 0 && (embedded
            ? (q ? <EmptyState message="Không tìm thấy kết quả" /> : <div className="card"><AllClear>Không có SKU nào đang chờ duyệt</AllClear></div>)
            : (
              <div className="card" style={{ padding: 30, textAlign: 'center', color: 'var(--text3)' }}>
                {q ? 'Không tìm thấy kết quả' : 'Không có SKU nào đang chờ duyệt'}
              </div>
            ))}
        </div>
      ) : embedded && displayed.length === 0 ? (
        q ? <EmptyState message="Không tìm thấy kết quả" /> : <div className="card"><AllClear>Không có SKU nào đang chờ duyệt</AllClear></div>
      ) : (

        <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, overflow: 'hidden' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13, tableLayout: 'fixed' }}>
            <colgroup>
              <col style={{ width: 48 }} /><col />
              <col style={{ width: 130 }} />
              <col style={{ width: 160 }} /><col style={{ width: 150 }} />
            </colgroup>
            <thead>
              <tr style={{ background: 'var(--surface2)', textAlign: 'left' }}>
                <th style={thStyle}>#</th>
                <th style={thStyle}>SKU</th>
                <th style={thStyle}>Khách hàng</th>
                <th style={thStyle}>Trạng thái</th>
                <th style={thStyle}>Thời gian tạo</th>
              </tr>
            </thead>
            <tbody>
              {displayed.map(pf => (
                <tr
                  key={pf.id}
                  {...focusAttr('SKU', pf.id)}
                  onClick={() => { setFreshPf(pf); openSku(pf.id) }}
                  style={{ borderTop: '1px solid var(--border)', cursor: 'pointer' }}
                  onMouseEnter={e => (e.currentTarget.style.background = 'var(--bg-f0fdf4)')}
                  onMouseLeave={e => (e.currentTarget.style.background = '')}
                >
                  <td style={{ ...tdStyle, fontWeight: 600, color: 'var(--text3)' }}>{pf.id}</td>
                  <td style={{ ...tdStyle, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    <span style={{ fontWeight: 600 }}>{pf.mfgProduct?.name}</span>
                    {pf.reopened && <div style={{ marginTop: 2 }}><span style={{ display: 'inline-block', padding: '2px 8px', fontSize: 11, fontWeight: 700, borderRadius: 20, background: 'var(--bg-eef2ff)', color: 'var(--fg-3949ab)', whiteSpace: 'nowrap' }}>Sửa lại mã đã duyệt</span></div>}
                    {pf.bossRejectReason && (
                      <div style={{ marginTop: 2, fontSize: 11, color: 'var(--fg-dc2626)', fontStyle: 'italic', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        ⚠ Sếp từ chối: {pf.bossRejectReason}
                      </div>
                    )}
                    {showLoadContMissingTag(pf.status, pf.containerLoad) && <div style={{ marginTop: 2 }}><span style={{ display: 'inline-block', padding: '2px 8px', fontSize: 11, fontWeight: 700, borderRadius: 20, background: 'var(--bg-fef3c7)', color: 'var(--fg-b45309)', border: '1px solid var(--fg-d97706)', whiteSpace: 'nowrap' }}>{LOAD_CONT_MISSING_LABEL}</span></div>}
                  </td>
                  <td style={{ ...tdStyle, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--text2)' }}>
                    {pf.customerName ?? '—'}
                  </td>
                  <td style={tdStyle}><SkuStatusBadge pf={pf} /></td>
                  <td style={{ ...tdStyle, whiteSpace: 'nowrap', color: 'var(--text2)', fontSize: 12 }}>
                    {fmtDateTime(pf.createdAt)}
                  </td>
                </tr>
              ))}
              {displayed.length === 0 && (
                <tr>
                  {/* colSpan khớp đúng 5 cột (test tay 09/11 điểm 9) - trước là 6 nên bảng rỗng bị hụt 1 cột. */}
                  <td colSpan={5} style={{ padding: 32, textAlign: 'center', color: 'var(--text3)' }}>
                    {q ? 'Không tìm thấy kết quả' : 'Không có SKU nào đang chờ duyệt'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

const labelStyle: React.CSSProperties = { display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 5, marginTop: 12, color: 'var(--text2)' }
const inputStyle: React.CSSProperties = { width: '100%', padding: '8px 10px', borderRadius: 6, border: '1px solid var(--border)', fontSize: 13, boxSizing: 'border-box', background: 'var(--surface)', color: 'var(--text)' }
