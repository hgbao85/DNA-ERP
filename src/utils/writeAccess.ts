/**
 * 01/12/2026 (QA 30/11, việc 5): Sếp (BOSS) thuần chỉ xem và duyệt - ẩn mọi nút / form GHI của phân hệ khác.
 * Bám quyền BE: BOSS chỉ có VIEW + APPROVE (seed.ts), mọi thao tác ghi khác đều 403. Ẩn nút chỉ để dễ dùng -
 * BE vẫn là nơi quyết định. Theo VAI + cờ tài khoản có sẵn trong /auth/me (không dùng mảng permissions).
 * Sếp kiêm KHSX / Sales / Mua hàng / thủ kho thì giữ quyền của vai kiêm.
 */
import { canWriteSalesOrders } from './salesAccess'

export interface WriteAccessUser {
  role?: string | null
  mfgRole?: string | null
  isSale?: boolean | null
  isPurchaser?: boolean | null
  isProductPlanner?: boolean | null
  isMaterialsManager?: boolean | null
  isWeavingCoordinator?: boolean | null
  warehouseScope?: unknown
}

type U = WriteAccessUser | null | undefined

/** Sếp thuần: BOSS không kiêm vai nghiệp vụ nào -> chỉ xem và duyệt. */
export function isViewOnlyDirector(u: U): boolean {
  return (
    !!u && u.role === 'BOSS' && !u.mfgRole && !u.isSale && !u.isPurchaser && !u.isProductPlanner &&
    !u.isMaterialsManager && !u.isWeavingCoordinator && !u.warehouseScope
  )
}

export function canWriteSales(u: U): boolean {
  return canWriteSalesOrders(u)
}

export function canWritePurchasing(u: U): boolean {
  return !!u && (u.role === 'ADMIN' || !!u.isPurchaser)
}

export function canWritePlanning(u: U): boolean {
  return !!u && (u.role === 'ADMIN' || !!u.isProductPlanner)
}

export function canWriteWarehouse(u: U): boolean {
  return !!u && (u.role === 'WAREHOUSE_STAFF' || u.role === 'ADMIN' || (u.role === 'BOSS' && !!u.warehouseScope))
}
