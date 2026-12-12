/**
 * Tổ gỗ (12/12/2026): thủ kho Gỗ báo số mảnh gỗ tổ gỗ làm xong (BE `go-batches`). Mỗi lần báo là 1 lô GO gửi KCS ngay; KCS chấm ở
 * tab "Gỗ" (KcsGoPage, route chấm lô có sẵn). Đạt thì mảnh vào kho Gỗ, thủ kho Gỗ chuyển sang kho Thành phẩm ở "Xuất theo đơn hàng".
 */
import { http } from './core/http';

export interface GoPlanPiece {
  pieceId: string;
  pieceCode: string;
  pieceName: string;
  qtyPerUnit: number;
  /** Số cần = định mức × SL lệnh. */
  plannedQty: number;
  /** Đã báo còn tính (chờ KCS + đạt) - phần KCS chấm lỗi / thiếu được báo lại. */
  reportedQty: number;
  awaitingQcQty: number;
  passedQty: number;
  /** Σ lỗi KCS đã chấm (lịch sử). */
  failedQty: number;
  shortQty: number;
  /** Báo thêm được tối đa. */
  remainingQty: number;
}

export interface GoBatchHistory {
  id: string;
  pieceId: string;
  pieceName: string;
  status: 'OPEN' | 'AWAITING_QC' | 'QC_DONE';
  /** Chờ KCS: số báo; đã chấm: số đạt. */
  qty: number;
  failedQty: number;
  shortQty: number;
  reportedAt: string;
  reportedByName: string;
  reviewedAt: string | null;
  defectReason: string | null;
}

export interface GoPlanOrder {
  productionOrderId: string;
  productionInvoiceId: string | null;
  piCode: string | null;
  salesOrderCode: string | null;
  sku: string;
  productName: string;
  orderQty: number;
  floorStage: 'PENDING' | 'ACTIVE' | 'PAUSED' | 'FINISHED';
  /** QLSX đã "Bắt đầu" lệnh (PI có SKU đang chạy) - mới báo được. */
  canReport: boolean;
  pieces: GoPlanPiece[];
  history: GoBatchHistory[];
}

export function getGoBatchPlan(): Promise<GoPlanOrder[]> {
  return http.get<GoPlanOrder[]>('/go-batches/plan');
}

/** Báo `qty` mảnh gỗ làm xong - lô gửi KCS ngay. `idempotencyKey`: bấm lại sau mất mạng không ra lô thứ hai. */
export function reportGoBatch(
  productionOrderId: string,
  data: { pieceId: string; qty: number },
  idempotencyKey?: string,
): Promise<{ id: string }> {
  return http.post<{ id: string }>(
    `/production-orders/${encodeURIComponent(productionOrderId)}/go-batches`,
    data,
    idempotencyKey ? { headers: { 'Idempotency-Key': idempotencyKey } } : undefined,
  );
}
