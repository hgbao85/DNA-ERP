/**
 * Adapter ĐƠN ĐẶT HÀNG NCC (2026-11-04, bản v8 mục 4.10, 4.13) - module BE `supplier-orders`.
 * Người mua gom các dòng chờ duyệt vào 1 đơn (bắt buộc chọn NCC), hệ thống cấp "Số đơn đặt hàng"
 * theo NCC + năm (vd 52/2026); "Sếp đã duyệt" làm theo từng đơn, 1 phiếu ký cho 1 đơn.
 */
import { http, PURCHASE_WRITE_TIMEOUT_MS } from './core/http';

export type SupplierOrderStatus = 'DRAFT' | 'APPROVED' | 'CANCELLED';

export interface SupplierOrderItem {
  id: string;
  proposalId: string;
  materialCode: string;
  materialName: string;
  unit: string;
  buyQty: number;
  purchaseQty: number;
  status: string;
  receivedQty: number;
  /** Mã lệnh sản xuất của dòng. */
  orderCode: string | null;
  /** Quy cách của dòng (không có thì quy cách vật tư); chiều dài cây (sắt). BE cũ thiếu field. */
  spec?: string | null;
  stockLengthMm?: number | null;
  /** Đơn nháp: phần làm tròn lên ĐÃ cộng vào `purchaseQty` của dòng mang chênh (số hiện, chưa lưu); 0 = không có. */
  roundUpQty?: number;
  /** Khoá nhóm vật tư trong đơn (mã vật tư|quy cách|chiều dài cây) và tổng số mua của cả nhóm (đã làm tròn lên với vật tư đếm). */
  groupKey?: string;
  groupPurchaseQty?: number;
  /** Kho nhận thật của dòng (23/12): nhóm làm tròn tách theo kho. BE cũ không có. */
  warehouseCode?: string | null;
  /** "Đóng phần thiếu" (Đợt 5e, 7.13): số đặt − đã nhận lúc đóng, lý do, lúc đóng. null = chưa đóng. */
  shortClosedQty?: number | null;
  shortCloseReason?: string | null;
  shortClosedAt?: string | null;
}

export interface SupplierOrder {
  id: string;
  /** "52/2026" */
  code: string;
  year: number;
  seq: number;
  status: SupplierOrderStatus;
  supplierId: string;
  supplierName: string;
  createdById: string;
  createdByName: string | null;
  createdAt: string;
  approvalFileUrl: string | null;
  approvedAt: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  /** Số lần THAY PHIẾU (0 = phiếu gốc). */
  revision: number;
  revisedAt: string | null;
  reviseReason: string | null;
  items: SupplierOrderItem[];
}

export interface SupplierOrderCounter {
  supplierId: string;
  supplierName: string;
  year: number;
  /** Số đơn cuối cùng (đã nạp hoặc đã cấp) - đơn tiếp theo = lastSeq + 1. */
  lastSeq: number;
  /** Số lớn nhất hệ thống đã thực sự cấp - không nạp được số nhỏ hơn. */
  maxIssuedSeq: number;
  /** Số đơn tạo tiếp theo sẽ nhận: số của đơn huỷ chưa từng ký được cấp lại trước (12/11/2026), không có thì lastSeq + 1. */
  nextSeq: number;
}

export function getSupplierOrders(status?: SupplierOrderStatus): Promise<SupplierOrder[]> {
  return http.get<SupplierOrder[]>(`/supplier-orders${status ? `?status=${status}` : ''}`);
}

export function printSupplierOrder(id: string): Promise<{ fileName: string; base64: string }> {
  return http.get<{ fileName: string; base64: string }>(`/supplier-orders/${id}/print`);
}

export function reviseSupplierOrder(id: string, reason: string): Promise<SupplierOrder> {
  return http.post<SupplierOrder>(`/supplier-orders/${id}/revise`, { reason }, { timeout: PURCHASE_WRITE_TIMEOUT_MS });
}

export function createSupplierOrder(supplierId: string, itemIds: string[]): Promise<SupplierOrder> {
  return http.post<SupplierOrder>('/supplier-orders', { supplierId, itemIds }, { timeout: PURCHASE_WRITE_TIMEOUT_MS });
}

export function approveSupplierOrder(id: string, approvalFileUrl: string): Promise<SupplierOrder> {
  return http.post<SupplierOrder>(`/supplier-orders/${id}/boss-approve`, { approvalFileUrl }, { timeout: PURCHASE_WRITE_TIMEOUT_MS });
}

/** BE đóng xong tính lại từng lệnh rồi mới trả lời: đơn gộp 50 dòng có thể quá trần 20 s chung khi mạng tới máy chủ dữ liệu chậm. */
const CLOSE_SHORTAGE_TIMEOUT_MS = 180_000;

/** "Đóng phần thiếu" (7.13): NCC không giao nốt - đóng các dòng, phần CẦN mua còn thiếu quay lại "Lệnh mua vật tư" để đặt NCC khác. */
export function closeSupplierOrderShortage(id: string, itemIds: string[], reason: string): Promise<SupplierOrder> {
  return http.post<SupplierOrder>(`/supplier-orders/${id}/close-shortage`, { itemIds, reason }, { timeout: CLOSE_SHORTAGE_TIMEOUT_MS });
}

export function cancelSupplierOrder(id: string, reason: string): Promise<SupplierOrder> {
  return http.post<SupplierOrder>(`/supplier-orders/${id}/cancel`, { reason }, { timeout: PURCHASE_WRITE_TIMEOUT_MS });
}

export function removeSupplierOrderItem(id: string, itemId: string): Promise<SupplierOrder> {
  return http.del<SupplierOrder>(`/supplier-orders/${id}/items/${itemId}`, { timeout: PURCHASE_WRITE_TIMEOUT_MS });
}

export function getSupplierOrderCounters(year?: number): Promise<SupplierOrderCounter[]> {
  return http.get<SupplierOrderCounter[]>(`/supplier-orders/counters${year ? `?year=${year}` : ''}`);
}

export function setSupplierOrderCounter(
  supplierId: string,
  year: number,
  lastSeq: number,
): Promise<SupplierOrderCounter> {
  return http.put<SupplierOrderCounter>(`/supplier-orders/counters/${supplierId}`, { year, lastSeq });
}
