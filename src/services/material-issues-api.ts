/**
 * Adapter XUẤT VẬT TƯ TIÊU HAO (Hàn/Sơn): FE ⇄ BE thật (module `material-issues`, chốt 2026-08-12).
 * Thay `vat-tu-noi-bo.service.ts` (mock, key theo poNumber/tenVatTu chuỗi tự do — không liên quan gì
 * tới BE thật). Khác weaving-issues-api.ts/steel-issues: BE CÓ ghi StockLedger (MATERIAL_ISSUE) ngay
 * khi tạo issue — vật tư tiêu hao chưa bị trừ tồn ở bước nào trước đó.
 *
 * 2 phía dùng 2 cách truy vấn KHÁC NHAU vì permission khác nhau (rà lại lúc nối FE, xem
 * role-permissions.constant.ts):
 *  - Kho (XuatVatTuTieuHaoPage, WAREHOUSE_STAFF): key theo productionOrderId (giống
 *    weaving-issues-api.ts) — resolve qua resolveProductionOrderId(), vì kho CÓ SKU:VIEW +
 *    PRODUCTION_ORDER:VIEW nên chọn SKU/PO trước rồi mới xem vật tư của PO đó (master-detail,
 *    cùng pattern KhoXuatDanPage/KhoNhapDanPage).
 *  - Tổ Hàn/Sơn (XacNhanVatTuPage, HAN_STAFF/SON_STAFF): CHỈ có MATERIAL_ISSUE:VIEW - KHÔNG có
 *    SKU:VIEW/PRODUCTION_ORDER:VIEW nên không tự resolve SKU→productionOrderId được (403 nếu gọi
 *    getSkus()/resolveProductionOrderId() - đã xác nhận thật khi test bằng tài khoản han@demo.com).
 *    Dùng getMaterialIssuesByStage() gọi thẳng GET /material-issues?stage=X (flat, không cần biết
 *    PO nào) - endpoint riêng cho đúng trường hợp này, xem ListMaterialIssuesQueryDto (BE).
 */
import { http } from './core/http';
import { getAllPages } from './core/getAllPages';
import type { Sku } from '../types/sku';
import { resolveProductionOrderId } from './production-invoice-item';

export type MaterialIssueStage = 'HAN' | 'SON';

export interface BeMaterialIssuePlanItem {
  stage: MaterialIssueStage;
  materialId: string;
  materialCode: string;
  materialName: string;
  /** ĐVT (13/11/2026); bản BE cũ chưa có thì undefined. */
  unit?: string;
  requiredQty: number;
  issuedQty: number;
  remainingToIssue: number;
  /** Rà soát 18/12/2026: số đang trên phiếu XK chờ ký - BE đã trừ khỏi remainingToIssue. BE cũ chưa trả -> undefined. */
  pendingSlipQty?: number;
  /** Vật tư tính theo đơn vị đếm (22/12/2026) - BE tính sẵn; remainingToIssue của hàng đếm đã làm tròn lên, ô xuất chỉ nhận số nguyên. */
  countable?: boolean;
}

export interface BeMaterialIssue {
  id: string;
  productionOrderId: string;
  /** Mã nội bộ (ProductionOrder.poNumber) - chỉ hệ thống dùng, KHÔNG hiển thị. Dùng `salesOrderCode`. */
  poNumber: string;
  /** Mã đơn hàng Sales gốc - đây mới là mã "PO" hiển thị cho người dùng. */
  salesOrderCode: string | null;
  stage: MaterialIssueStage;
  materialId: string;
  materialCode: string;
  materialName: string;
  issuedQty: number;
  status: 'ISSUED' | 'RECEIVED';
  issuedAt: string;
  issuedById: string;
  receivedQty: number | null;
  receivedAt: string | null;
  receivedById: string | null;
}

/** Trả mảng rỗng khi SKU chưa có ProductionOrder (chưa được Sếp duyệt) — chưa có gì để xuất, không
 *  phải lỗi cần báo cho thủ kho. Tải lỗi thì ném lỗi (26/12/2026), không trả rỗng: màn hình sẽ báo "không có vật tư". */
export async function getMaterialIssuePlan(pf: Sku, stage: MaterialIssueStage): Promise<BeMaterialIssuePlanItem[]> {
  const orderId = await resolveProductionOrderId(pf);
  if (!orderId) return [];
  const plan = await http.get<BeMaterialIssuePlanItem[]>(`/production-orders/${orderId}/material-issue-plan`);
  return plan.filter((p) => p.stage === stage);
}

/** Tổ Hàn/Sơn xem đợt chờ/đã nhận của công đoạn mình — flat qua mọi PO, không cần resolve
 *  productionOrderId (permission không đủ để tự resolve, xem comment đầu file). */
export async function getMaterialIssuesByStage(stage: MaterialIssueStage): Promise<BeMaterialIssue[]> {
  return getAllPages<BeMaterialIssue>(`/material-issues?stage=${stage}`);
}

// Xuất vật tư tiêu hao từng dòng (POST /production-orders/:id/material-issues) đã gỡ ở Đợt 6 - xuất qua phiếu XK, xem
// issue-slips-api.ts.

export async function receiveMaterialIssue(issueId: string, receivedQty?: number): Promise<void> {
  await http.post(`/material-issues/${issueId}/receive`, { receivedQty });
}
