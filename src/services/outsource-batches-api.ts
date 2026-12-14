/**
 * Phú Tài (14/12/2026, anh Nhân trả lời 10 câu): xưởng gia công ngoài nhập số khung hàn xong theo từng lệnh (BE `outsource-batches`).
 * Mỗi lần nhập là 1 lô gửi KCS ngay - KCS của mình chấm 1 lần khi khung về (không qua KCS Phôi). Đạt thì khung vào Kho Hàn Phú Tài,
 * chuyển sang Kho Sơn Phú An ở "Xuất theo đơn hàng". KHSX bấm "Kết thúc lệnh Phú Tài" để xoá sắt dư (Phú Tài không trả sắt).
 */
import { http } from './core/http';
import type { GoBatchHistory, GoPlanPiece } from './go-batches-api';

export interface OutsourcePlanPiece extends GoPlanPiece {
  /** HAN = khung qua hàn; PHOI = mảnh không hàn. */
  stage: 'HAN' | 'PHOI';
}

export interface OutsourcePlanOrder {
  productionOrderId: string;
  productionInvoiceId: string | null;
  piCode: string | null;
  lsxCode: string | null;
  salesOrderCode: string | null;
  workshopName: string | null;
  sku: string;
  productName: string;
  orderQty: number;
  floorStage: 'PENDING' | 'ACTIVE' | 'PAUSED' | 'FINISHED';
  canReport: boolean;
  /** Mốc "Phú Tài giao khung" (YYYY-MM-DD) - null = KHSX chưa đặt. */
  dueDate: string | null;
  pieces: OutsourcePlanPiece[];
  history: (GoBatchHistory & { stage: 'HAN' | 'PHOI' })[];
}

export interface OutsourceCloseResult {
  productionInvoiceId: string;
  lines: {
    warehouseCode: string;
    materialCode: string;
    materialName: string;
    stockLengthMm: number;
    heldQty: number;
    writtenOffQty: number;
  }[];
}

export function getOutsourcePlan(): Promise<OutsourcePlanOrder[]> {
  return http.get<OutsourcePlanOrder[]>('/outsource-batches/plan');
}

/** Nhập `qty` khung làm xong - lô gửi KCS ngay. `idempotencyKey`: bấm lại sau mất mạng không ra lô thứ hai. */
export function reportOutsourceBatch(
  productionOrderId: string,
  data: { pieceId: string; qty: number },
  idempotencyKey?: string,
): Promise<{ id: string }> {
  return http.post<{ id: string }>(
    `/production-orders/${encodeURIComponent(productionOrderId)}/outsource-batches`,
    data,
    idempotencyKey ? { headers: { 'Idempotency-Key': idempotencyKey } } : undefined,
  );
}

/** KHSX / Admin: kết thúc lệnh xưởng gia công ngoài - sắt lệnh còn giữ ở kho Phôi Phú Tài ghi là đã dùng + hao hụt (câu 7b). */
export function closeOutsourceOrder(productionInvoiceId: string): Promise<OutsourceCloseResult> {
  return http.post<OutsourceCloseResult>(
    `/production-invoices/${encodeURIComponent(productionInvoiceId)}/outsource-close`,
    {},
  );
}
