/**
 * Adapter "thủ kho thành phẩm nhập thay công nhân chuyền kiểm / đóng gói" (09/12/2026): danh sách công nhân được chọn
 * + "Lần nhập gần đây". BE: module `production-invoices` (dto/fg-entry.dto.ts).
 */
import { http } from './core/http';

export type FgEntryKind = 'TRANSFER_CHECK' | 'PACKAGING';

export interface BeFgWorkerOption {
  id: string;
  name: string;
  username: string;
  pinPending: boolean;
}

export interface BeFgWorkers {
  /** Kho đã bật nhập thay công nhân: bắt buộc chọn công nhân khi lưu. */
  enabled: boolean;
  warehouseCode: string | null;
  warehouseName: string | null;
  workers: BeFgWorkerOption[];
}

export interface BeFgEntryRecent {
  id: string;
  kind: FgEntryKind;
  at: string;
  piId: string;
  piCode: string;
  itemId: string;
  sku: string;
  pieceName: string | null;
  qty: number;
  workerId: string | null;
  workerName: string | null;
  enteredById: string;
  enteredByName: string;
  warehouseCode: string | null;
}

export function getFgWorkers(piId: string, itemId: string, kind: FgEntryKind): Promise<BeFgWorkers> {
  return http.get<BeFgWorkers>(
    `/production-invoices/${piId}/items/${itemId}/fg-workers?kind=${encodeURIComponent(kind)}`,
  );
}

export function getFgEntryRecent(kind: FgEntryKind, limit = 20): Promise<BeFgEntryRecent[]> {
  return http.get<BeFgEntryRecent[]>(
    `/production-invoices/fg-entry/recent?kind=${encodeURIComponent(kind)}&limit=${limit}`,
  );
}
