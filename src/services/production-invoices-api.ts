/**
 * Adapter PRODUCTION INVOICES: FE ⇄ BE thật (module `production-invoices`).
 * Map ngược `prodApprovalStatus` (field phẳng ở BE) thành `prodApproval` (object lồng, đúng
 * shape mock) để LenhSXPage/ThongKePagePlan không phải sửa lại UI. Lưu ý khác mock: tham số
 * "itemIdx" của mock (vị trí trong mảng) nay là `itemId` thật (id của ProductionInvoiceItem) —
 * mọi nơi gọi các hàm approve/reject/send-to-* phải truyền `item.id`, không phải index.
 * `stages` (FRAME/WEAVING/PACKAGING — lịch KHSX đặt riêng từng công đoạn/SKU, LenhSXPage "Sửa
 * thời hạn") lưu thật ở bảng `production_invoice_item_stages`, xem `updateProductionInvoiceItem`.
 * stageType đặt tên rõ nghĩa, KHÔNG trùng `MfgStage` (domain thực thi Phôi/Hàn/Sơn thật, chưa
 * tồn tại - không liên quan bảng này): `FRAME` = "Khung cơ khí" (mốc hoàn tất CẢ chuỗi
 * Phôi→Hàn→Sơn, không phải riêng công đoạn Hàn); `PACKAGING` = "Đóng gói" (đặt tên khác
 * `MfgStage.SON`=Sơn/painting thật để khỏi trùng nghĩa).
 */
// Phần A – Đợt 2: số LSX + xưởng cơ khí.
import { lenhDisplayCode, lenhLsxCodes } from '../utils/lenhCode';
import type { WorkshopRef } from '../types/workshop';
import { http, PURCHASE_WRITE_TIMEOUT_MS } from './core/http';
import { getAllPages } from './core/getAllPages';
import type { CutPlanSource, MachineMode, SolverMachine } from '../types/admin';
import type { MaterialChoice } from '../types/sku';
import type { ContainerLoad } from '../types/containerLoad';
// Phần A – Đợt 9 (YC2): sửa kế hoạch ở mọi giai đoạn + Sếp duyệt lại.
import type { DeadlineSaveResult, PendingDeadlineChangeRef } from './deadline-changes-api';

/** FRAME_PHOI/FRAME_HAN/FRAME_SON (2026-09-09): mốc kế hoạch RIÊNG cho Phôi/Hàn/Sơn - xem
 *  LenhSXPage "Sửa thời hạn". Mỗi giá trị enum chỉ có 1 `deadline` như FRAME/WEAVING/PACKAGING
 *  (2026-09-11 lần 2, đồng bộ lại - bỏ hẳn `startDate`/khái niệm "khoảng thời gian" đã thử trước
 *  đó, xem doc comment schema.prisma BE ProdItemStageType). */
/** Phần A – Đợt 3 (YC10): thêm PHOI_START (M2 Bắt đầu Phôi), TRANSFER_CHECK (Chuyền kiểm), PACKAGING_START (M4 Bắt đầu đóng gói). */
type StageType = 'FRAME' | 'WEAVING' | 'PACKAGING' | 'FRAME_PHOI' | 'FRAME_HAN' | 'FRAME_SON' | 'TRANSFER_CHECK' | 'PHOI_START' | 'PACKAGING_START' | 'ASSEMBLY_START' | 'ASSEMBLY_DONE' | 'OUTSOURCE_FRAME';

interface BeProductionInvoiceItem {
  id: string;
  productionInvoiceId: string;
  /** PO gốc của riêng SKU này - PI gộp chứa SKU của nhiều PO nên PI cha không cho biết được. */
  salesOrderId: string | null;
  salesOrderCode: string | null;
  customerName: string | null;
  mfgProductId: string;
  /** Phần A YC9: load cont của SKU. */
  containerLoad?: ContainerLoad | null;
  factoryCode: string;
  productName: string;
  productVariantId: string | null;
  colorCode: string | null;
  /** Loại dây (mã SHT)/loại nệm Sales chọn cho dòng này - null khi SKU không có lựa chọn. */
  wireMaterial?: MaterialChoice | null;
  cushionMaterial?: MaterialChoice | null;
  quantity: number;
  materialDeadline: string | null;
  /** "Mua VT còn lại" (2026-10-27) - BE cũ chưa có cột thì thiếu hẳn field. */
  finishedMaterialDeadline?: string | null;
  deliveryDeadline: string | null;
  stages: { stageType: StageType; deadline: string }[];
  prodApprovalStatus: 'WAITING_QLSX' | 'WAITING_BOSS' | 'APPROVED' | 'REJECTED' | null;
  requestedAt: string | null;
  requestedById: string | null;
  warehouseCode: string | null;
  warehouseName: string | null;
  qlsxAt: string | null;
  qlsxById: string | null;
  decidedAt: string | null;
  decidedById: string | null;
  rejectReason: string | null;
  /** Phần A – Đợt 2: số LSX nhà máy của dòng (vd "MY-313"); null = lệnh cũ chưa có. BE cũ thiếu field. */
  lsxCode?: string | null;
  /** Phần A – Đợt 2: xưởng cơ khí KHSX chọn (ở Tối ưu cắt sắt lúc tính; lệnh cũ thì lúc Gửi QLSX). QLSX không đổi được; null = chưa chọn. */
  workshop?: WorkshopRef | null;
  /** Hợp đồng QLSX theo xưởng: id/tên xưởng phẳng - dự phòng khi BE không trả khối `workshop`. */
  workshopId?: string | null;
  workshopName?: string | null;
  /** null = chưa từng tính (SKU chưa duyệt). Có giá trị CALCULATING = đang chờ solver, xem toItem(). */
  cuttingProposalStatus?: 'CALCULATING' | 'DRAFT' | 'FAILED' | 'APPROVED' | null;
  cuttingProposalRequestedAt?: string | null;
  /** null = chưa duyệt HOẶC đã APPROVED nhưng tạo lệnh sản xuất thất bại (SKU "kẹt", race hiếm -
   *  xem retryProductionOrder() bên dưới). Không suy được từ prodApprovalStatus vì cả 2 ca đều
   *  hiện "đã duyệt" như nhau. */
  productionOrderId?: string | null;
  /** QLSX kiểm soát qua nút Bắt đầu/Kết thúc ở "Bảng thống kê" (2026-08-31) - null cùng lúc với
   *  productionOrderId null. */
  floorStage?: 'PENDING' | 'ACTIVE' | 'PAUSED' | 'FINISHED' | null;
  /** true = định mức đã ghim cho SKU này KHÁC bản ACTIVE hiện tại của sản phẩm - QLSX bấm "Nạp
   *  lại định mức" (resyncProductionOrderBom() ở production-batches-api.ts). Cùng idiom
   *  floorStage - null cùng lúc với productionOrderId null. */
  bomOutOfDate?: boolean | null;
  /** Phần A – Đợt 9: dòng đang có yêu cầu đổi mốc chờ Sếp duyệt lại (mốc hiện tại vẫn là mốc cũ); null/thiếu = không có. BE cũ thiếu field. */
  pendingDeadlineChange?: PendingDeadlineChangeRef | null;
  /** Huỷ lệnh theo SKU (23/11/2026): thời điểm Sếp duyệt huỷ dòng này (null = đang chạy). Dòng huỷ ở lại lệnh cũ làm lịch sử. */
  cancelledAt?: string | null;
  /** Đề nghị huỷ đang chờ Sếp (null/thiếu = không có). */
  pendingCancelRequest?: { id: string; reason: string; requestedAt: string } | null;
}

/** Lệnh phải nhập lại bảng cắt từ tool (BE: cutReimport). */
export interface CutReimport {
  reason: string;
  /** ISO. */
  at: string;
  /** Xưởng của lệnh HIỆN lấy bảng cắt từ đâu: SOLVER = xưởng đã về ERP tự tính, Admin bấm "Tạo lại". */
  source: CutPlanSource;
}

interface BeProductionInvoice {
  id: string;
  code: string;
  salesOrderId: string | null;
  salesOrderCode: string | null;
  status: 'PLANNING' | 'PRODUCING' | 'DONE' | 'CANCELLED';
  /** true = đợt gộp do KHSX tạo (nhiều SKU cắt chung), khác PI vỏ 1-1 Sales tự sinh theo mỗi đơn. */
  isMerged: boolean;
  deadline: string | null;
  /** Thông số cắt KHSX đề nghị cho đợt này ở "Tối ưu cắt sắt" — Sếp thấy trên màn duyệt lệnh sản
   *  xuất và chấp thuận bằng chính nút Duyệt. null hết = không xin gì đặc biệt. */
  solverMaxWastePctOverride: number | null;
  solverAllowCustomLength: boolean | null;
  /** Máy cắt KHSX chọn cho đợt này ở "Tối ưu cắt sắt". null = theo mặc định của hệ thống. */
  solverMachine?: SolverMachine | null;
  solverOverrideReason: string | null;
  /** Bằng chứng chụp lúc KHSX xin — loại sắt vướng nhất, ước tính hao hụt, ngưỡng thường. Để Sếp
   *  thấy con số xin hợp lý hay thừa ngay trên màn duyệt (solver chưa chạy nên chưa có số thật). */
  solverOverrideEvidence: {
    materialCode: string;
    estimatedWastePct: number;
    normalThresholdPct: number;
    /** Cây mà estimatedWastePct được tính trên đó. Thiếu (bản ghi cũ) = cây chuẩn công ty. */
    stockLengthMm?: number | null;
    /** true = hao hụt THẬT của phương án đã tính (PI tạo từ phương án, 2026-10-24); thiếu/false = ước tính cận dưới. */
    fromProposal?: boolean;
  } | null;
  /** Phương án cắt neo PI (luồng "Solve trước → tạo PI", 2026-09-30): có sẵn từ lúc tạo PI nên
   *  QLSX/Sếp duyệt trên số thật. null = chưa có (PI theo luồng cũ, solver chạy sau khi Sếp duyệt). */
  cuttingPlan?: {
    proposalId: string;
    status: string;
    totalBars: number | null;
    wastePercentage: number | null;
    /** Có loại sắt vượt ngưỡng hao hụt - QLSX/Sếp phải thấy cảnh báo trước khi duyệt. */
    hasOverThreshold?: boolean;
    /** Bảng nhập từ tool cắt thừa bao nhiêu đoạn so với định mức. */
    extraSegments?: number;
    /** Máy cắt đã dùng tính phương án (đã quy đổi theo mặc định) - để Sếp thấy dù KHSX không chọn riêng. */
    machine?: MachineMode | null;
    source?: CutPlanSource;
  } | null;
  /** Lệnh phải nhập lại bảng cắt từ tool. */
  cutReimport?: CutReimport | null;
  createdAt: string;
  updatedAt: string;
  items: BeProductionInvoiceItem[];
  /** Phần A – Đợt 2: mã lệnh hiển thị (LSX các dòng nối " + ", chưa có thì mã PI) - BE cũ thiếu thì FE tự tính cùng luật. */
  displayCode?: string;
  lsxCodes?: string[];
  /** Phần A – Đợt 2: lệnh đã xuất sắt hoặc vật tư định mức cân ra xưởng -> không đổi xưởng được. Chỉ danh sách/chi tiết có. */
  hasMaterialIssue?: boolean;
  /** Đổi xưởng lệnh đã có phương án cắt duyệt -> cờ "cần kiểm lại phương án cắt" tới khi KHSX bấm Đã kiểm. BE cũ thiếu field. */
  cuttingRecheckRequired?: boolean;
  cuttingRecheckRequiredAt?: string | null;
  cuttingRecheckedAt?: string | null;
  cuttingRecheckedByName?: string | null;
  /** QLSX theo xưởng (2026-11-12): false = lệnh chỉ XEM (vd lệnh Phước An ở QLSX Phú An - sơn nhờ). BE cũ thiếu field -> coi như true. */
  canManage?: boolean;
}

function toItem(it: BeProductionInvoiceItem) {
  return {
    id: it.id,
    mfgProductId: it.mfgProductId,
    salesOrderId: it.salesOrderId ?? undefined,
    salesOrderCode: it.salesOrderCode ?? undefined,
    customerName: it.customerName ?? undefined,
    wireMaterial: it.wireMaterial ?? null,
    cushionMaterial: it.cushionMaterial ?? null,
    quantity: it.quantity,
    containerLoad: it.containerLoad ?? null,
    productVariant: {
      colorCode: it.colorCode,
      mfgProduct: { name: it.productName, factoryCode: it.factoryCode },
    },
    materialDeadline: it.materialDeadline ?? undefined,
    finishedMaterialDeadline: it.finishedMaterialDeadline ?? undefined,
    deliveryDeadline: it.deliveryDeadline ?? undefined,
    status: undefined as string | undefined, // stage sản xuất/giao hàng — ngoài phạm vi domain này
    stages: it.stages.map((s) => ({ stageType: s.stageType, deadline: s.deadline })),
    cuttingProposalStatus: it.cuttingProposalStatus ?? null,
    cuttingProposalRequestedAt: it.cuttingProposalRequestedAt ?? null,
    productionOrderId: it.productionOrderId ?? null,
    floorStage: it.floorStage ?? null,
    bomOutOfDate: it.bomOutOfDate ?? null,
    pendingDeadlineChange: it.pendingDeadlineChange ?? null,
    cancelledAt: it.cancelledAt ?? null,
    pendingCancelRequest: it.pendingCancelRequest ?? null,
    lsxCode: it.lsxCode ?? null,
    workshop: it.workshop ?? (it.workshopId ? { id: String(it.workshopId), code: '', name: it.workshopName ?? '' } : null),
    prodApproval: it.prodApprovalStatus
      ? {
          status: it.prodApprovalStatus,
          requestedAt: it.requestedAt ?? undefined,
          requestedBy: it.requestedById ?? undefined,
          warehouseCode: it.warehouseCode ?? undefined,
          warehouseName: it.warehouseName ?? undefined,
          qlsxAt: it.qlsxAt ?? undefined,
          qlsxBy: it.qlsxById ?? undefined,
          decidedAt: it.decidedAt ?? undefined,
          decidedBy: it.decidedById ?? undefined,
          reason: it.rejectReason ?? undefined,
        }
      : undefined,
  };
}

/** "Hạn hoàn thành" của cả PI (2026-10-09) - MỘT nguồn cho mọi màn KHSX/QLSX/Sếp: hạn giao SỚM NHẤT
 *  trong các SKU (cùng ý BE "cả nhóm cắt cùng lúc nên theo SKU gấp nhất", và cột "Hạn giao (sớm
 *  nhất)" của QLSX). Trước đây danh sách đọc `pi.deadline ?? createdAt` (PI gộp "solve trước" tạo với
 *  deadline null -> hiện NGÀY TẠO) còn trang chi tiết tự tính hạn giao MUỘN NHẤT -> 2 chỗ 2 ngày.
 *  Chỉ rơi về `pi.deadline` (rồi createdAt) khi chưa SKU nào có hạn giao. */
function piDisplayDeadline(pi: BeProductionInvoice): string {
  const dls = pi.items.map((it) => it.deliveryDeadline).filter((d): d is string => !!d).sort()
  return dls[0] ?? pi.deadline ?? pi.createdAt
}

/** Ngày lịch (giờ máy) của 1 mốc ISO - so "khác ngày" theo lịch chứ không theo từng mili-giây. */
function localDayKey(iso: string): string {
  const d = new Date(iso)
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`
}

/** Hạn giao MUỘN NHẤT trong các SKU của PI (2026-10-24) - đi cặp với `piDisplayDeadline` (sớm nhất) để
 *  đợt gộp hiện KHOẢNG "12/11 → 14/11" thay vì một ngày che mất độ lệch giữa các SKU. null khi các SKU
 *  chỉ có <2 ngày giao khác nhau (không có khoảng nào để hiện). */
function piLatestDeliveryDeadline(pi: BeProductionInvoice): string | null {
  const dls = pi.items.map((it) => it.deliveryDeadline).filter((d): d is string => !!d).sort()
  if (dls.length < 2) return null
  const earliest = dls[0]
  const latest = dls[dls.length - 1]
  return localDayKey(earliest) === localDayKey(latest) ? null : latest
}

function toPI(pi: BeProductionInvoice) {
  return {
    id: pi.id,
    code: pi.code,
    displayCode: pi.displayCode ?? lenhDisplayCode(pi, pi.items),
    lsxCodes: pi.lsxCodes ?? lenhLsxCodes(pi.items),
    hasMaterialIssue: pi.hasMaterialIssue ?? false,
    cuttingRecheckRequired: pi.cuttingRecheckRequired ?? false,
    cuttingRecheckRequiredAt: pi.cuttingRecheckRequiredAt ?? null,
    cuttingRecheckedAt: pi.cuttingRecheckedAt ?? null,
    cuttingRecheckedByName: pi.cuttingRecheckedByName ?? null,
    canManage: pi.canManage ?? true,
    status: pi.status,
    isMerged: pi.isMerged,
    exportOrderId: pi.salesOrderId ?? undefined,
    exportOrder: pi.salesOrderCode ? { poNumber: pi.salesOrderCode } : undefined,
    deadline: piDisplayDeadline(pi),
    /** Hạn giao MUỘN NHẤT của các SKU, null khi <2 ngày khác nhau - xem piLatestDeliveryDeadline. */
    deadlineLatest: piLatestDeliveryDeadline(pi),
    solverMaxWastePctOverride: pi.solverMaxWastePctOverride ?? null,
    solverAllowCustomLength: pi.solverAllowCustomLength ?? null,
    solverMachine: pi.solverMachine ?? null,
    solverOverrideReason: pi.solverOverrideReason ?? null,
    solverOverrideEvidence: pi.solverOverrideEvidence ?? null,
    cuttingPlan: pi.cuttingPlan ?? null,
    cutReimport: pi.cutReimport ?? null,
    items: pi.items.map(toItem),
    stages: [] as unknown[],
  };
}

export async function getProductionInvoices() {
  const list = await getAllPages<BeProductionInvoice>('/production-invoices');
  return list.map(toPI);
}

/** Nút "Tạo lại" chạy lần lượt 4 bước, mỗi bước có thể phải chờ lệnh đang được tính lại: dài hơn trần chung 20 s. */
const RECOMPUTE_TIMEOUT_MS = 180_000;

/**
 * Admin: tạo lại dòng mua ngoài sắt (vật tư tiêu hao, pat, chân nhôm) cho cả lệnh khi bước tự động sau Sếp duyệt từng lỗi
 * (10/11/2026). Dùng route "retry-production-order" - SKU đã có lệnh sản xuất + phương án cắt đã duyệt thì BE chạy lại 3
 * nguồn mua (không tạo dòng trùng), nguồn nào vẫn lỗi thì báo 409 nêu rõ.
 */
export async function recomputeNonSteelPurchase(piId: number | string, itemId: number | string) {
  return http.post<BeProductionInvoiceItem>(`/production-invoices/${piId}/items/${itemId}/retry-production-order`, undefined, { timeout: RECOMPUTE_TIMEOUT_MS });
}

export async function getProductionInvoice(id: number | string) {
  return toPI(await http.get<BeProductionInvoice>(`/production-invoices/${id}`));
}

// LS3 19/11: BE đã gỡ PATCH /production-invoices/:id (sửa hạn chung PI) - mốc sửa qua `updateProductionInvoiceItem` /
// `updateProductionInvoiceItemsDeadlines` (LenhSXPage "Sửa thời hạn").

/** Lưu thật materialDeadline/deliveryDeadline/stages riêng cho 1 SKU trong PI (LenhSXPage
 *  "Sửa thời hạn") — itemId = ProductionInvoiceItem.id thật. */
export async function updateProductionInvoiceItem(
  piId: number | string,
  itemId: number | string,
  data: {
    materialDeadline?: string;
    finishedMaterialDeadline?: string;
    deliveryDeadline?: string;
    stages?: { stageType: StageType; deadline: string }[];
  },
) {
  return toItem(
    await http.patch<BeProductionInvoiceItem>(`/production-invoices/${piId}/items/${itemId}`, {
      materialDeadline: data.materialDeadline,
      finishedMaterialDeadline: data.finishedMaterialDeadline,
      deliveryDeadline: data.deliveryDeadline,
      stages: data.stages,
    }),
  );
}

/** Lưu hạn của cả PI + mốc của TẤT CẢ SKU trong MỘT giao dịch (LenhSXPage "Sửa thời hạn", 2026-10-24) -
 *  thay cho `updateProductionInvoice` + từng `updateProductionInvoiceItem` song song. Lý do: luật "mốc
 *  cần sắt của SKU trong đợt gộp nằm trong khung N ngày, chênh tối đa N-1" chỉ kiểm được trên TOÀN BỘ mốc sau khi sửa; lưu
 *  lẻ từng SKU thì trạng thái giữa chừng luôn vi phạm. Vi phạm -> BE trả 400 kèm câu tiếng Việt (nêu SKU
 *  sớm nhất/muộn nhất) và KHÔNG lưu gì; ném ApiError như mọi lời gọi khác, `.message` là câu đó. */
export async function updateProductionInvoiceItemsDeadlines(
  piId: number | string,
  body: {
    deadline?: string;
    items: {
      itemId: string;
      materialDeadline?: string;
      finishedMaterialDeadline?: string;
      deliveryDeadline?: string;
      stages?: { stageType: StageType; deadline: string }[];
    }[];
  },
) {
  const res = await http.patch<BeProductionInvoice & { deadlineSave?: DeadlineSaveResult }>(`/production-invoices/${piId}/items-deadlines`, body);
  // Phần A – Đợt 9: `deadlineSave` = dòng ghi thẳng (applied) / dòng gửi Sếp duyệt lại (batch) - null khi BE cũ chưa trả.
  return { pi: toPI(res), deadlineSave: res.deadlineSave ?? null };
}

/**
 * Luồng mới 08/12/2026 (Quản lý): bỏ bước QLSX duyệt lệnh - KHSX chọn kho thành phẩm rồi gửi THẲNG Sếp. Xưởng đã chốt theo phương án
 * cắt; `workshopId` chỉ cần cho lệnh cũ chưa có xưởng. Nhận cả SKU còn kẹt "Chờ QLSX" (gửi theo luồng cũ). `itemIds` = chỉ gửi các
 * SKU này (SKU khác kho thành phẩm gửi theo từng nhóm kho); bỏ trống = mọi SKU gửi được.
 */
export async function sendPiToBossByPlanner(
  piId: number | string,
  warehouse: { code: string; name: string },
  workshopId?: string,
  itemIds?: string[],
) {
  return http.post<BeProductionInvoice>(`/production-invoices/${piId}/khsx-send-to-boss-batch`, {
    warehouseCode: warehouse.code,
    warehouseName: warehouse.name,
    ...(workshopId ? { workshopId } : {}),
    ...(itemIds ? { itemIds } : {}),
  });
}

/** Luồng mới 08/12/2026: KHSX trả lệnh CHƯA gửi Sếp về "Tối ưu cắt sắt" (lệnh bị xoá, SKU về chưa gom kèm lý do). */
export async function returnPiByPlanner(piId: number | string, reason: string) {
  return http.post<{ movedItemIds: string[] }>(`/production-invoices/${piId}/khsx-return`, { reason });
}

/** Phần A – Đợt 2: `workshopId` (xưởng cơ khí) BẮT BUỘC - BE thiếu thì 400 "phiên bản cũ, tải lại trang". */
export async function sendItemToBoss(
  piId: number | string,
  itemId: number | string,
  warehouse: { code: string; name: string },
  workshopId: string,
  _sentBy?: string,
) {
  return toItem(
    await http.post<BeProductionInvoiceItem>(`/production-invoices/${piId}/items/${itemId}/send-to-boss`, {
      warehouseCode: warehouse.code,
      warehouseName: warehouse.name,
      workshopId,
    }),
  );
}

/** Gửi CẢ phiếu lên Sếp — mọi SKU đang chờ QLSX, dùng CHUNG 1 kho thành phẩm. Ca hiếm cần kho
 *  khác nhau theo từng SKU thì vẫn dùng sendItemToBoss() lẻ như cũ. Phần A – Đợt 2: kèm `workshopId` bắt buộc - mọi SKU
 *  của 1 lệnh cùng 1 xưởng (BE chặn 409 nếu SKU đã gửi trước đó của lệnh ở xưởng khác). */
export async function sendPiToBoss(
  piId: number | string,
  warehouse: { code: string; name: string },
  workshopId: string,
  itemIds?: string[],
) {
  return http.post<BeProductionInvoice>(`/production-invoices/${piId}/send-to-boss-batch`, {
    warehouseCode: warehouse.code,
    warehouseName: warehouse.name,
    workshopId,
    ...(itemIds?.length ? { itemIds } : {}),
  });
}

// ─── Phần A – Đợt 2: số LSX + đổi xưởng ────────────────────────────────────────────────

/**
 * KHSX/Admin nhập/sửa số LSX của 1 dòng SKU (`PATCH /production-invoices/:id/items/:itemId/lsx`). `null` = xoá. BE chuẩn hoá in
 * hoa và kiểm: dạng TIỀN TỐ-SỐ (400), tiền tố có trong Cấu hình (400), trùng toàn hệ thống (409 nêu lệnh đang dùng); dòng đã
 * được Sếp duyệt thì KHSX chỉ được ĐIỀN khi đang trống, đổi/xoá phải Admin (403). Trả dòng đã cập nhật.
 */
export async function updateItemLsx(piId: number | string, itemId: number | string, lsxCode: string | null) {
  return toItem(
    await http.patch<BeProductionInvoiceItem>(`/production-invoices/${piId}/items/${itemId}/lsx`, { lsxCode }),
  );
}

/**
 * KHSX (hoặc Admin) đổi xưởng cơ khí cho MỌI SKU của lệnh (`PATCH /production-invoices/:id/workshop`; QLSX gọi thì 403) - chỉ khi
 * mọi SKU đang chờ QLSX / chờ Sếp / đã duyệt và lệnh chưa xuất sắt/vật tư (409 nếu đã xuất). BE báo Sếp, KHSX và QLSX. Trả PI đã cập nhật.
 */
export async function changePiWorkshop(piId: number | string, workshopId: string, reason: string) {
  return toPI(
    // 26/12/2026: BE cho giao dịch chạy tới 30 giây - trần chung 20 giây sẽ báo lỗi trong khi BE vẫn ghi xong.
    await http.patch<BeProductionInvoice>(`/production-invoices/${piId}/workshop`, { workshopId, reason }, { timeout: PURCHASE_WRITE_TIMEOUT_MS }),
  );
}

/** Lệnh vừa đổi xưởng, đang chờ KHSX kiểm lại phương án cắt (mới nhất trước). displayCode = mã lệnh hiển thị (số LSX). */
export interface CuttingRecheckItem {
  productionInvoiceId: string;
  piCode: string;
  displayCode: string;
  workshopName: string | null;
  /** Xưởng mới lấy bảng cắt từ đâu. */
  cutSource: CutPlanSource;
  requiredAt: string;
}

export async function getCuttingRecheckPending() {
  return http.get<CuttingRecheckItem[]>('/production-invoices/cutting-recheck/pending');
}

/** KHSX bấm "Đã kiểm" - 409 khi lệnh không còn cờ (người khác vừa bấm). */
export async function confirmCuttingRecheck(piId: string) {
  return http.post<unknown>(`/production-invoices/${piId}/cutting-recheck/confirm`);
}

export async function approveItemByBoss(piId: number | string, itemId: number | string, _decidedBy?: string) {
  return toItem(await http.post<BeProductionInvoiceItem>(`/production-invoices/${piId}/items/${itemId}/approve`));
}

export async function rejectProdItem(piId: number | string, itemId: number | string, reason: string, _decidedBy?: string) {
  return toItem(
    await http.post<BeProductionInvoiceItem>(`/production-invoices/${piId}/items/${itemId}/reject`, { reason }),
  );
}

/** QLSX từ chối ngay ở bước chọn kho (chưa kịp gửi Sếp) - SKU quay lại cho KHSX sửa thời hạn,
 *  cùng hệ quả với `rejectProdItem` (Sếp từ chối), khác đường gọi vì BE tách quyền theo mfgRole.
 *  @deprecated Không còn dùng trên UI (2026-08-24, "duyệt theo PI, không theo từng SKU") - giữ
 *  lại vì BE vẫn còn route, dùng rejectPiByQlsx() thay thế. */
export async function rejectProdItemByQlsx(piId: number | string, itemId: number | string, reason: string, _decidedBy?: string) {
  return toItem(
    await http.post<BeProductionInvoiceItem>(`/production-invoices/${piId}/items/${itemId}/reject-by-qlsx`, { reason }),
  );
}

/** QLSX từ chối CẢ PHIẾU (mọi SKU đang chờ mình xử lý) trong 1 lần - "duyệt theo PI, không theo
 *  từng SKU" (2026-08-24), cùng tinh thần sendPiToBoss() ở trên. */
export async function rejectPiByQlsx(piId: number | string, reason: string) {
  return http.post<BeProductionInvoice>(`/production-invoices/${piId}/reject-qlsx-batch`, { reason });
}

// ─── Đợt gộp (PI.isMerged): Sếp quyết CẢ CỤM, không quyết lẻ từng SKU ────────────
// Cả nhóm nằm chung một cây sắt nên duyệt/bác nửa nhóm là vô nghĩa - xem BE approveBatch/rejectBatch.

/** Duyệt cả đợt gộp. BE tự tạo lệnh SX cho từng SKU rồi chạy solver MỘT LẦN cho cả nhóm. */
export async function approveBatchByBoss(piId: number | string) {
  return toPI(await http.post<BeProductionInvoice>(`/production-invoices/${piId}/approve-batch`));
}

/** Từ chối cả đợt gộp: PI bị XOÁ, các SKU trả về đơn hàng gốc kèm lý do và quay lại màn Tối ưu cắt sắt. */
export async function rejectBatchByBoss(piId: number | string, reason: string) {
  return http.post<{ movedItemIds: string[] }>(`/production-invoices/${piId}/reject-batch`, {
    reason,
  });
}

// ─── Xem trước khi Giám đốc duyệt (gói màn Sếp, việc 1): vật tư ngoài sắt phải mua thêm nếu duyệt ───
export type ApprovalPreviewSource = 'TIEU_HAO' | 'VAT_TU_TP' | 'TON_CHUNG';

export interface ApprovalPreviewRow {
  materialId: string;
  materialCode: string;
  materialName: string;
  spec: string | null;
  unit: string;
  warehouseName: string;
  source: ApprovalPreviewSource;
  needQty: number;
  availableQty: number;
  buyQty: number;
  estimate: boolean;
  skuCodes: string[];
  otherPendingLenhCodes: string[];
  /** Ghi chú thêm của dòng (vd dòng TON_CHUNG: số của cả xưởng); BE có thể chưa trả. */
  note?: string | null;
}

export interface ApprovalPreviewError {
  skuCode: string | null;
  source: ApprovalPreviewSource | null;
  message: string;
}

export interface ApprovalPreview {
  piId: string;
  displayCode: string;
  computedAt: string;
  recheckWorkshopNote: string | null;
  nonSteel: { rows: ApprovalPreviewRow[]; errors: ApprovalPreviewError[]; allEnough: boolean };
}

/** Giám đốc / Admin: vật tư ngoài sắt phải mua thêm nếu duyệt lệnh này (số ước tính, không có tiền). */
export async function getApprovalPreview(piId: number | string) {
  return http.get<ApprovalPreview>(`/production-invoices/${piId}/approval-preview`);
}
