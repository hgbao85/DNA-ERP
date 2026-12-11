import { useState, Fragment } from 'react'
import { focusAttr } from '../../../utils/notificationLink'
import { format } from 'date-fns'
import { useFetch } from '../../../hooks/useFetch'
import * as api from '../../../services/api'
import { Trash2 } from 'lucide-react'
import type { Sku } from '../../../types/sku'
import ContainerLoadHint from '../../../components/ContainerLoadHint'
import { showLoadContMissingTag, LOAD_CONT_MISSING_LABEL } from '../../../utils/containerLoad'
import { SKUDetail, SkuMobileCard, SkuStatusBadge, STATUS_MAP } from './SKUDetail'
import SearchInput from '../../../components/SearchInput'
import FilterPills from '../../../components/FilterPills'
import LoadingState from '../../../components/LoadingState'
import LoadErrorState from '../../../components/LoadErrorState'
import { pageTitle } from '../../../styles/typography'
import { listTh as thStyle, listTd as tdStyle } from '../../../styles/table'
import { useIsMobile } from '../../../hooks/useMediaQuery'
import { useRealtimeRefetch } from '../../../realtime/hooks'

type StatusFilter = 'all' | 'IN_PROGRESS' | 'WAITING_BOSS_APPROVAL' | 'APPROVED'

const FILTERS: { key: StatusFilter; label: string; color?: string; bg?: string }[] = [
  { key: 'all',                   label: 'Tất cả' },
  { key: 'IN_PROGRESS',           ...STATUS_MAP.IN_PROGRESS },
  { key: 'WAITING_BOSS_APPROVAL', ...STATUS_MAP.WAITING_BOSS_APPROVAL },
  { key: 'APPROVED',              ...STATUS_MAP.APPROVED },
]

export default function SKUListPage({ readOnly = false }: { readOnly?: boolean }) {
  const { data: skus = [], isLoading, error: skusError, refetch } = useFetch(() => api.getSkus(), [])
  // Realtime: SKU tạo/sửa/duyệt từ phòng khác -> làm mới danh sách.
  useRealtimeRefetch(['skus'], refetch)

  const [selectedPf, setSelectedPf] = useState<Sku | null>(null)
  const [deleteMode, setDeleteMode] = useState(false)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [showConfirm, setShowConfirm] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const isMobile = useIsMobile()

  // Show all non-DRAFT items, trừ Sku sinh tự động khi PM "xác nhận sản xuất" (LenhSXPage) —
  // đó không phải SKU do KHSX tạo/quản lý, chỉ phục vụ "Lệnh kiểm tra vật tư".
  const allItems = ((skus ?? []) as Sku[]).filter(pf => pf.status !== 'DRAFT' && pf.origin !== 'PRODUCTION_CONFIRM')
  const countByStatus = (s: StatusFilter) => s === 'all' ? allItems.length : allItems.filter(pf => pf.status === s).length

  const afterFilter = statusFilter === 'all' ? allItems : allItems.filter(pf => pf.status === statusFilter)
  const q = search.trim().toLowerCase()
  const displayed = q
    ? afterFilter.filter(pf =>
        [pf.mfgProduct?.factoryCode, pf.mfgProduct?.name, pf.customerName]
          .some(v => v?.toLowerCase().includes(q))
      )
    : afterFilter

  const toggleSelect = (id: string) =>
    setSelectedIds(prev => { const s = new Set(prev); s.has(id) ? s.delete(id) : s.add(id); return s })
  const toggleAll = () =>
    setSelectedIds(prev => prev.size === displayed.length ? new Set() : new Set(displayed.map(p => p.id)))
  const exitDeleteMode = () => { setDeleteMode(false); setSelectedIds(new Set()); setShowConfirm(false); setDeleteError(null) }

  const handleDelete = async () => {
    setDeleting(true)
    setDeleteError(null)
    try {
      await (api as any).deleteSkus([...selectedIds])
      refetch()
      exitDeleteMode()
    } catch (e: unknown) {
      // 20/11/2026: xoá nhiều SKU có thể xoá được một phần -> tải lại danh sách cả khi có lỗi để không còn hiện SKU đã xoá.
      refetch()
      setDeleteError(e instanceof Error ? e.message : 'Không thể xóa')
    } finally {
      setDeleting(false)
    }
  }

  if (selectedPf) {
    return (
      <SKUDetail
        key={selectedPf.id}
        pf={selectedPf}
        readOnly
        onBack={() => setSelectedPf(null)}
      />
    )
  }

  const allChecked = displayed.length > 0 && selectedIds.size === displayed.length
  const someChecked = selectedIds.size > 0 && !allChecked

  return (
    <div>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: isMobile ? 14 : 24 }}>
        <div>
          <h2 style={{ ...pageTitle, margin: 0 }}>Danh sách SKU</h2>
        </div>
        {!readOnly && (
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            {!deleteMode ? (
              <>
                <button
                  onClick={() => setDeleteMode(true)}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 14px', fontSize: 13, fontWeight: 600, borderRadius: 8, border: '1px solid var(--border)', background: 'var(--surface2)', color: 'var(--text)', cursor: 'pointer' }}
                >
                  <Trash2 size={14} color="var(--fg-dc2626)" /> Xóa SKU
                </button>
              </>
            ) : (
              <>
                {selectedIds.size > 0 && (
                  <button
                    onClick={() => { setShowConfirm(true); setDeleteError(null) }}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 16px', fontSize: 13, fontWeight: 600, borderRadius: 8, border: 'none', background: 'var(--bg-dc2626)', color: '#fff', cursor: 'pointer' }}
                  >
                    <Trash2 size={14} /> Xóa {selectedIds.size} mục
                  </button>
                )}
                <button
                  onClick={exitDeleteMode}
                  style={{ padding: '8px 14px', fontSize: 13, fontWeight: 600, borderRadius: 8, border: '1px solid var(--border)', background: 'var(--surface2)', color: 'var(--text)', cursor: 'pointer' }}
                >Hủy</button>
              </>
            )}
          </div>
        )}
      </div>

      {/* Status filter + search */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 14, flexWrap: 'wrap' }}>
        <FilterPills options={FILTERS} active={statusFilter} onChange={setStatusFilter} countFor={countByStatus} />
        <SearchInput value={search} onChange={setSearch} placeholder="Tìm SKU, tên sản phẩm, khách hàng..." />
      </div>

      {isLoading ? (
        <LoadingState />
      ) : skusError ? (
        <LoadErrorState error={skusError} onRetry={refetch} />
      ) : isMobile ? (
        // Điện thoại: thẻ thay bảng (cùng idiom Sales/Mua hàng) - chế độ xoá thì chạm thẻ để chọn.
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {deleteMode && displayed.length > 0 && (
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: 'var(--text2)' }}>
              <input type="checkbox" checked={allChecked} ref={el => { if (el) el.indeterminate = someChecked }} onChange={toggleAll} style={{ width: 16, height: 16 }} />
              Chọn tất cả ({displayed.length})
            </label>
          )}
          {displayed.map(pf => (
            <SkuMobileCard key={pf.id} pf={pf} selectable={deleteMode} checked={selectedIds.has(pf.id)}
              onClick={() => deleteMode ? toggleSelect(pf.id) : setSelectedPf(pf)}
              note={<div style={{ marginTop: 4 }}><ContainerLoadHint containerLoad={pf.containerLoad} />{showLoadContMissingTag(pf.status, pf.containerLoad) && <div style={{ marginTop: 4 }}><span style={{ display: 'inline-block', padding: '2px 8px', fontSize: 11, fontWeight: 700, borderRadius: 20, background: 'var(--bg-fef3c7)', color: 'var(--fg-b45309)', border: '1px solid var(--fg-d97706)', whiteSpace: 'nowrap' }}>{LOAD_CONT_MISSING_LABEL}</span></div>}</div>} />
          ))}

          {displayed.length === 0 && (
            <div className="card" style={{ padding: 30, textAlign: 'center', color: 'var(--text3)' }}>
              {q ? 'Không tìm thấy kết quả' : 'Chưa có SKU nào'}
            </div>
          )}
        </div>
      ) : (

        <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, overflow: 'hidden' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13, tableLayout: 'fixed' }}>
            <colgroup>
              {/* Cột "#" (id trong DB) bỏ 2026-10-20 (changelog BE 10-08 mục 53) - không có nghĩa với người dùng. */}
              <col />
              <col style={{ width: 130 }} />
              <col style={{ width: 130 }} />
              <col style={{ width: 160 }} /><col style={{ width: 150 }} />
              {deleteMode && <col style={{ width: 44 }} />}
            </colgroup>
            <thead>
              <tr style={{ background: 'var(--surface2)', textAlign: 'left' }}>
                <th style={thStyle}>SKU</th>
                <th style={thStyle}>Khách hàng</th>
                <th style={thStyle}>Load cont</th>
                <th style={thStyle}>Trạng thái</th>
                <th style={thStyle}>Thời gian tạo</th>
                {deleteMode && (
                  <th style={{ ...thStyle, textAlign: 'center' }}>
                    <input
                      type="checkbox" checked={allChecked}
                      ref={el => { if (el) el.indeterminate = someChecked }}
                      onChange={toggleAll}
                      style={{ cursor: 'pointer', width: 15, height: 15, display: 'block', margin: 'auto' }}
                    />
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {displayed.map(pf => {
                const isChecked = selectedIds.has(pf.id)
                return (
                  <Fragment key={pf.id}>
                    <tr
                      {...focusAttr('SKU', pf.id)}
                      onClick={() => deleteMode ? toggleSelect(pf.id) : setSelectedPf(pf)}
                      style={{ borderTop: '1px solid var(--border)', cursor: 'pointer', background: isChecked ? 'var(--bg-fef2f2)' : undefined }}
                      onMouseEnter={e => { if (!isChecked) e.currentTarget.style.background = deleteMode ? 'var(--bg-fff5f5)' : 'var(--bg-f0fdf4)' }}
                      onMouseLeave={e => { if (!isChecked) e.currentTarget.style.background = '' }}
                    >
                      <td style={{ ...tdStyle, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={`${pf.mfgProduct?.factoryCode ?? ''}${pf.mfgProduct?.name && pf.mfgProduct.name !== pf.mfgProduct.factoryCode ? ` — ${pf.mfgProduct.name}` : ''}`}>
                        <span style={{ fontWeight: 600 }}>{pf.mfgProduct?.factoryCode}</span>
                        {/* Form tạo SKU gán cùng 1 giá trị cho factoryCode lẫn name - trùng thì chỉ hiện 1 lần (như thẻ mobile ở SKUDetail.tsx). */}
                        {pf.mfgProduct?.name && pf.mfgProduct.name !== pf.mfgProduct.factoryCode && (
                          <>
                            <span style={{ color: 'var(--text3)', margin: '0 4px' }}>—</span>
                            {pf.mfgProduct.name}
                          </>
                        )}
                      </td>
                      <td style={{ ...tdStyle, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--text2)' }}>
                        {pf.customerName ?? '—'}
                      </td>
                      <td style={{ ...tdStyle, whiteSpace: 'nowrap', color: pf.containerLoad?.loadCont != null ? 'var(--text2)' : 'var(--text3)' }}>
                        {pf.containerLoad?.loadCont != null ? <>{pf.containerLoad.loadCont} <span style={{ fontSize: 11, color: 'var(--text3)' }}>bộ/cont</span></> : '—'}
                        {showLoadContMissingTag(pf.status, pf.containerLoad) && <div style={{ marginTop: 2, whiteSpace: 'normal' }}><span style={{ display: 'inline-block', padding: '2px 8px', fontSize: 11, fontWeight: 700, borderRadius: 20, background: 'var(--bg-fef3c7)', color: 'var(--fg-b45309)', border: '1px solid var(--fg-d97706)', whiteSpace: 'nowrap' }}>{LOAD_CONT_MISSING_LABEL}</span></div>}
                      </td>
                      <td style={tdStyle}><SkuStatusBadge pf={pf} /></td>
                      <td style={{ ...tdStyle, whiteSpace: 'nowrap', color: 'var(--text3)', fontSize: 12 }}>
                        {format(new Date(pf.createdAt), 'HH:mm · dd/MM/yyyy')}
                      </td>
                      {deleteMode && (
                        <td style={{ ...tdStyle, textAlign: 'center' }} onClick={e => e.stopPropagation()}>
                          <input
                            type="checkbox" checked={isChecked} onChange={() => toggleSelect(pf.id)}
                            style={{ cursor: 'pointer', width: 15, height: 15, display: 'block', margin: 'auto' }}
                          />
                        </td>
                      )}
                    </tr>
                  </Fragment>
                )
              })}
              {displayed.length === 0 && (
                <tr>
                  <td colSpan={deleteMode ? 6 : 5} style={{ padding: 32, textAlign: 'center', color: 'var(--text3)' }}>
                    {q ? 'Không tìm thấy kết quả' : 'Chưa có SKU nào'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Confirm delete */}
      {showConfirm && (
        <div
          style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.4)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }}
          onClick={e => { if (e.target === e.currentTarget) setShowConfirm(false) }}
        >
          <div style={{ background: 'var(--surface)', borderRadius: 12, width: '100%', maxWidth: 440, padding: 24, boxShadow: '0 8px 32px rgba(0,0,0,.18)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
              <div style={{ width: 36, height: 36, borderRadius: '50%', background: 'var(--bg-fee2e2)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <Trash2 size={18} color="var(--fg-dc2626)" />
              </div>
              <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>Xác nhận xóa {selectedIds.size} SKU</h3>
            </div>
            <p style={{ margin: '0 0 16px', fontSize: 13, color: 'var(--text2)' }}>
              Hành động này không thể hoàn tác. Các SKU sau sẽ bị xóa vĩnh viễn:
            </p>
            <div style={{ border: '1px solid var(--fg-fca5a5)', borderRadius: 8, overflow: 'hidden', marginBottom: 20, maxHeight: 200, overflowY: 'auto' }}>
              {allItems.filter(pf => selectedIds.has(pf.id)).map((pf, i) => (
                <div key={pf.id} style={{ padding: '9px 14px', fontSize: 13, borderTop: i > 0 ? '1px solid var(--fg-fca5a5)' : undefined, background: i % 2 === 0 ? 'var(--bg-fff5f5)' : 'var(--surface)' }}>
                  <span style={{ fontWeight: 700, color: 'var(--fg-dc2626)', fontFamily: 'monospace' }}>{pf.mfgProduct?.factoryCode}</span>
                  {pf.mfgProduct?.name && pf.mfgProduct.name !== pf.mfgProduct.factoryCode && (
                    <>
                      <span style={{ color: 'var(--text3)', margin: '0 6px' }}>—</span>
                      {pf.mfgProduct.name}
                    </>
                  )}
                  {pf.customerName && <span style={{ color: 'var(--text3)', marginLeft: 8, fontSize: 12 }}>· {pf.customerName}</span>}
                </div>
              ))}
            </div>
            {deleteError && (
              <div style={{ marginBottom: 16, padding: '8px 12px', fontSize: 12.5, color: 'var(--fg-c62828)', background: 'rgba(198,40,40,.08)', border: '1px solid rgba(198,40,40,.3)', borderRadius: 8 }}>{deleteError}</div>
            )}
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
              <button onClick={() => setShowConfirm(false)} disabled={deleting} style={{ padding: '9px 20px', fontSize: 13, fontWeight: 600, borderRadius: 8, border: '1px solid var(--border)', background: 'var(--surface2)', cursor: 'pointer' }}>
                Hủy
              </button>
              <button
                onClick={handleDelete} disabled={deleting}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '9px 20px', fontSize: 13, fontWeight: 600, borderRadius: 8, border: 'none', background: 'var(--bg-dc2626)', color: '#fff', cursor: deleting ? 'not-allowed' : 'pointer', opacity: deleting ? 0.7 : 1 }}
              >
                <Trash2 size={14} /> {deleting ? 'Đang xóa...' : 'Xóa'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
