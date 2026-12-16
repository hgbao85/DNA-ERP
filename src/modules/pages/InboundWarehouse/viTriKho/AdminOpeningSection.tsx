'use client'

/**
 * Admin -> Quản lý kho: khối "Đếm đầu kỳ kho thành phẩm" (03/12/2026). Admin chỉ có phân hệ Quản trị, không vào được
 * Kho -> Vị trí kho, nên trước đây không có chỗ bấm "Mở lại" sau khi thủ kho chốt (Quản lý 02/12: mở lại chỉ Admin).
 * Dùng lại OpeningTab: tài khoản không gắn kho thì có ô chọn kho TP, chỉ xem + Admin "Mở lại". Vị trí kho tắt thì ẩn.
 */
import { useFetch } from '../../../../hooks/useFetch'
import { getViTriKhoConfig } from '../../../../services/vi-tri-kho-api'
import OpeningTab from './OpeningTab'

export default function AdminOpeningSection() {
  const { data } = useFetch(() => getViTriKhoConfig(), [])
  if (!data?.enabled) return null
  return (
    <section style={{ marginTop: 24, display: 'flex', flexDirection: 'column', gap: 10 }}>
      <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>Đếm đầu kỳ kho thành phẩm</h3>
      <OpeningTab />
    </section>
  )
}
