import type { MaterialChoice } from './sku';
import type { ContainerLoad } from './containerLoad';

export interface SalesCustomer {
  id: number;
  name: string;
  phone: string | null;
  email?: string | null;
  address?: string | null;
  note?: string | null;
  /** Lượt 6c: Sales phụ trách khách (null = chưa khai, mọi Sales gán hàng "chưa rõ PO" được). */
  salesOwnerId?: string | null;
  salesOwnerName?: string | null;
  createdAt: string;
}

export type SalesOrderStatus = 'LEN_KE_HOACH' | 'MUA_HANG' | 'KHUNG_CO_KHI' | 'DAN' | 'CHUYEN_KIEM' | 'DONG_GOI' | 'HOAN_THANH';

export interface SalesOrderItem {
  /** bigint-as-string thật từ BE (SalesOrderItem.id) — KHÔNG ép Number(), có thể vượt Number.MAX_SAFE_INTEGER. */
  id: string;
  /** Sản phẩm của dòng (khoá thật, skuCode có thể trùng giữa 2 khách) - dùng nạp lựa chọn dây/nệm. */
  mfgProductId?: string;
  skuCode: string;
  skuName?: string;
  totalQty: number;
  shippedQty: number;
  status: SalesOrderStatus;
  deliveryDate: string;
  /** Loại dây (mã SHT) / loại nệm Sales đã chọn cho dòng này - null khi SKU không có lựa chọn. */
  wireMaterial?: MaterialChoice | null;
  cushionMaterial?: MaterialChoice | null;
  /** Load cont của SKU (Phần A YC9) - null/thiếu = SKU chưa có. */
  containerLoad?: ContainerLoad | null;
  /** Huỷ lệnh câu 2 (nghiệp vụ 24/11/2026): Sales đã huỷ dòng này (khách huỷ hẳn) - null/thiếu = còn hiệu lực. */
  cancelledAt?: string | null;
  cancelReason?: string | null;
  /** 01/12/2026: các lần Sếp đã duyệt huỷ lệnh của dòng này (mới nhất đứng đầu). BE cũ không có = []. */
  cancelHistory?: SalesItemCancelRecord[];
}

/** Một lần Sếp duyệt huỷ lệnh của dòng đơn (BE: SalesOrderItemCancelHistoryDto). */
export interface SalesItemCancelRecord {
  requestId: string;
  lenhCode: string;
  cancelledAt: string;
  reason: string;
  decisionNote?: string | null;
  quantity: number;
}

export interface SalesOrder {
  /** bigint-as-string thật từ BE (SalesOrder.id) — KHÔNG ép Number(). */
  id: string;
  /** Mã nội bộ tự sinh (PO-{id}) — chỉ để tra cứu/debug, KHÔNG hiển thị chính cho người dùng nữa.
   *  Dùng `orderCode` bên dưới để hiển thị. */
  code: string;
  /** Mã đơn hàng Sales tự nhập tay — mã hiển thị CHÍNH cho người dùng khắp hệ thống, thay cho `code`. */
  orderCode: string;
  /** bigint-as-string thật từ BE (SalesOrder.customerId) — so sánh với SalesCustomer.id (vẫn number,
   *  ngoài phạm vi domain Sales) phải bọc String(), xem CustomerManagementPage/PurchaseHistoryPage. */
  customerId: string;
  customerName: string;
  orderDate: string;
  /** Hạn giao xa nhất trong các SKU của PO — suy ra từ items, không nhập trực tiếp. */
  deliveryDate: string;
  items: SalesOrderItem[];
  totalValue: number;
  depositAmount: number;
  depositConfirmed: boolean;
  paidAmount: number;
  attachmentName?: string;
  attachmentUrl?: string;
  note?: string;
  /** null = xoá được. Có giá trị = lý do không xoá được (đã gộp PI/đã giao hàng một phần) — dùng
   *  làm tooltip disable nút Xoá, xem OrderManagementPage.tsx (PODetailView). */
  deleteBlockedReason: string | null;
  /** Mã các PI mà đơn đã được gộp vào (rỗng/vắng = chưa vào PI nào) — 1 đơn có thể nằm trong nhiều PI. */
  piCodes?: string[];
  createdAt: string;
}

export const SALES_ORDER_STATUS_LABEL: Record<SalesOrderStatus, string> = {
  LEN_KE_HOACH: 'Lên kế hoạch',
  MUA_HANG: 'Mua hàng',
  KHUNG_CO_KHI: 'Khung cơ khí',
  DAN: 'Đan',
  CHUYEN_KIEM: 'Chuyền kiểm',
  DONG_GOI: 'Đóng gói',
  HOAN_THANH: 'Hoàn thành',
};

export const SALES_ORDER_STATUS_ORDER: SalesOrderStatus[] = ['LEN_KE_HOACH', 'MUA_HANG', 'KHUNG_CO_KHI', 'DAN', 'CHUYEN_KIEM', 'DONG_GOI', 'HOAN_THANH'];

/** Các mốc chi tiết sản xuất — không gồm HOAN_THANH (đạt được khi xong hết Đóng gói). */
export const SALES_PRODUCTION_STAGES: SalesOrderStatus[] = ['LEN_KE_HOACH', 'MUA_HANG', 'KHUNG_CO_KHI', 'DAN', 'CHUYEN_KIEM', 'DONG_GOI'];
