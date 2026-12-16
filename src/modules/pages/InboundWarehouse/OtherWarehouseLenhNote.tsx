'use client'
import { useAuth } from '../../../context/AuthContext'
import { useFetch } from '../../../hooks/useFetch'
import { getWarehouses } from '../../../services/api'
import { fixedWarehouseName } from '../../../utils/warehouseKinds'
import { countOtherWarehouseLenh, type OtherWarehouseRow } from './otherWarehouseLenh'

/**
 * Dòng nhắc "Có X lệnh thuộc Kho … - đổi ở ô Kho đang làm" khi danh sách đã lọc theo kho đang làm
 * (Quản lý báo 05/12/2026). `rows` = mọi dòng qua đủ các điều kiện khác TRỪ điều kiện kho.
 */
export default function OtherWarehouseLenhNote({ rows, scope }: { rows: OtherWarehouseRow[]; scope: string | null | undefined }) {
  const { user } = useAuth()
  const counts = countOtherWarehouseLenh(rows, scope)
  const { data: warehouses } = useFetch(() => (counts.length > 0 ? getWarehouses() : Promise.resolve([])), [counts.length > 0])
  if (counts.length === 0) return null
  const nameOf = (code: string) =>
    (Array.isArray(warehouses) ? warehouses : []).find(w => w.code === code)?.name ?? fixedWarehouseName(code) ?? code
  const mine = new Set(user?.warehouseScopes ?? [])
  const canSwitch = counts.some(c => mine.has(c.warehouseCode))
  return (
    <div style={{ marginBottom: 'var(--space-4)', padding: '8px 12px', borderRadius: 8, fontSize: 13, background: 'var(--bg-fef3c7)', color: 'var(--fg-92400e)', border: '1px solid var(--border)' }}>
      Có {counts.map((c, i) => (
        <span key={c.warehouseCode}>{i > 0 ? ', ' : ''}<b>{c.lenhCount} lệnh</b> thuộc <b>{nameOf(c.warehouseCode)}</b></span>
      ))}
      {canSwitch
        ? ' - đổi ở ô "Kho đang làm" (góc dưới bên trái) để xem.'
        : ' - do thủ kho kho đó xử lý.'}
    </div>
  )
}
