/**
 * Adapter PHỤ KIỆN THEO LỆNH: FE ⇄ BE (module `accessory-issues`, 12/12/2026). Thủ kho Phụ kiện lập phiếu XK theo lệnh cho ốc vít,
 * bulon... (phụ kiện khai theo bộ ở định mức) và gỗ / vải / mút của mảnh gỗ - cùng cách xuất vật tư đóng gói (packaging-issues-api.ts):
 * GET kế hoạch ở đây, lập phiếu qua issue-slips-api.ts (dòng kind 'ACCESSORY'), trừ tồn lúc xác nhận phiếu có ảnh ký.
 */
import { http } from './core/http';

export interface BeAccessoryIssuePlanItem {
  productionOrderId: string;
  poNumber: string;
  salesOrderCode: string | null;
  productName: string;
  materialId: string;
  materialCode: string;
  materialName: string;
  materialUnit: string;
  /** Mã kho thật sẽ xuất - màn "Xuất theo đơn hàng" chỉ hiện dòng có mã này đúng kho của thủ kho. */
  materialWarehouseCode: string | null;
  /** Có phần từ mảnh gỗ (gỗ / vải / mút). */
  fromWoodPiece: boolean;
  requiredQty: number;
  issuedQty: number;
  remainingToIssue: number;
  /** Rà soát 18/12/2026: số đang trên phiếu XK chờ ký - BE đã trừ khỏi remainingToIssue. BE cũ chưa trả -> undefined. */
  pendingSlipQty?: number;
  /** Vật tư tính theo đơn vị đếm (22/12/2026) - BE tính sẵn; remainingToIssue của hàng đếm đã làm tròn lên, ô xuất chỉ nhận số nguyên. */
  countable?: boolean;
  /** Tồn khả dụng ở kho xuất (đã trừ giữ chỗ của lệnh khác). null = vật tư chưa gán kho. */
  availableQty: number | null;
}

/** Gộp nhiều lệnh SX 1 lần - cùng mẫu getPackagingIssuePlan(). */
export async function getAccessoryIssuePlan(
  productionOrderIds: Array<string | number>,
): Promise<BeAccessoryIssuePlanItem[]> {
  if (productionOrderIds.length === 0) return [];
  const ids = productionOrderIds.map((id) => String(id)).join(',');
  return http.get<BeAccessoryIssuePlanItem[]>(
    `/accessory-issues/plan?productionOrderIds=${encodeURIComponent(ids)}`,
  );
}
