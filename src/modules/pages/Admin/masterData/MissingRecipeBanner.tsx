'use client'
import { useState, type ReactNode } from 'react'
import { AlertTriangle, ChevronDown, ChevronUp } from 'lucide-react'
import { fmtNum } from '../../../../utils/numberFormat'
import { missingRecipeTitle, shortLenhList, type MissingYieldRecipe } from './materialYieldRecipesModel'

/**
 * Dải cảnh báo đầu màn Định mức vật tư thành phẩm (29/12/2026): pat / vật tư tự làm đang dùng mà phần mềm bỏ qua khi tính mua, trước
 * đây không báo gì. Hai nhóm: chưa có công thức cắt; có công thức nhưng chưa bật "Theo tồn chung". Nhóm nào trống thì không hiện.
 */
export default function MissingRecipeBanner({ rows, error }: { rows: MissingYieldRecipe[] | null; error: string | null }) {
  if (error && !rows) {
    return <div role="alert" style={{ fontSize: 13, color: 'var(--fg-c62828)', marginBottom: 14 }}>Không kiểm tra được vật tư thiếu công thức cắt: {error}</div>
  }
  if (!rows || rows.length === 0) return null
  const noRecipe = rows.filter(r => !r.needsSharedPool)
  const notShared = rows.filter(r => r.needsSharedPool)
  return (
    <>
      {noRecipe.length > 0 && (
        <BannerGroup
          label="Vật tư chưa có công thức cắt"
          title={missingRecipeTitle(noRecipe)}
          note={<>Phần mềm chưa tính mua nguyên liệu để cắt các vật tư này. Bấm &quot;Thêm định mức VTTP&quot; để khai. Khai xong, vật tư không đi kèm mảnh khi xuất đan (như pat) chỉ được tính mua khi Admin bật &quot;Theo tồn chung&quot;.</>}
          rows={noRecipe}
          defaultOpen
        />
      )}
      {notShared.length > 0 && (
        <BannerGroup
          label="Vật tư chưa bật Theo tồn chung"
          title={missingRecipeTitle(notShared, true)}
          note={<>Phần mềm cũng chưa tính mua nguyên liệu để cắt các vật tư này. Cần đếm và nhập tồn đầu kỳ của pat, sắt phi, la tấm trước, rồi Admin mới bật; bật khi chưa nhập tồn sẽ mua dư.</>}
          rows={notShared}
        />
      )}
    </>
  )
}

function BannerGroup({ label, title, note, rows, defaultOpen = false }: { label: string; title: string; note: ReactNode; rows: MissingYieldRecipe[]; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <section
      aria-label={label}
      style={{ background: 'rgba(245, 158, 11, 0.10)', border: '1px solid rgba(245, 158, 11, 0.45)', borderRadius: 8, padding: '10px 14px', marginBottom: 'var(--space-4)', color: 'var(--text)', fontSize: 13 }}
    >
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
        <AlertTriangle size={16} color="var(--fg-b45309)" style={{ flexShrink: 0, marginTop: 2 }} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontWeight: 700 }}>{title}</div>
          <div style={{ color: 'var(--text2)', marginTop: 2 }}>{note}</div>
        </div>
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(o => !o)}
          style={{ display: 'inline-flex', alignItems: 'center', gap: 4, minHeight: 32, padding: '4px 8px', fontSize: 13, fontWeight: 600, color: 'var(--text2)', background: 'transparent', border: 'none', cursor: 'pointer', flexShrink: 0 }}
        >
          {open ? 'Thu gọn' : 'Xem'} {open ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
        </button>
      </div>
      {open && (
        <ul style={{ listStyle: 'none', margin: '8px 0 0', padding: 0, maxHeight: 320, overflowY: 'auto' }}>
          {rows.map(r => (
            <li key={r.materialId} style={{ borderTop: '1px solid rgba(245, 158, 11, 0.30)', padding: '8px 0', overflowWrap: 'anywhere' }}>
              <div style={{ fontWeight: 600 }}>
                {r.materialCode} · {r.materialName}
                {r.hasInactiveRecipe && <span style={{ fontWeight: 500, color: 'var(--text2)' }}> (có công thức nhưng đang tắt, nhờ Admin bật lại)</span>}
              </div>
              <div style={{ color: 'var(--text2)', marginTop: 2 }}>Dùng ở: {r.products.join(', ')}</div>
              <div style={{ color: 'var(--text2)', marginTop: 2 }} title={r.lenhCodes.join(', ')}>
                Lệnh: {shortLenhList(r.lenhCodes)}{r.requiredQty > 0 ? `. Cần ${fmtNum(r.requiredQty)} ${r.unit.toLowerCase()}` : ''}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
