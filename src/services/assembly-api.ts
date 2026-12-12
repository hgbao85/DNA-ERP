/**
 * Hàng gỗ/sofa (11/12/2026): thủ kho báo số bộ lắp ráp xong (BE `production-invoices/.../assembly`). Chỉ SKU có mảnh gỗ
 * (định mức tick "Mảnh gỗ") mới có bước lắp ráp; lắp xong mới sang chuyền kiểm.
 */
import { http } from './core/http';

export interface AssemblyRecord {
  id: string;
  setsAssembled: number;
  /** Ngày lắp ráp 'YYYY-MM-DD' (giờ VN). */
  assembledOn: string;
  note: string | null;
  reportedByName: string;
  createdAt: string;
  cancelledAt: string | null;
  cancelReason: string | null;
}

export interface AssemblySummary {
  itemId: string;
  hasWood: boolean;
  orderQty: number;
  assembledSets: number;
}

export interface AssemblyDetail extends AssemblySummary {
  /** Số bộ ĐỦ MẢNH đã về kho thành phẩm (12/12/2026); null = không chặn (định mức không có mảnh). */
  setsReadyByPieces: number | null;
  /** Mảnh giới hạn số bộ đủ mảnh. */
  limitingPieceName: string | null;
  /** Còn báo lắp được tối đa = min(số bộ của lệnh, số bộ đủ mảnh) − đã lắp. */
  maxAssemblable: number;
  records: AssemblyRecord[];
}

export interface ItemRef {
  productionInvoiceId: string;
  itemId: string;
}

const base = (ref: ItemRef) => `/production-invoices/${ref.productionInvoiceId}/items/${ref.itemId}/assembly`;

export function getAssembly(ref: ItemRef): Promise<AssemblyDetail> {
  return http.get<AssemblyDetail>(base(ref));
}

export async function getAssemblyBatch(itemIds: string[]): Promise<Record<string, AssemblySummary>> {
  if (itemIds.length === 0) return {};
  return http.get<Record<string, AssemblySummary>>(
    `/production-invoices/assembly/batch?itemIds=${encodeURIComponent(itemIds.join(','))}`,
  );
}

export function recordAssembly(
  ref: ItemRef,
  data: { setsAssembled: number; assembledOn?: string; note?: string },
): Promise<AssemblyDetail> {
  return http.post<AssemblyDetail>(base(ref), data);
}

export function cancelAssembly(recordId: string, reason: string): Promise<AssemblyDetail> {
  return http.post<AssemblyDetail>(`/production-invoices/assembly-records/${recordId}/cancel`, { reason });
}
