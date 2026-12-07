'use client'

/** Ô chọn kho để xem cho tài khoản không gắn kho (Giám đốc, Admin) ở Kho đầu vào - V21. */
import SearchableSelect from '../../../components/SearchableSelect'
import type { KhoLuaChon } from './chonKhoModel'

export default function ChonKhoXem({ warehouses, selected, onSelect }: {
  warehouses: KhoLuaChon[]
  selected: KhoLuaChon | null
  onSelect: (w: KhoLuaChon) => void
}) {
  return (
    <div style={{ maxWidth: 320, width: '100%', marginBottom: 16 }}>
      <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text2)', marginBottom: 6 }}>Kho cần xem</label>
      <SearchableSelect
        displayValue={selected ? selected.name : ''}
        options={warehouses}
        getKey={w => w.id}
        getSearchText={w => `${w.code} ${w.name}`}
        renderOption={w => <span>{w.name}</span>}
        onSelect={onSelect}
        placeholder="Chọn kho…"
      />
    </div>
  )
}

export const chonKhoHint: React.CSSProperties = {
  padding: 48, textAlign: 'center', color: 'var(--text3)', background: 'var(--surface)',
  border: '1px solid var(--border)', borderRadius: 12, fontSize: 14,
}
