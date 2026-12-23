/**
 * Adapter ĐÓNG GÓI: FE ⇄ BE thật (module `production-invoices`, model `PackagingRecord` mới,
 * chốt 2026-08-12). "Tổng thùng" = ProductionOrder.quantity. BE chặn vượt tổng và (từ 24/11/2026, khi bật công tắc)
 * chặn vượt số bộ đã qua KCS chuyền kiểm; FE chỉ dùng số BE tính sẵn (availableQty), không tự tính.
 */
import { http } from './core/http';
import { ApiError } from './core/apiError';
import type { Sku } from '../types/sku';
import { resolveProductionInvoiceRef } from './production-invoice-item';

export interface BePackagingProgress {
  totalQty: number;
  packedQty: number;
  remainingQty: number;
  /** Số đóng được ngay theo đúng trần lúc ghi. Không có ở API gộp và ở BE bản trước 23/12/2026. */
  availableQty?: number;
  /** Số bộ đã qua KCS chuyền kiểm; null = không chặn theo chuyền kiểm. */
  setsPassed?: number | null;
  /** Số bộ đã đóng gói đang chuyển từ kho khác tới. */
  inTransitQty?: number;
}

const EMPTY_PROGRESS: BePackagingProgress = { totalQty: 0, packedQty: 0, remainingQty: 0 };

/** totalQty=0 khi SKU chưa gắn PI/chưa có ProductionOrder (chưa được Sếp duyệt) - chưa có gì để
 *  đóng gói, không phải lỗi cần báo cho thủ kho (BE trả 404 / 409). Lỗi khác (mất mạng, 5xx...) thì ném ra: trước đây nuốt thành
 *  0/0/0 nên rớt mạng cũng hiện "SKU chưa được Sếp duyệt". */
export async function getPackaging(pf: Sku): Promise<BePackagingProgress> {
  const ref = await resolveProductionInvoiceRef(pf);
  if (!ref) return EMPTY_PROGRESS;
  try {
    return await http.get<BePackagingProgress>(
      `/production-invoices/${ref.productionInvoiceId}/items/${ref.itemId}/packaging`,
    );
  } catch (e) {
    if (e instanceof ApiError && (e.statusCode === 404 || e.statusCode === 409)) return EMPTY_PROGRESS;
    throw e;
  }
}

/** Gộp nhiều ProductionInvoiceItem 1 lần — "Bảng thống kê" (ThongKePagePlan.tsx) cần tiến độ
 *  Đóng gói cho nhiều SKU cùng lúc, thay vì N lệnh gọi getPackaging() riêng. Trả về map itemId ->
 *  tiến độ (item không có trong danh sách trả về key rỗng, chưa có ProductionOrder). */
export async function getPackagingBatch(
  itemIds: string[],
): Promise<Record<string, BePackagingProgress>> {
  if (itemIds.length === 0) return {};
  return http.get<Record<string, BePackagingProgress>>(
    `/production-invoices/packaging/batch?itemIds=${encodeURIComponent(itemIds.join(','))}`,
  );
}

export async function recordPackaging(
  pf: Sku,
  data: { boxesPacked: number; note?: string; workerId?: string },
): Promise<BePackagingProgress> {
  const ref = await resolveProductionInvoiceRef(pf);
  if (!ref) {
    throw new Error('SKU chưa gắn Lệnh sản xuất (PI) hoặc chưa được Sếp duyệt - chưa có gì để đóng gói');
  }
  return http.post<BePackagingProgress>(
    `/production-invoices/${ref.productionInvoiceId}/items/${ref.itemId}/packaging`,
    data,
  );
}
