/** Phần A – Đợt 2 (YC12): danh mục xưởng cơ khí (BE module `workshops`, mọi tài khoản đăng nhập đọc được). */
import { http } from './core/http'
import { getProductionInvoice } from './production-invoices-api'
import { listProductionOrdersLite } from './production-invoice-item'
import type { Workshop } from '../types/workshop'

/** Gói 2 (08/12/2026): xưởng kèm công tắc "thống kê nhập thay" (từ 09/12 mọi xưởng đã bật, không còn nút bật / tắt). */
export interface WorkshopWithStats extends Workshop {
  statsEntryEnabled?: boolean
  statsEntryChangedAt?: string | null
  statsEntryChangedById?: string | null
}

/** Xưởng đang dùng, đã xếp theo thứ tự hiển thị (Phú An, Phước An). */
export async function getWorkshops(): Promise<WorkshopWithStats[]> {
  const res = await http.get<WorkshopWithStats[] | { data: WorkshopWithStats[] }>('/workshops')
  return Array.isArray(res) ? res : res.data
}

/** Xưởng của lệnh sản xuất (mọi SKU 1 PI cùng xưởng); null = PI chưa chọn xưởng hoặc không đọc được. */
export async function getWorkshopIdOfPi(productionInvoiceId: string): Promise<string | null> {
  try {
    const pi = await getProductionInvoice(productionInvoiceId)
    return pi.items.find((it) => it.workshop?.id)?.workshop?.id ?? null
  } catch {
    return null
  }
}

/** Xưởng của 1 lệnh SKU: tìm PI của lệnh rồi lấy xưởng của PI. null = chưa biết. */
export async function getWorkshopIdOfOrder(productionOrderId: string): Promise<string | null> {
  try {
    const orders = await listProductionOrdersLite()
    const o = orders.find((x) => x.id === productionOrderId)
    return o ? await getWorkshopIdOfPi(o.productionInvoiceId) : null
  } catch {
    return null
  }
}
