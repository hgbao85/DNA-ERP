import type { SalesOrder } from '../../../types/sales'

/**
 * Số PO đã hoàn thành trọn vẹn của khách: MỌI dòng SKU còn hiệu lực (không bị huỷ) đều HOAN_THANH mới tính 1 (quyết định 24/09).
 * Dòng SKU đã huỷ (`cancelledAt`) bị bỏ qua; PO mà mọi dòng đều huỷ thì không tính.
 */
export function completedPoCount(pos: SalesOrder[]): number {
  return pos.filter((po) => {
    const live = po.items.filter((it) => !it.cancelledAt)
    return live.length > 0 && live.every((it) => it.status === 'HOAN_THANH')
  }).length
}
