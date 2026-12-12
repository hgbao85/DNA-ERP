/**
 * Adapter SẢN LƯỢNG + QC HÀN/SƠN: FE ⇄ BE thật (module `production-batches`/`qc-reviews`).
 * Thay `san-luong.service.ts` (mock, key theo `ProcLine.id` giả tự sinh ở seed — không liên quan
 * gì tới BE thật, xem `components/sanxuat/core.tsx`).
 *
 * Hàn/Sơn báo sản lượng theo MẢNH (Piece) — khớp Phôi và Đan, vốn cũng làm việc theo mảnh (chỉ
 * Phôi làm theo từng thanh sắt cấu thành mảnh). Trước đây gắn Part (chi tiết, trục BOM riêng
 * chưa từng có UI nhập liệu thật) — đã đổi hẳn sang Piece ở BE (xem
 * ProductionBatchesService.getBatchPlan()).
 *
 * Nối theo 2 đợt độc lập vì độ khó khác hẳn nhau (xem callout roadmap M3):
 *  - QC Hàn/Sơn (KcsStagePage, đợt 1): tự đứng độc lập, dựng toàn bộ từ mảng batches (đã có sẵn
 *    poNumber/pieceCode/pieceName inline) — dùng getProductionBatchesByStage()/reviewProductionBatch().
 *    KCS_STAFF chỉ có PRODUCTION_BATCH:VIEW (mới cấp) — KHÔNG có PRODUCTION_ORDER:VIEW/SKU:VIEW nên
 *    không tự resolve productionOrderId được, cùng lý do GET /material-issues?stage= tồn tại cho
 *    HAN/SON — dùng GET /production-batches?stage= (flat).
 *  - Báo sản lượng (LenhSanXuatHan/Son, đợt 2): dùng getProductionBatchPlan()/reportProductionBatch().
 */
import { http, withIdempotencyKey } from './core/http';
import { getAllPages } from './core/getAllPages';
import type { ProcessStep } from '../types/sku';

/** PHOI ở đây là "Phôi tự báo cắt xong vật tư thành phẩm" (needsHan=false, vd chân nhôm - cắt
 *  xong là hết, không hàn) - thêm 21/08/2026, khác hẳn công đoạn cắt sắt cho mảnh needsHan=true
 *  (steel-issues-api.ts, dùng SteelIssue chứ không phải ProductionBatch). */
/** GO (12/12/2026): lô tổ gỗ - thủ kho Gỗ báo (go-batches-api.ts), KCS chấm ở tab Gỗ. */
export type ProductionBatchStage = 'PHOI' | 'HAN' | 'SON' | 'GO';

export interface BeProductionBatch {
  id: string;
  productionOrderId: string;
  /** Mã nội bộ (ProductionOrder.poNumber) - chỉ hệ thống dùng, KHÔNG hiển thị. Dùng `salesOrderCode`. */
  poNumber: string;
  /** Mã đơn hàng Sales gốc - đây mới là mã "PO" hiển thị cho người dùng. */
  salesOrderCode: string | null;
  /** Mã PI (ProductionInvoice.code) - dự phòng hiển thị "PO/PI" khi salesOrderCode null (PI gộp
   *  không gắn 1 đơn Sales cụ thể, cùng idiom SteelIssue.piCode ở steel-issues-api.ts). Null nếu
   *  SKU chưa được KHSX gom vào PI nào. */
  piCode: string | null;
  stage: ProductionBatchStage;
  pieceId: string;
  pieceCode: string;
  pieceName: string;
  reportedQty: number;
  /** OPEN (2026-09-08) - CHỈ stage PHOI, mảnh không khai processSteps (ChotPanel "Lưu đợt", chưa
   *  gửi KCS) - xem ProductionBatchesService.recordProductionBatch(). */
  status: 'OPEN' | 'AWAITING_QC' | 'QC_DONE';
  reportedAt: string;
  reportedById: string;
  reworkOfId: string | null;
}

/** KCS xem lô đang chờ/đã duyệt của công đoạn mình — flat qua mọi PO, không cần resolve
 *  productionOrderId (permission không đủ để tự resolve, xem comment đầu file). */
export async function getProductionBatchesByStage(stage: ProductionBatchStage): Promise<BeProductionBatch[]> {
  return getAllPages<BeProductionBatch>(`/production-batches?stage=${stage}`);
}

/** Tổ Phôi xem lại các lô ĐÃ báo (QC_DONE) của CHÍNH order này để tìm lô còn "Bù đủ" (2026-09-07,
 *  xem VatTuTpDetail.tsx) - khác getProductionBatchesByStage() (flat cho KCS), ở đây scope theo
 *  đúng 1 productionOrderId (endpoint GET /production-orders/:id/production-batches). */
export async function getProductionBatchesForOrder(
  productionOrderId: string,
  stage: ProductionBatchStage,
): Promise<BeProductionBatch[]> {
  const list = await getAllPages<BeProductionBatch>(`/production-orders/${productionOrderId}/production-batches`);
  return list.filter((b) => b.stage === stage);
}

export async function reviewProductionBatch(
  batchId: string,
  data: { failedQty: number; shortQty?: number; reason?: string; defectReasonId?: string; photoUrl?: string },
): Promise<void> {
  await http.post(`/production-batches/${batchId}/qc-review`, data);
}

/** 1 dòng qc_reviews nhánh Hàn/Sơn/VTTP (productionBatchId != null). failedQty BẤT BIẾN - số lịch
 *  sử cộng dồn (2026-09-08 lần 2, xem changelog "Bù đủ dồn về bảng tổng") - bỏ hẳn phân loại "Sửa
 *  được/Phế" (scrapQty) + cơ chế report-done/recheck (resolvedQty/phoiReportedAt/phoiReportedQty). */
export interface BeProductionBatchQcReview {
  id: string;
  productionBatchId: string | null;
  failedQty: number;
  /** KCS ghi thiếu (P1) - ghi riêng, không cộng vào failedQty. Optional: BE cũ chưa trả. */
  shortQty?: number;
  defectReasonId: string | null;
  defectReasonLabel: string | null;
  reason: string | null;
  photoUrl: string | null;
  reviewedAt: string;
  reviewedById: string;
}

/** Fetch hết rồi lọc client theo productionBatchId != null - cùng idiom getQcReviewsForSteelIssues()
 *  (steel-issues-api.ts), danh sách chưa lớn. */
export async function getQcReviewsForProductionBatches(): Promise<BeProductionBatchQcReview[]> {
  const list = await getAllPages<BeProductionBatchQcReview>('/qc-reviews');
  return list.filter((r) => r.productionBatchId != null);
}

// ── Báo sản lượng (LenhSanXuatHan/LenhSanXuatSon) ──────────────────────────────

export interface BeProductionOrderSummary {
  id: string;
  poNumber: string;
  salesOrderCode: string | null;
  status: 'DRAFT' | 'RELEASED' | 'IN_PROGRESS' | 'DONE' | 'CANCELLED';
  /** QLSX kiểm soát qua nút Bắt đầu/Kết thúc ở "Bảng thống kê" (2026-08-31) - ĐỘC LẬP với
   *  `status` ở trên. Hàn/Sơn chỉ hiện lệnh khi PI của nó có ÍT NHẤT 1 SKU ACTIVE (xem
   *  listProductionOrdersForStage) - không bắt buộc CHÍNH lệnh này phải tự ACTIVE. */
  floorStage: 'PENDING' | 'ACTIVE' | 'PAUSED' | 'FINISHED';
  /** Dùng để gộp theo PI - xem listProductionOrdersForStage. */
  productionInvoiceId: string;
  /** Mã PI hiển thị (vd "PI-2026-003") - dùng để gom giao diện Hàn/Sơn theo PI giống Phôi
   *  (2026-08-31, xem PiListBoard ở core.tsx). */
  piCode: string;
  /** Mốc kế hoạch của SKU cha (LenhSXPage "Sửa thời hạn") - thêm 2026-09-12 để hiện "Deadline"
   *  thật ở màn Hàn/Sơn (core.tsx fetchHanSonRows(), trước đây hard-code '—'). Lọc theo
   *  stageType cần dùng (FRAME_HAN cho Hàn, FRAME_SON cho Sơn). */
  stages: { stageType: string; deadline: string }[];
}

/**
 * HAN_STAFF/SON_STAFF liệt kê PO đang hoạt động để chọn báo sản lượng — không có endpoint lọc
 * theo stage/status ở BE (chỉ PaginationQueryDto), cùng kiểu "fetch hết rồi lọc client" đã dùng ở
 * resolveProductionOrderId() (production-invoice-item.ts) — danh sách chưa lớn. Bỏ DRAFT/DONE/
 * CANCELLED, chỉ giữ PO đang chạy thật.
 *
 * Lọc theo floorStage GỘP THEO PI (2026-08-31, đồng nhất với Phôi - xem
 * ListSteelIssuesQueryDto.activeOnly ở BE): 1 PI có nhiều SKU, chỉ cần 1 SKU bất kỳ đã được QLSX
 * bấm "Bắt đầu" (ACTIVE) là MỌI SKU khác cùng PI đó cũng hiện theo, không bắt buộc từng SKU phải
 * tự bấm Bắt đầu riêng - khớp thực tế Phôi cắt sắt chung cho cả PI nên Hàn/Sơn nhận hàng ra cùng
 * lúc, không tách biệt độc lập theo từng SKU như tưởng ban đầu.
 */
export async function listProductionOrdersForStage(): Promise<BeProductionOrderSummary[]> {
  const list = await getAllPages<BeProductionOrderSummary>('/production-orders');
  const activePiIds = new Set(
    list.filter((o) => o.floorStage === 'ACTIVE').map((o) => o.productionInvoiceId),
  );
  return list.filter(
    (o) => (o.status === 'RELEASED' || o.status === 'IN_PROGRESS') && activePiIds.has(o.productionInvoiceId),
  );
}

/** QLSX bấm "Bắt đầu" (từ PENDING) hoặc "Tiếp tục" (từ PAUSED) - cùng route, luôn -> ACTIVE. Không đụng `status`. */
export async function startProductionOrderFloor(productionOrderId: string): Promise<BeProductionOrderSummary> {
  return http.post<BeProductionOrderSummary>(`/production-orders/${productionOrderId}/floor-start`);
}

/** Dạng trả về của floor-start-check (BE: production-orders/dto/floor-start-check.dto.ts). */
export interface FloorStartCheckHolder { lenhCode: string; qty: number; needDay: string | null }
export interface FloorStartCheckSteel {
  materialCode: string
  materialName: string
  stockLengthMm: number
  waitingQty: number
  heldFor: FloorStartCheckHolder[]
}
export interface FloorStartCheckEarlier {
  lenhCode: string
  materialCode: string
  materialName: string
  stockLengthMm: number
  heldQty: number
  waitingQty: number
  phoiStart: string
}
export interface FloorStartCheckPending {
  materialName: string
  unit: string
  stockLengthMm: number | null
  waitingQty: number
}
export interface FloorStartCheck {
  phoiStart: string | null
  daysEarly: number | null
  warn: boolean
  steel: FloorStartCheckSteel[]
  heldForEarlier: FloorStartCheckEarlier[]
  /** KHSX chưa bấm "Đã kiểm" sau khi đổi xưởng. Thiếu (BE cũ) = false. */
  cuttingRecheckRequired?: boolean
  /** Hàng mua của lệnh còn chờ về. Thiếu (BE cũ) = []. */
  pendingPurchase?: FloorStartCheckPending[]
}

/** Hộp nhắc trước "Bắt đầu" (lỗi C 07/12/2026): chỉ đọc, không chặn. Dạng trả về xem floorStartCheckModel.ts. */
export async function getProductionOrderFloorStartCheck(productionOrderId: string): Promise<FloorStartCheck> {
  return http.get<FloorStartCheck>(`/production-orders/${productionOrderId}/floor-start-check`);
}

/** QLSX bấm "Tạm dừng" - bất kỳ trạng thái nào -> PAUSED. */
export async function pauseProductionOrderFloor(productionOrderId: string): Promise<BeProductionOrderSummary> {
  return http.post<BeProductionOrderSummary>(`/production-orders/${productionOrderId}/floor-pause`);
}

/** QLSX bấm "Kết thúc" - bất kỳ trạng thái nào -> FINISHED, không kiểm tra tiến độ. */
export async function finishProductionOrderFloor(productionOrderId: string): Promise<BeProductionOrderSummary> {
  return http.post<BeProductionOrderSummary>(`/production-orders/${productionOrderId}/floor-finish`);
}

/**
 * "Nạp lại định mức" (Việc 3b, changelog-2026-09-11-bom-revision-ghim-cu-canh-bao.md mục 8) - chỉ
 * gọi được (BE 409 nếu không) khi lệnh còn RELEASED + floorStage PENDING + chưa có phương án cắt
 * nào được duyệt + sản phẩm có bản ACTIVE khác bản đang ghim. `reason` bắt buộc, Sếp/QLSX đọc lại
 * được sau này (ghi vào AuditLog thủ công ở BE - ProductionOrder không tự audit theo update()).
 */
export async function resyncProductionOrderBom(
  productionOrderId: string,
  reason: string,
): Promise<BeProductionOrderSummary> {
  return http.post<BeProductionOrderSummary>(`/production-orders/${productionOrderId}/resync-bom`, { reason });
}

/** Tiến độ 1 công đoạn (Cắt/Uốn/...) cho 1 mảnh vật tư thành phẩm - required LUÔN = plannedQty
 *  (mọi mảnh đều phải qua từng bước đã khai), done = Σ đã báo qua recordPieceStepBatch(). */
export interface BePieceStepProgress {
  step: ProcessStep;
  requiredQty: number;
  doneQty: number;
  /** Σ PieceStepBundle.qty (MỌI status) - "còn chưa gửi KCS" = doneQty - submittedQty (2026-09-07). */
  submittedQty: number;
  /** Σ PieceStepBundle.qty đã KCS duyệt (status=QC_PASSED) - dùng hiện cảnh báo (không chặn) khi
   *  bước sau vượt bước liền trước, từ khi BE bỏ ràng buộc thứ tự cứng. */
  passedQty: number;
  /** Σ QcReview.failedQty CỘNG DỒN LỊCH SỬ của đúng bước này (2026-09-07 lần 2, xem changelog
   *  "Bù đủ dồn về bảng tổng") - KHÔNG tự giảm (bỏ hẳn report-done/recheck theo công đoạn). FE
   *  hiện nút "Bù đủ" khi remaining > 0 && failedQty > 0, chỉ gợi ý sẵn số lượng vào ô nhập - Phôi
   *  làm thêm rồi gửi KCS như đợt mới. */
  failedQty: number;
  /** Σ KCS ghi thiếu của đúng bước này (P1, không tính lỗi). Optional: BE cũ chưa trả. */
  shortQty?: number;
}

// ── QC theo TỪNG CÔNG ĐOẠN (PieceStepBundle, 2026-09-07) ───────────────────────
// Thay ràng buộc CŨ "phải xong hết công đoạn mới gửi KCS" - giờ mỗi công đoạn tự gửi KCS riêng,
// KHÔNG chờ công đoạn khác (quyết định nghiệp vụ, quản lý). KHÔNG đụng
// ProductionBatch.reportedQty - bundle này thuần là cổng kiểm tra chất lượng theo công đoạn, không
// sinh sản lượng (xem PieceStepBundle doc comment BE).

export interface BePieceStepBundle {
  id: string;
  productionOrderId: string;
  poNumber: string;
  salesOrderCode: string | null;
  /** Mã PI (ProductionInvoice.code) - dự phòng hiển thị "PO/PI" khi salesOrderCode null, khớp
   *  shape BeProductionBatch. */
  piCode: string | null;
  pieceId: string;
  pieceCode: string;
  pieceName: string;
  step: ProcessStep;
  qty: number;
  status: 'AWAITING_QC' | 'QC_PASSED';
  submittedAt: string;
  submittedById: string;
}

/**
 * Gói 2 (08/12/2026) - nhập tay Phôi có chọn công nhân. `entry: true` = màn "Nhập sản lượng" (thống kê / Admin): gọi họ
 * `/floor/entry/manual/*` thay route cũ. `workerId` = công nhân đã làm (xưởng bật thì BE bắt buộc, xưởng tắt BE bỏ qua).
 * Route "gửi KCS" / "kết thúc" không nhận `workerId` (BE chỉ đổi đường dẫn).
 */
export interface ManualEntryOpts {
  entry?: boolean;
  workerId?: string | null;
}

/** Đường dẫn route nhập tay: họ `/floor/entry/manual` khi `entry`, ngược lại route cũ. */
export function manualPath(opts: ManualEntryOpts | undefined, oldPath: string): string {
  return opts?.entry ? `/floor/entry/manual${oldPath}` : oldPath;
}

/** Gắn `workerId` vào body khi có chọn. */
export function withWorker<T extends object>(body: T, opts: ManualEntryOpts | undefined): T & { workerId?: string } {
  return opts?.workerId ? { ...body, workerId: opts.workerId } : body;
}

/** Phôi gom mọi PieceStepBatch CHƯA gửi (pieceStepBundleId NULL) của (piece, step) thành 1 đợt
 *  gửi KCS - service tự tính qty, không cần truyền. */
export async function submitPieceStep(
  productionOrderId: string,
  data: { pieceId: string; step: ProcessStep },
  opts?: ManualEntryOpts,
): Promise<BePieceStepBundle> {
  return http.post<BePieceStepBundle>(manualPath(opts, `/production-orders/${productionOrderId}/piece-step-bundles`), data);
}

/** Phôi xem lại bundle CỦA CHÍNH order này (mọi status) - trạng thái theo công đoạn + khối "Các đợt
 *  đã gửi" (lịch sử thuần xem, VatTuTpDetail.tsx). Không phân trang (1 order hiếm khi có quá vài
 *  chục bundle). */
export async function getPieceStepBundlesForOrder(productionOrderId: string): Promise<BePieceStepBundle[]> {
  return http.get<BePieceStepBundle[]>(`/production-orders/${productionOrderId}/piece-step-bundles`);
}

/** KCS xem bundle đang chờ/đã duyệt - flat qua mọi PO, cùng lý do getProductionBatchesByStage().
 *  Bỏ trống `status` để lấy CẢ 2 (dùng cho màn KCS gộp chung với ProductionBatch cùng 1 bảng). */
export async function getPieceStepBundles(status?: 'AWAITING_QC' | 'QC_PASSED'): Promise<BePieceStepBundle[]> {
  return getAllPages<BePieceStepBundle>('/piece-step-bundles', { status });
}

/** 1 dòng qc_reviews nhánh công đoạn VTTP (pieceStepBundleId != null) - mirror
 *  BeProductionBatchQcReview, dùng cho khối "Các đợt đã gửi" (Lỗi của từng đợt). */
export interface BePieceStepBundleQcReview {
  id: string;
  pieceStepBundleId: string | null;
  failedQty: number;
  /** KCS ghi thiếu (P1). Optional: BE cũ chưa trả. */
  shortQty?: number;
  reviewedAt: string;
  reviewedById: string;
}

/** Fetch hết rồi lọc client theo pieceStepBundleId != null - cùng idiom
 *  getQcReviewsForProductionBatches() ở trên, danh sách chưa lớn. */
export async function getQcReviewsForPieceStepBundles(): Promise<BePieceStepBundleQcReview[]> {
  const list = await getAllPages<BePieceStepBundleQcReview>('/qc-reviews');
  return list.filter((r) => r.pieceStepBundleId != null);
}

export async function reviewPieceStepQc(
  pieceStepBundleId: string,
  data: { failedQty: number; shortQty?: number; reason?: string; defectReasonId?: string; photoUrl?: string },
): Promise<void> {
  await http.post(`/piece-step-bundles/${pieceStepBundleId}/qc-review`, data);
}

export interface BeProductionBatchPlanItem {
  pieceId: string;
  pieceCode: string;
  pieceName: string;
  plannedQty: number;
  /** BomPiece.qtyPerUnit - số mảnh này cho 1 BỘ SKU (plannedQty = qtyPerUnit × plan.quantity). BE cũ chưa trả → undefined;
   *  khi đó FE tự suy bằng qtyPerUnitOf() (sanxuat/syncSummary.ts). Thêm 17/11/2026. */
  qtyPerUnit?: number;
  awaitingQcQty: number;
  passedQty: number;
  /** KCS chấm lỗi cộng dồn (bất biến) của các đợt đã chấm; passedQty đã trừ lỗi. BE cũ chưa trả thì coi 0. Thêm 18/11/2026. */
  failedQty?: number;
  /** KCS ghi thiếu cộng dồn (P1) = Σ thiếu lô QC_DONE + Σ thiếu mọi công đoạn của pat; passedQty đã trừ thiếu. BE cũ chưa trả thì coi 0. */
  shortQty?: number;
  /** Đã "Lưu đợt" nhưng CHƯA gửi KCS (lô OPEN) - 2026-10-16. Đã báo = openQty + awaitingQcQty + passedQty. */
  openQty?: number;
  /** Chỉ có giá trị cho stage=PHOI khi mảnh có định mức PieceMaterialYield (vd chân nhôm) - tồn
   *  nguyên liệu thô (vd thanh nhôm) hiện có tại kho, để cảnh báo "còn X cây chưa cắt hết"
   *  (chỉ hiển thị, không chặn - quyết định nghiệp vụ 2026-08-22). Null cho mọi trường hợp khác. */
  rawMaterialOnHand: number | null;
  /** PieceMaterialYield.processSteps (2026-09-04) - ĐÃ chuẩn hoá thứ tự nghiệp vụ ở BE. Mảng rỗng
   *  cho stage khác PHOI, hoặc mảnh chưa khai công đoạn nào (giữ nguyên luồng báo thẳng cũ). */
  processSteps: ProcessStep[];
  /** Rỗng khi processSteps rỗng - xem BePieceStepProgress. */
  stepProgress: BePieceStepProgress[];
  /** PieceMaterialYield.qtyPerPiece - chỉ để hiện phụ chú "= N miếng" đối chiếu, KHÔNG dùng để
   *  tính required/done (đơn vị báo cáo luôn là MẢNH). Null khi mảnh không có PieceMaterialYield. */
  qtyPerPiece: number | null;
}

/** Vật tư thành phẩm không gắn mảnh (vd chân nhôm) - chỉ có ở stage PHOI, xem ProductionBatchesService. */
export interface BeProductionBatchMaterialYieldItem {
  materialId: string;
  materialCode: string;
  materialName: string;
  materialSpec: string | null;
  lastUpdatedAt: string | null;
  plannedQty: number;
  awaitingQcQty: number;
  passedQty: number;
}

export interface BeProductionBatchPlan {
  poNumber: string;
  salesOrderCode: string | null;
  productName: string;
  quantity: number;
  items: BeProductionBatchPlanItem[];
  materialYieldItems?: BeProductionBatchMaterialYieldItem[];
}

/** "Còn phải báo bao nhiêu" theo mảnh cho đúng PO+stage — xem ProductionBatchesService.getBatchPlan()
 *  (BE) tại sao cần đủ cả productionOrderId lẫn stage (Piece không có cột stage). */
export async function getProductionBatchPlan(
  productionOrderId: string,
  stage: ProductionBatchStage,
): Promise<BeProductionBatchPlan> {
  return http.get<BeProductionBatchPlan>(
    `/production-orders/${productionOrderId}/production-batch-plan?stage=${stage}`,
  );
}

/** Gộp nhiều ProductionOrder 1 lần, CÙNG stage — "Bảng thống kê" (ThongKePagePlan.tsx) cần tiến
 *  độ Hàn/Sơn cho nhiều SKU cùng lúc (1 lệnh gọi cho HAN, 1 cho SON, thay vì 2×N). Trả về map
 *  orderId -> kế hoạch (order không có trong danh sách trả về sẽ không có key). */
export async function getProductionBatchPlanBatch(
  productionOrderIds: string[],
  stage: ProductionBatchStage,
): Promise<Record<string, BeProductionBatchPlan>> {
  if (productionOrderIds.length === 0) return {};
  return http.get<Record<string, BeProductionBatchPlan>>(
    `/production-orders/production-batch-plan/batch?ids=${encodeURIComponent(productionOrderIds.join(','))}&stage=${stage}`,
  );
}

export async function reportProductionBatch(
  productionOrderId: string,
  data: { stage: ProductionBatchStage; pieceId: string; reportedQty: number },
): Promise<void> {
  await http.post(
    `/production-orders/${productionOrderId}/production-batches`,
    data,
    withIdempotencyKey(),
  );
}

/** "Lưu đợt" (Phôi/Hàn/Sơn, 2026-09-09 mở rộng - ban đầu 2026-09-08 CHỈ VTTP ChotPanel dùng) -
 *  tích luỹ vào 1 ProductionBatch đang OPEN, mirror recordCutBatch() bên Sắt. */
// 2026-09-11 (QA audit C2, ĐÍNH CHÍNH sau khi đọc lại BE): phát hiện gốc đề xuất thêm
// withIdempotencyKey() ở cả 2 hàm dưới - ĐÃ THỬ rồi REVERT vì BE tự ghi rõ đây là quyết định thiết
// kế CÓ CHỦ Ý, không phải lỗ hổng: `recordProductionBatch()` là hành động CỘNG DỒN, BE comment "KHÔNG
// cần Idempotency-Key dedup như create() - double-submit chỉ gây cộng dư số lượng (dễ nhận ra + tự
// sửa lại)... FE tự khoá nút lúc đang gửi (busy state)". `finishProductionBatch()` tự bảo vệ bằng
// kiểm tra `status !== OPEN` (ConflictException) - double-click chỉ nhận lỗi 409 vô hại, không tạo
// dữ liệu sai. Thêm Idempotency-Key ở FE cũng vô nghĩa vì BE không đọc header này cho 2 route này.
export async function recordProductionBatch(
  productionOrderId: string,
  data: { stage: ProductionBatchStage; pieceId: string; qty: number },
  /** Giữ qua các lần bấm lại khi mất phản hồi (useRetrySafeKey) - BE không cộng 2 lần (2026-10-12). */
  idempotencyKey?: string,
  opts?: ManualEntryOpts,
): Promise<{ overPlanWarning?: string | null }> {
  // overPlanWarning: báo vượt nhu cầu (không chặn) - màn gọi hiện cảnh báo sau khi đã lưu
  return http.post<{ overPlanWarning?: string | null }>(
    manualPath(opts, `/production-orders/${productionOrderId}/production-batches/record`),
    withWorker(data, opts),
    idempotencyKey ? { headers: { 'Idempotency-Key': idempotencyKey } } : undefined,
  )
}

/** "Gửi KCS" ChotPanel - đóng ProductionBatch đang OPEN, chuyển AWAITING_QC (mirror finishCutBundle()). */
export async function finishProductionBatch(productionBatchId: string, opts?: ManualEntryOpts): Promise<void> {
  await http.post(manualPath(opts, `/production-batches/${productionBatchId}/finish`), {})
}

/** Phôi báo "vừa {step} xong N mảnh" cho vật tư thành phẩm có PieceMaterialYield.processSteps -
 *  trước khi chốt lô thật qua reportProductionBatch() để gửi KCS (xem VatTuTpDetail.tsx). */
export async function recordPieceStepBatch(
  productionOrderId: string,
  data: { stage: ProductionBatchStage; pieceId: string; step: ProcessStep; qty: number },
  opts?: ManualEntryOpts,
): Promise<void> {
  await http.post(
    manualPath(opts, `/production-orders/${productionOrderId}/piece-step-batches`),
    withWorker(data, opts),
    withIdempotencyKey(),
  );
}
