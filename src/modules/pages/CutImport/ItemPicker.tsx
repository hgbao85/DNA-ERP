'use client'

/** Chọn xưởng và mã hàng chờ lên lệnh (khi ERP không tự tìm ra, hoặc người nhập muốn đổi). */
import { useState } from 'react'
import SearchInput from '../../../components/SearchInput'
import FilterPills from '../../../components/FilterPills'
import { useIsMobile } from '../../../hooks/useMediaQuery'
import type { CutImportOptions } from '../../../services/cut-import-api'
import { clampQty, dayText, lockReason, matchesItem } from './cutImportModel'
import { FOOTER_ROOM, NumberInput, num } from './ui'

export default function ItemPicker({ options, selected, onChange, workshopId, onWorkshop }: {
  options: CutImportOptions
  selected: Record<string, number>
  onChange: (next: Record<string, number>) => void
  workshopId: string | null
  onWorkshop: (id: string) => void
}) {
  const isMobile = useIsMobile()
  const [query, setQuery] = useState('')
  const shown = options.items.filter((i) => matchesItem(i, query))
  const toggle = (id: string, max: number) => {
    const next = { ...selected }
    if (next[id] === undefined) next[id] = max
    else delete next[id]
    onChange(next)
  }
  return (
    <div>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
        {options.workshops.length === 1
          ? <div style={{ fontSize: 13, color: 'var(--text2)' }}>Xưởng: <b style={{ color: 'var(--text)' }}>{options.workshops[0].name}</b></div>
          : (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', maxWidth: '100%', fontSize: 13, color: 'var(--text2)' }}>
              Xưởng
              <FilterPills options={options.workshops.map((w) => ({ key: w.id, label: w.name }))} active={workshopId ?? ''} onChange={onWorkshop} />
            </div>
          )}
        <SearchInput value={query} onChange={setQuery} placeholder="Tìm mã hàng, đơn hàng" width={isMobile ? 9999 : 300} />
      </div>

      <div style={{ border: '1px solid var(--border)', borderRadius: 10, overflow: 'hidden' }}>
        {shown.length === 0 && (
          <div style={{ padding: '26px 16px', textAlign: 'center', color: 'var(--text2)', fontSize: 13 }}>
            {options.items.length === 0 ? 'Không có mã hàng nào đang chờ lên lệnh.' : 'Không có mã hàng nào khớp.'}
          </div>
        )}
        {shown.map((item, idx) => {
          const id = item.productionInvoiceItemId
          const on = selected[id] !== undefined
          const lock = lockReason(item, selected, options.items, options.maxSkus)
          const name = item.skuName ?? item.skuCode
          return (
            <div key={id} style={{
              display: 'flex', alignItems: 'center', gap: 12, padding: '4px 12px', minHeight: 52,
              borderTop: idx ? '1px solid var(--border)' : 'none',
              background: on ? 'var(--module-accent-bg, var(--surface2))' : 'transparent',
              color: lock && !on ? 'var(--text3)' : 'var(--text)',
            }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 12, flex: 1, minWidth: 0, minHeight: 44, cursor: lock && !on ? 'not-allowed' : 'pointer' }}>
                <input type="checkbox" checked={on} disabled={!!lock && !on} onChange={() => toggle(id, item.quantity)} style={{ width: 18, height: 18, flexShrink: 0, scrollMarginBottom: FOOTER_ROOM }} />
                <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
                  <span style={{ display: 'block', fontWeight: 600, fontSize: 14 }}>{name}</span>
                  <span style={{ display: 'block', fontSize: 12, color: 'var(--text2)' }}>
                    {[name !== item.skuCode ? item.skuCode : '', item.orderCode ?? '', item.steelNeedDate ? `Cần sắt ${dayText(item.steelNeedDate)}` : ''].filter(Boolean).join(' · ')}
                  </span>
                  {item.hasDraft && <span style={{ display: 'block', fontSize: 12, color: 'var(--amber)' }}>Đang có bảng cắt khác chờ tạo lệnh</span>}
                </span>
              </label>
              <div style={{ ...num, fontSize: 13, textAlign: 'right', maxWidth: isMobile ? 130 : 260 }}>
                {on ? (
                  <span style={{ whiteSpace: 'nowrap' }}>
                    <NumberInput value={selected[id]} label={`Số bộ ${name}`} width={66} height={isMobile ? 44 : 36}
                      onCommit={(n) => onChange({ ...selected, [id]: clampQty(n, item.quantity) })} />
                    <span style={{ color: 'var(--text2)' }}> / {item.quantity}</span>
                  </span>
                ) : lock ? <span style={{ fontSize: 12 }}>{lock}</span> : <span style={{ color: 'var(--text2)' }}>{item.quantity} bộ</span>}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
