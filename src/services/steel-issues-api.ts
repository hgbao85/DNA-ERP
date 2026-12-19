/**
 * Adapter XUẤT SẮT CHO PHÔI + QC (KCS) nhánh Phôi: FE ⇄ BE thật (module `steel-issues`/
 * `qc-reviews`, chốt 2026-08-12 — M3 "Xuất sắt Phôi", trước đó bị hoãn). Thay `phoi-sat.service.ts`
 * (mock, key theo `lineId` giả tự sinh ở seed — không liên quan gì đến BE thật).
 *
 * B4 Đợt 3d (2026-08-19, changelog 2026-08-18-xuat-sat-po-pi-vat-tu.md mục 2) - gộp theo CẢ PI
 * thay vì theo (production_order, piece): 1 PI có thể có nhiều SKU/PO, phần mềm đề xuất mua/cắt
 * sắt vốn đã tính gộp ở cấp PI, và Phôi tự phân bổ vật lý theo mảnh nào khi cắt thật. Kho trung
 * tâm (XuatSatPage) giờ key theo `productionInvoiceId` (không phải productionOrderId/pieceId
 * nữa) — resolve qua `ProductionOrderInfo.productionInvoiceId` (production-invoice-item.ts).
 *
 * Tổ Phôi (XacNhanSanLuongPage, PHOI_STAFF) / KCS (KcsPhoiPage, KCS_STAFF): CHỈ có
 * STEEL_ISSUE:VIEW(+UPDATE/QC_REVIEW) — KHÔNG có SKU:VIEW/PRODUCTION_ORDER:VIEW nên không tự
 * resolve productionInvoiceId được. Dùng getSteelIssuesByStatus() gọi thẳng GET /steel-issues?status=
 * (flat, không cần biết PI nào) — endpoint riêng cho đúng trường hợp này, xem
 * ListSteelIssuesQueryDto (BE). productionInvoiceId/piCode đã có sẵn trong chính response.
 *
 * Khác weaving-issues/material-issues: KHÔNG ghi StockLedger (CuttingProposalsService.approve() đã
 * trừ tồn 1 lần lúc duyệt phương án cắt) — xem comment đầu SteelIssuesService (BE).
 */
import { http } from './core/http';
import { getAllPages } from './core/getAllPages';
import type { ProcessStep } from '../types/sku';

export type SteelIssueStatus = 'ISSUED' | 'RECEIVED' | 'IN_PROCESS' | 'AWAITING_QC' | 'QC_PASSED';

/** Vòng đời 1 đợt cắt (2026-09-05) - từ nay là ĐƠN VỊ MANG TRẠNG THÁI của công đoạn Phôi, xem
 *  BeCutBundle. Trước đây trạng thái nằm ở cả lô nhận (SteelIssue.status) - đổi vì sắt giao BÙ
 *  sau khi lô cũ đã gửi KCS không cắt tiếp được (không có đường quay lại RECEIVED). */
export type CutBundleStatus = 'CUTTING' | 'AWAITING_QC' | 'QC_PASSED';

export interface BeCutPatternSegment {
  segmentSpecId: string;
  cutLengthMm: number;
  /** TỔNG số đoạn cỡ này trong đợt - KHÔNG phải "trên mỗi cây" (đổi tên từ countPerBar,
   *  2026-08-22). Phôi khai số THỰC cắt được. */
  qty: number;
}

export interface BeStepBundleSegment {
  segmentSpecId: string;
  cutLengthMm: number;
  qty: number;
}

/**
 * "Đợt gửi KCS" cho 1 CÔNG ĐOẠN PHỤ (Uốn/Dập/Đục lỗ/Tán/Tóp đầu/Xẻ) của 1 LOẠI SẮT trong 1 PI
 * (2026-09-07, đổi scope lần 2 theo quản lý - Phôi làm các công đoạn SONG SONG, không
 * cần biết đúng đợt cắt nào ra đoạn đó - KHÔNG còn `cutBundleId`, scope theo PI + vật tư mirror
 * `BeStepBatch`/getStepProgress()).
 */
export interface BeStepBundle {
  id: string;
  productionInvoiceId: string;
  materialId: string;
  materialCode: string;
  materialName: string;
  step: ProcessStep;
  status: 'AWAITING_QC' | 'QC_PASSED';
  submittedAt: string;
  submittedById: string;
  /** SKU (ProductionOrder.id) của đợt gửi KCS này (2026-09-21). null = đợt CŨ chưa gắn SKU. */
  productionOrderId: string | null;
  segments: BeStepBundleSegment[];
}

/**
 * 1 đợt cắt Phôi đã báo (append-only - mỗi lần "Nhập đợt cắt" tạo 1 dòng mới). Từ 2026-09-05 đây
 * là ĐƠN VỊ MANG TRẠNG THÁI của công đoạn Phôi (`status`) - mỗi đợt tự đi
 * CUTTING → AWAITING_QC → QC_PASSED, KCS duyệt theo từng đợt (không còn chờ cắt hết cả lô nhận).
 */
export interface BeCutBundle {
  id: string;
  /** Lô nhận (SteelIssue) đợt này ghi vào - lô chỉ còn ISSUED/RECEIVED (việc của kho) từ khi
   *  trạng thái hạ xuống cấp đợt cắt. */
  steelIssueId: string;
  /** Kiểu cắt gợi ý mà đợt này bám theo - THUẦN THAM CHIẾU/audit, không dùng để suy ra đoạn. */
  proposalPatternId: string | null;
  isOffPlan: boolean;
  /** Luôn 0 với đợt tạo từ 2026-09-05 (bỏ ô nhập "số cây đã dùng") - chỉ còn ý nghĩa với dữ liệu CŨ. */
  barCount: number;
  /** Luôn 0 với đợt tạo từ 2026-09-05 (bỏ ô nhập "mẩu nguyên"). */
  mauNguyenMm: number;
  /** Luôn 0 với đợt tạo từ 2026-09-05 (không còn cân bằng vật chất để suy ra phế liệu). */
  scrapMm: number;
  status: CutBundleStatus;
  /** LỊCH SỬ/THAM KHẢO - từ 2026-09-07 không còn dùng để chặn "Báo cắt xong" nữa. Luôn có CAT
   *  ngay khi tạo. */
  completedSteps: ProcessStep[];
  /** Công đoạn bắt buộc theo định mức của loại sắt này - dùng để biết cần hiện bảng tổng gửi KCS
   *  cho công đoạn phụ nào (xem getStepProgress()/BeStepBundle - scope PI+vật tư, KHÔNG còn gắn
   *  với đúng đợt cắt này nữa, đổi 2026-09-07 lần 2). */
  requiredSteps: ProcessStep[];
  completedAt: string | null;
  /** SKU (ProductionOrder.id) đợt cắt này làm cho (2026-09-21). null = đợt CŨ chưa gắn SKU. */
  productionOrderId: string | null;
  createdAt: string;
  segments: BeCutPatternSegment[];
  /** Những người đã báo số vào đợt (sổ ghi từng lần báo, 2026-10-12). Rỗng với đợt cũ. */
  reportedByNames?: string[];
}

export interface BeSteelIssue {
  id: string;
  productionInvoiceId: string;
  /** Mã PI (ProductionInvoice.code) - luôn có, kể cả PI gộp không gắn 1 đơn Sales cụ thể nào. */
  piCode: string;
  /** Mã đơn hàng Sales gốc - null cho PI gộp (isMerged). */
  salesOrderCode: string | null;
  materialId: string;
  materialCode: string;
  materialName: string;
  barLengthMm: number;
  barCount: number;
  status: SteelIssueStatus;
  actualBarCount: number | null;
  /** Số cây Phôi đếm thực nhận (2026-10-12) - null = chưa nhận / nhận trước khi có cột này. */
  receivedBarCount?: number | null;
  receivedAt?: string | null;
  receivedByName?: string | null;
  issuedAt: string;
  issuedById: string;
  completedAt: string | null;
  reworkOfId: string | null;
  /** Công đoạn đã đánh dấu xong (luôn có CAT sau khi báo cắt xong). */
  completedSteps: ProcessStep[];
  /** Hợp (union) công đoạn của MỌI mảnh dùng loại sắt này trong cả PI (+ CAT mặc định) — phải
   *  xong hết mới vào chờ KCS (hệ thống không biết trước cây sắt về mảnh nào). */
  requiredSteps: ProcessStep[];
  bundles?: BeCutBundle[];
}

export interface BeSteelIssuePlanItem {
  materialId: string;
  materialCode: string;
  materialName: string;
  /** Σ cây cần mua/cắt theo phương án cắt sắt đã duyệt (CuttingProposalLine.totalBars, cộng dồn
   *  mọi phương án còn phủ vật tư này trong cả PI) — đơn vị "cây", khớp với số Mua hàng đã mua. 0
   *  nếu vật tư chỉ còn lịch sử đã xuất (phương án phủ nó đã bị tính lại). */
  requiredBars: number;
  /** Chiều dài cây (mm) mà phương án cắt đã chốt dùng chung cho vật tư này trong PI — null nếu
   *  không còn phương án nào hiệu lực. */
  bestStockLengthMm: number | null;
  /** Σ cây đã xuất (đợt gốc, không tính rework) cho loại sắt này trong cả PI. */
  issuedBarCount: number;
  /** Còn được xuất theo giữ chỗ (B4 Đợt 3c) — null = phương án duyệt trước mốc đảo cơ chế trừ
   *  tồn (không giữ chỗ) hoặc chưa có phương án cắt nào đã duyệt, KHÔNG phải "không được xuất". */
  remainingToIssue: number | null;
  /** Rà soát 19/12/2026: số cây đang trên phiếu XK chờ ký - BE đã trừ khỏi remainingToIssue. BE cũ chưa trả -> undefined. */
  pendingSlipBars?: number;
  /** Tồn vật lý thật trong kho lúc xem màn hình — null nếu vật tư chưa gán Kho. */
  physicalStockQty: number | null;
  /** CS2 (20/11/2026): số cây theo TỪNG chiều dài cây của phương án — cây lẻ có sẵn ở kho Phôi (dùng trước) và cây chiều
   *  dài mua (= bestStockLengthMm). Tăng dần theo chiều dài; phương án 1 chiều dài thì 1 phần tử. Máy chủ chặn xuất quá số
   *  cây từng chiều dài khi có hơn 1 chiều dài. */
  lengths?: Array<{
    lengthMm: number;
    requiredBars: number;
    issuedBars: number;
    /** Rà soát 19/12/2026: cây chiều dài này đang trên phiếu XK chờ ký. */
    pendingBars?: number;
    physicalStockQty: number | null;
  }>;
  /** 01/12/2026: tồn kho Phôi ở các chiều dài KHÁC phương án (qty > 0, tăng dần). Chỉ để thủ kho biết; không dùng cho lệnh này.
   *  BE cũ không có = bỏ qua. */
  otherStock?: Array<{ lengthMm: number; qty: number }>;
}

function unwrap<T>(res: T[] | { data: T[] }): T[] {
  return Array.isArray(res) ? res : res.data;
}

// ── Kho trung tâm (WAREHOUSE_STAFF) — master-detail theo PI ────────────────────

/** BE tự trả mảng rỗng (200) khi PI chưa có ProductionOrder nào (chưa được Sếp duyệt) —
 *  không có case lỗi nghiệp vụ nào cần nuốt ở đây, lỗi thật (network/500/403...) phải throw
 *  ra ngoài như mọi hàm khác trong file này để FE hiển thị được. */
export async function getSteelIssuePlan(productionInvoiceId: string): Promise<BeSteelIssuePlanItem[]> {
  return http.get<BeSteelIssuePlanItem[]>(
    `/production-invoices/${productionInvoiceId}/steel-issue-plan`,
  );
}

/** Lịch sử các đợt kho đã xuất cho 1 PI (mọi trạng thái) — dùng cho detail view của kho. */
export async function getSteelIssuesForInvoice(productionInvoiceId: string): Promise<BeSteelIssue[]> {
  return getAllPages<BeSteelIssue>(`/production-invoices/${productionInvoiceId}/steel-issues`);
}

/** Gộp nhiều PI 1 lần — "Bảng thống kê" (ThongKePagePlan.tsx) cần tiến độ Phôi cho nhiều SKU
 *  cùng lúc, nhiều SKU có thể chung 1 PI (đợt gộp). Trả về map piId -> danh sách đợt xuất (PI
 *  không có trong danh sách trả về key rỗng []). */
export async function getSteelIssuesForInvoiceBatch(
  productionInvoiceIds: string[],
): Promise<Record<string, BeSteelIssue[]>> {
  if (productionInvoiceIds.length === 0) return {};
  return http.get<Record<string, BeSteelIssue[]>>(
    `/production-invoices/steel-issues/batch?ids=${encodeURIComponent(productionInvoiceIds.join(','))}`,
  );
}

// Xuất sắt từng dòng (POST /production-invoices/:id/steel-issues) đã gỡ ở Đợt 6 - xuất qua phiếu XK, xem issue-slips-api.ts.

// ── Tổ Phôi (PHOI_STAFF) / KCS (KCS_STAFF) — flat, không cần biết PO trước ─────

/**
 * Xem ListSteelIssuesQueryDto tại sao endpoint này tồn tại riêng (permission Phôi/KCS không đủ
 * để tự resolve productionOrderId). Bỏ trống `status` để lấy mọi trạng thái.
 *
 * `activeOnly` (2026-08-31): chỉ trả PI có ÍT NHẤT 1 SKU đang ProductionOrder.floorStage=ACTIVE
 * (QLSX đã bấm "Bắt đầu" ở Bảng thống kê) - dùng riêng cho LenhSanXuatPhoi.tsx, KHÔNG truyền ở
 * "Xác nhận nhận sắt"/KcsPhoiPage (2 nơi đó vẫn cần thấy mọi PI như cũ, không phụ thuộc floorStage).
 */
export async function getSteelIssuesByStatus(
  status?: SteelIssueStatus,
  activeOnly?: boolean,
): Promise<BeSteelIssue[]> {
  // PH1 rà soát 18/11: đọc HẾT các trang - trước đây chỉ trang 1 (100 lô mới nhất), màn KCS lọc bỏ mọi đợt cắt có lô ngoài
  // 100 lô đó -> đợt chờ KCS của lệnh cũ biến mất, Phôi kẹt. Cùng lỗi ở Hướng dẫn cắt / Lệnh SX Phôi.
  return getAllPages<BeSteelIssue>('/steel-issues', {
    status,
    activeOnly: activeOnly ? 'true' : undefined,
  });
}

export async function getSteelIssue(id: string): Promise<BeSteelIssue> {
  return http.get<BeSteelIssue>(`/steel-issues/${id}`);
}

/** Mọi đợt cắt (bundle) đã báo cho 1 SteelIssue - dùng để hiện "Lịch sử đợt đã nhập". */
export async function getCutBundles(steelIssueId: string): Promise<BeCutBundle[]> {
  const res = await http.get<BeCutBundle[] | { data: BeCutBundle[] }>(
    `/steel-issues/${steelIssueId}/bundles`,
  );
  return unwrap(res);
}

/**
 * Mọi đợt cắt của 1 PI (2026-09-05) - nguồn dữ liệu chính cho màn Phôi sau khi GỘP hiển thị theo
 * loại sắt (1 loại sắt chỉ còn 1 mục dù kho giao nhiều lần, bên trong liệt kê các đợt cắt). Bỏ
 * trống `productionInvoiceId` để KCS lấy MỌI đợt đang chờ duyệt qua `status`.
 */
export async function getAllCutBundles(
  productionInvoiceId?: string,
  status?: CutBundleStatus,
): Promise<BeCutBundle[]> {
  const params = new URLSearchParams();
  if (productionInvoiceId) params.set('productionInvoiceId', productionInvoiceId);
  if (status) params.set('status', status);
  const qs = params.toString();
  const res = await http.get<BeCutBundle[] | { data: BeCutBundle[] }>(
    `/cut-bundles${qs ? `?${qs}` : ''}`,
  );
  return unwrap(res);
}

/** Gán SKU cho đợt cắt CŨ chưa có SKU (PI nhiều SKU) - chỉ gán được 1 lần (2026-09-21). */
export async function assignCutBundleOrder(bundleId: string, productionOrderId: string): Promise<BeCutBundle> {
  return http.post<BeCutBundle>(`/cut-bundles/${bundleId}/assign-order`, { productionOrderId });
}

/** ADMIN sửa SKU của đợt cắt ĐÃ gắn nhầm (2026-09-21) - ghi audit log ở backend. */
export async function reassignCutBundleOrder(bundleId: string, productionOrderId: string): Promise<BeCutBundle> {
  return http.post<BeCutBundle>(`/cut-bundles/${bundleId}/reassign-order`, { productionOrderId });
}

/** ADMIN sửa SKU của đợt công đoạn phụ ĐÃ gắn nhầm (2026-09-21) - ghi audit log ở backend. */
export async function reassignStepBundleOrder(stepBundleId: string, productionOrderId: string): Promise<BeStepBundle> {
  return http.post<BeStepBundle>(`/step-bundles/${stepBundleId}/reassign-order`, { productionOrderId });
}

/** Gán SKU cho đợt công đoạn phụ CŨ chưa có SKU (PI nhiều SKU) - chỉ gán được 1 lần (2026-09-21). */
export async function assignStepBundleOrder(stepBundleId: string, productionOrderId: string): Promise<BeStepBundle> {
  return http.post<BeStepBundle>(`/step-bundles/${stepBundleId}/assign-order`, { productionOrderId });
}

/** "Báo cắt xong" cho ĐÚNG đợt cắt này - các đợt khác của cùng lô vẫn cắt tiếp bình thường. */
export async function finishCutBundle(bundleId: string): Promise<BeCutBundle> {
  return http.post<BeCutBundle>(`/cut-bundles/${bundleId}/finish`, {});
}

/** Xác nhận đã nhận (2026-10-12): `receivedBarCount` = số cây người nhận ĐẾM được (bỏ trống = đúng số
 *  kho xuất). Lệch thì BE báo kho + QLSX, không chặn. */
export async function receiveSteelIssue(id: string, receivedBarCount?: number): Promise<void> {
  await http.post(`/steel-issues/${id}/receive`, receivedBarCount != null ? { receivedBarCount } : {});
}

/** Header Idempotency-Key do màn gọi giữ qua các lần bấm lại (useRetrySafeKey) - KHÁC withIdempotencyKey()
 *  luôn sinh khoá mới mỗi lần gọi (không chống được bấm lại sau khi mất phản hồi). */
const keyHeader = (idempotencyKey?: string) =>
  idempotencyKey ? { headers: { 'Idempotency-Key': idempotencyKey } } : undefined

/** 1 dòng nhập đợt cắt - segments phải khớp cỡ trong định mức của PI (BE chặn cỡ lạ). Không còn
 *  bắt buộc barCount/mauNguyenMm từ 2026-09-05 (bỏ 2 ô nhập theo yêu cầu nghiệp vụ - 1 loại sắt
 *  giờ gộp nhiều lần kho giao, tách cây theo từng đợt cắt là tuỳ tiện). */
export interface RecordCutBatchInput {
  /** SKU (ProductionOrder.id) đợt cắt này làm ra đoạn cho - BẮT BUỘC (2026-09-21): 1 đợt = 1 SKU. */
  productionOrderId: string;
  segments: { segmentSpecId: string; qty: number }[];
  /** Kiểu cắt gợi ý đợt này bám theo - THUẦN THAM CHIẾU, tuỳ chọn. */
  proposalPatternId?: string;
}

/** Nhập 1 đợt cắt (cộng dồn, KHÔNG đổi trạng thái SteelIssue). Thay `completeCutting` cũ
 *  (2026-08-22) - route đó vừa nhận số liệu (chép từ pattern) vừa chuyển sang chờ KCS trong cùng
 *  1 lần bấm; giờ tách hẳn 2 việc, xem finishCutting(). */
export async function recordCutBatch(
  id: string,
  data: RecordCutBatchInput,
  idempotencyKey?: string,
): Promise<BeCutBundle> {
  return http.post<BeCutBundle>(`/steel-issues/${id}/cut-batches`, data, keyHeader(idempotencyKey));
}

export interface BePhoiProgressSegment {
  segmentSpecId: string;
  cutLengthMm: number;
  /** Cần theo định mức (đoạn), cộng dồn mọi mảnh/SKU dùng cỡ này trong cả PI. */
  required: number;
  /** Đã báo cắt (đoạn) - Σ tất cả các đợt recordCutBatch. BẤT BIẾN theo lỗi KCS - đây là việc ĐÃ
   *  XẢY RA rồi, không rút lại được (2026-08-24, sửa lỗi ERP: trước trừ thẳng lỗi vào đây làm mâu
   *  thuẫn với "Lịch sử đợt đã nhập").
   *  P1 (18/11/2026): ở API NÀY done = đã báo - thiếu (KCS ghi thiếu thì đoạn đó coi như chưa làm; vẫn GỒM lỗi).
   *  Ở floor/review và floor/scan, done = đã tính = thô - lỗi - thiếu. 2 nghĩa khác nhau, đừng lẫn. */
  done: number;
  /** Σ đoạn KCS đã chấm KHÔNG ĐẠT, CỘNG DỒN LỊCH SỬ (2026-09-07 lần 2 - không tự giảm, bỏ hẳn cơ
   *  chế report-done/recheck). "Còn lại" tự tính = required - (done - failed), KHÔNG lấy thẳng từ
   *  BE - tự đúng khi Phôi làm thêm rồi gửi KCS như đợt mới (done tăng), KHÔNG cần "failed" giảm. */
  failed: number;
  /** Số cần theo định mức chưa cộng phần cắt bù (P1). Optional: BE cũ chưa trả. */
  baseRequired?: number;
  /** Số phải cắt thêm vì KCS chấm "Bỏ, cắt lại" (P1). `required` = baseRequired + extraNeed. */
  extraNeed?: number;
  /** Σ KCS ghi thiếu (P1): đã trừ khỏi `done`, không tính lỗi, không cần làm bù. */
  shortQty?: number;
  /** Σ số bỏ (cắt lại) - công đoạn phụ: số bỏ ở chính công đoạn đó (P1). */
  scrapQty?: number;
  /** Số công nhân đã báo, số thô (P1). */
  reportedQty?: number;
  /** Báo thêm được tối đa lúc này (P1) = max(0, min(còn cần, còn đoạn thực có)); Cắt = max(0, còn cần). */
  maxNow?: number;
  /** Số đoạn thực có chưa dùng ở công đoạn phụ (P1); null với Cắt. */
  physicalLeft?: number | null;
  /** Phần của `done` CHƯA chấm (đợt cắt CUTTING / dòng công đoạn phụ chưa vào đợt) - 2026-10-16. */
  openQty?: number;
  /** Phần của `done` đã gửi KCS, đang chờ chấm - 2026-10-16. */
  awaitingQcQty?: number;
  /** Tách theo SKU (2026-09-21) - Σ các phần tử = required/done/failed ở trên. productionOrderId null =
   *  đợt cắt CŨ chưa gắn SKU ("Chưa phân SKU", required luôn 0). */
  byOrder: BePhoiProgressOrderSegment[];
}

export interface BePhoiProgressOrderSegment {
  productionOrderId: string | null;
  required: number;
  done: number;
  failed: number;
  baseRequired?: number;
  extraNeed?: number;
  shortQty?: number;
  scrapQty?: number;
  reportedQty?: number;
  maxNow?: number;
  physicalLeft?: number | null;
  openQty?: number;
  awaitingQcQty?: number;
}

/** Sắt vào - đoạn ra của 1 loại sắt cả PI (mm): đoạn đã báo vượt sắt đã nhận bao nhiêu. Dùng chung cho
 *  phoi-progress và floor/review (gộp 2 kiểu cũ, P1). Trường từ `remainingSegments` trở xuống là mới: BE cũ chưa trả. */
export interface BeSteelBalance {
  receivedBarCount: number;
  usableMm: number;
  reportedMm: number;
  overMm: number;
  /** Số đoạn còn phải cắt (P1). */
  remainingSegments?: number;
  /** Trong đó số đoạn phải cắt lại vì KCS chấm "Bỏ" (P1). */
  recutSegments?: number;
  /** Chiều dài còn cần cắt (mm) (P1). */
  remainingNeedMm?: number;
  /** Sắt đã nhận còn dư = max(0, usableMm - reportedMm) (P1). */
  leftoverReceivedMm?: number;
  /** Sắt còn xuất được theo giữ chỗ (mm); null = không rõ chiều dài cây (P1). */
  issuableMm?: number | null;
  /** Thiếu sắt (mm) = max(0, remainingNeedMm - leftoverReceivedMm - (issuableMm ?? 0)) (P1). */
  shortMm?: number;
}

/** Tiến độ cắt theo (loại sắt -> cỡ đoạn) cho cả 1 PI - nguồn dữ liệu bảng "Cần / Đã cắt / Còn
 *  lại". Cố ý KHÔNG bóc theo SKU (nghiệp vụ chốt 2026-08-21: Phôi không cần biết đoạn thuộc SKU
 *  nào, cắt đủ tổng theo định mức là xong). */
export interface BePhoiProgressItem {
  materialId: string;
  materialCode: string;
  materialName: string;
  issuedBarCount: number;
  segments: BePhoiProgressSegment[];
  /** Các công đoạn phụ SAU Cắt (Uốn/Dập/...) của loại sắt này - CHỈ có ở getPhoiProgressBatch (2026-09-21). */
  steps?: { step: ProcessStep; segments: BePhoiProgressSegment[] }[];
  /** Đối chiếu sắt vào - đoạn ra cả PI (2026-10-12). overMm > 0 = đoạn đã báo vượt sắt đã nhận (chỉ
   *  cảnh báo - có thể do cắt bù bằng sắt thừa dưới xưởng). null = chưa nhận đợt nào. */
  steelBalance?: BeSteelBalance | null;
}

export async function getPhoiProgress(productionInvoiceId: string): Promise<BePhoiProgressItem[]> {
  return http.get<BePhoiProgressItem[]>(`/production-invoices/${productionInvoiceId}/phoi-progress`);
}

/** Tiến độ 1 công đoạn chi tiết SAU Cắt (Uốn/Dập/...) - cùng khuôn dạng "Cần/Đã.../Còn lại" như
 *  getPhoiProgress, khác nguồn `done` (StepBatchSegment thay vì CutPatternSegment). Không gọi với
 *  step=CAT (dùng getPhoiProgress). */
export async function getStepProgress(productionInvoiceId: string, step: ProcessStep): Promise<BePhoiProgressItem[]> {
  return http.get<BePhoiProgressItem[]>(`/production-invoices/${productionInvoiceId}/step-progress/${step}`);
}

/** 1 dòng nhập đợt gia công cho công đoạn chi tiết SAU Cắt - mirror RecordCutBatchInput nhưng
 *  không có barCount/mauNguyenMm (bước này không tác động lên cây sắt). BE chặn vượt TỔNG đã cắt
 *  CẢ PI cho loại sắt này (2026-09-07 lần 2 - đổi scope từ CutBundle sang PI+vật tư, Phôi làm các
 *  công đoạn song song không cần biết đúng đợt cắt nào). */
export interface RecordStepBatchInput {
  materialId: string
  step: ProcessStep
  /** SKU (ProductionOrder.id) đợt gia công này làm cho - BẮT BUỘC (2026-09-21): 1 đợt = 1 SKU. */
  productionOrderId: string
  segments: { segmentSpecId: string; qty: number }[]
}

export interface BeStepBatch {
  id: string
  step: ProcessStep
  segments: { segmentSpecId: string; cutLengthMm: number; qty: number }[]
}

/** Nhập 1 đợt "đã gia công" cho công đoạn chi tiết CỦA CẢ PI + loại sắt (cộng dồn, KHÔNG tự gửi
 *  KCS - xem submitStepBundle() để gửi). Route `/production-invoices/:id/step-batches`
 *  (2026-09-07 lần 2, đổi từ `/cut-bundles/:id/step-batches`). */
export async function recordStepBatch(
  productionInvoiceId: string,
  data: RecordStepBatchInput,
  idempotencyKey?: string,
): Promise<BeStepBatch> {
  return http.post<BeStepBatch>(
    `/production-invoices/${productionInvoiceId}/step-batches`,
    data,
    keyHeader(idempotencyKey),
  );
}

/** Gom mọi StepBatch CHƯA gửi (của 1 công đoạn phụ, CẢ PI + loại sắt) thành 1 "đợt gửi KCS" mới -
 *  mirror finishCutBundle() nhưng cho công đoạn phụ. Lỗi nếu chưa có gì mới để gửi. Route
 *  `/production-invoices/:id/step-bundles` (2026-09-07 lần 2). */
export async function submitStepBundle(
  productionInvoiceId: string,
  materialId: string,
  step: ProcessStep,
  productionOrderId: string,
): Promise<BeStepBundle> {
  return http.post<BeStepBundle>(`/production-invoices/${productionInvoiceId}/step-bundles`, {
    materialId,
    step,
    productionOrderId,
  });
}

/** Lịch sử mọi StepBundle của 1 PI (mọi loại sắt/công đoạn) - màn Phôi xem THUẦN, không thao tác
 *  được (2026-09-07 lần 2, mọi thao tác dồn về bảng tổng - xem getStepProgress()). */
export async function getStepBundlesForInvoice(productionInvoiceId: string): Promise<BeStepBundle[]> {
  return http.get<BeStepBundle[]>(`/production-invoices/${productionInvoiceId}/step-bundles`);
}

/** Flat, không cần productionInvoiceId - màn KCS lấy thẳng AWAITING_QC, cùng lý do
 *  getSteelIssuesByStatus()/getAllCutBundles() tồn tại riêng. */
export async function getAllStepBundles(status?: 'AWAITING_QC' | 'QC_PASSED'): Promise<BeStepBundle[]> {
  // PH1 rà soát 18/11: đọc HẾT các trang (trước chỉ 100 đợt gửi gần nhất - đợt chờ KCS cũ hơn biến mất).
  return getAllPages<BeStepBundle>('/step-bundles', { status });
}

/** Danh sách PO/SKU thuộc 1 PI - khối tham khảo cho màn Lệnh sản xuất Phôi, KHÔNG mang số liệu
 *  tiến độ (tiến độ chỉ có ở cấp PI × loại sắt, xem getPhoiProgress). */
export interface BePiOrderSummary {
  /** ProductionOrder.id - dùng để chọn SKU khi nhập đợt cắt và nối tiến độ Phôi theo SKU. */
  productionOrderId: string;
  /** Mã xưởng của SKU. */
  sku: string;
  poNumber: string;
  salesOrderCode: string | null;
  productName: string;
  quantity: number;
  /** Mốc kế hoạch Phôi (LenhSXPage "Sửa thời hạn", ProdItemStageType.FRAME_PHOI) của đúng SKU này -
   *  null nếu KHSX chưa từng đặt. Thêm 2026-09-12 để màn Lệnh sản xuất Phôi hiện được deadline. */
  phoiDeadline: string | null;
  /** Phần A – Đợt 3 (YC10): mốc "Bắt đầu Phôi" (PHOI_START) của SKU - null nếu chưa lưu. BE cũ thiếu field. */
  phoiStart?: string | null;
}

export async function getPiOrderSummary(productionInvoiceId: string): Promise<BePiOrderSummary[]> {
  return http.get<BePiOrderSummary[]>(`/production-invoices/${productionInvoiceId}/order-summary`);
}

// ── KCS (nhánh Phôi) ────────────────────────────────────────────────────────

/** 1 dòng lỗi theo cỡ đoạn (2026-08-24, vòng 2) - CHỈ 2 kết quả Đạt/Không đạt, không phân loại
 *  "sửa được" nữa. failedQty BẤT BIẾN (số KCS chấm lần đầu, không sửa sau khi tạo). "Lỗi" hiển
 *  thị ở bảng tổng (BePhoiProgressItem.segments[].failed) là Σ failedQty CỘNG DỒN LỊCH SỬ của mọi
 *  lần chấm (2026-09-07 lần 2, bỏ hẳn resolvedQty/phoiReportedAt/report-done+recheck - xem
 *  changelog "Bù đủ dồn về bảng tổng") - không tự giảm, Phôi bù bằng cách làm thêm rồi gửi KCS
 *  như 1 đợt HOÀN TOÀN MỚI, "Còn lại" tự đúng vì cộng thêm "Đã làm". */
export interface BeQcReviewSegment {
  segmentSpecId: string;
  cutLengthMm: number;
  /** Lỗi (P1: CHỈ lỗi, không gồm thiếu). Cắt: toàn bộ phải cắt lại; công đoạn phụ = scrapQty (bỏ, cắt lại) + phần làm lại. */
  failedQty: number;
  /** KCS ghi thiếu (P1): đã trừ, không tính lỗi, không cần làm bù. Optional: BE cũ chưa trả. */
  shortQty?: number;
  /** Trong failedQty, phần BỎ phải cắt lại (P1, công đoạn phụ). Phần còn lại là làm lại. Optional: BE cũ chưa trả. */
  scrapQty?: number;
}

/** Dòng kết quả chấm gửi lên (P1). */
export interface QcReviewSegmentInput {
  segmentSpecId: string;
  failedQty: number;
  shortQty?: number;
  scrapQty?: number;
}

/** Trả về sau khi chấm (P1): `notes` là câu cảnh báo (vd công đoạn sau đã báo nhiều hơn số đoạn cắt thực có). Luôn là mảng; BE cũ không trả thì coi []. */
export interface QcReviewResult {
  notes: string[];
}

/** KCS chấm 1 ĐỢT CẮT (2026-09-05) - thay route chấm cả lô cũ (FE gỡ hàm gọi 17/11; BE chặn khi lô đã chia đợt). */
export async function reviewCutBundleQc(
  cutBundleId: string,
  data: {
    segments: QcReviewSegmentInput[];
    reason?: string;
    defectReasonId?: string;
    photoUrl?: string;
  },
): Promise<QcReviewResult> {
  const res = await http.post<Partial<QcReviewResult> | null>(`/cut-bundles/${cutBundleId}/qc-review`, data);
  return { notes: res?.notes ?? [] };
}

/** KCS chấm 1 "đợt gửi KCS" công đoạn PHỤ (2026-09-07) - cùng khuôn tham số reviewCutBundleQc,
 *  CHỈ Đạt/Không đạt (không có "phế/sửa được" - mirror hành vi gốc của Sắt). */
export async function reviewStepBundleQc(
  stepBundleId: string,
  data: {
    segments: QcReviewSegmentInput[];
    reason?: string;
    defectReasonId?: string;
    photoUrl?: string;
  },
): Promise<QcReviewResult> {
  const res = await http.post<Partial<QcReviewResult> | null>(`/step-bundles/${stepBundleId}/qc-review`, data);
  return { notes: res?.notes ?? [] };
}

/** 1 dòng qc_reviews (nhánh Phôi - steelIssueId != null HOẶC stepBundleId != null) — dùng để
 *  dựng lại "đạt bao nhiêu / lỗi bao nhiêu" cho các đợt QC_PASSED (2026-09-07 lần 2: StepBundle
 *  review không còn kèm steelIssueId nữa, xem BeStepBundle). Fetch 1 lần, lọc client — danh sách
 *  chưa lớn, cùng idiom "fetch hết rồi lọc client" đã dùng ở resolveProductionOrderId(). */
export interface BeQcReview {
  id: string;
  steelIssueId: string | null;
  productionBatchId: string | null;
  /** Đợt cắt được chấm (2026-09-05) - null với review CŨ (chấm cả lô) hoặc nhánh Hàn/Sơn. */
  cutBundleId: string | null;
  /** Đợt gửi KCS công đoạn PHỤ được chấm (2026-09-07) - null với mọi nhánh khác. */
  stepBundleId: string | null;
  /** Đợt gửi KCS công đoạn VTTP được chấm (2026-09-07) - null với mọi nhánh khác. */
  pieceStepBundleId: string | null;
  /** Tổng dẫn xuất từ segments[] (nhánh Phôi) - nhánh Hàn/Sơn là số gốc, segments luôn rỗng. BẤT
   *  BIẾN mọi nhánh - số lịch sử cộng dồn (2026-09-08 lần 2, xem changelog "Bù đủ dồn về bảng
   *  tổng") - không còn scrapQty/resolvedQty/phoiReportedAt/phoiReportedQty ở đâu cả. */
  failedQty: number;
  /** Đợt gửi KCS vật tư không gắn mảnh (chân nhôm...) được chấm - null với mọi nhánh khác. */
  materialYieldStepBundleId?: string | null;
  /** KCS ghi thiếu (P1) - ghi riêng, không cộng vào failedQty. Optional: BE cũ chưa trả. */
  shortQty?: number;
  /** (Số bỏ chỉ có theo từng cỡ ở segments[].scrapQty; BE không trả tổng ở cấp phiếu.) */
  defectReasonId: string | null;
  defectReasonLabel: string | null;
  reason: string | null;
  photoUrl: string | null;
  reviewedAt: string;
  reviewedById: string;
  segments: BeQcReviewSegment[];
  /** Chỉ route chấm Cắt có thiếu mới có câu; mọi loại khác (và danh sách GET /qc-reviews) = []. BE cũ không trả. */
  notes?: string[];
}

/** Tải HẾT các trang (2026-10-09) - BE giới hạn limit tối đa 100 và sắp mới nhất trước; trước đây chỉ
 *  lấy trang 1 nên khi tổng số lượt chấm (mọi nhánh Phôi/Hàn/Sơn) vượt 100, lượt chấm cũ rơi mất và
 *  số "Lỗi" của các lô cũ ở "Xác nhận nhận sắt" thành 0 ("KCS: ĐẠT" sai). 16/11/2026: dùng chung
 *  getAllPages (trần MAX_PAGES, tải theo đợt nhỏ) thay cho vòng lặp riêng. */
export async function getQcReviewsForSteelIssues(): Promise<BeQcReview[]> {
  const list = await getAllPages<BeQcReview>('/qc-reviews');
  return list.filter((r) => r.steelIssueId != null || r.stepBundleId != null);
}

// ── Admin "Quản lý tệp đính kèm" (2026-09-11) - xem changelog audit-upload-file ────────────────

/** Liệt kê MỌI qc_review (không lọc nhánh) - dùng cho màn Admin, tự lọc photoUrl != null ở FE
 *  (BE không có filter riêng, danh sách demo chưa đủ lớn để cần thêm - xem plan). */
export async function getAllQcReviews(): Promise<BeQcReview[]> {
  return getAllPages<BeQcReview>('/qc-reviews');
}

/** Admin-override: sửa/xóa ảnh bằng chứng (`photoUrl: null` = xóa hẳn) - route BE chặn role
 *  ADMIN, CHỈ đụng photoUrl (failedQty/reason/... bất biến, xem UpdateQcReviewPhotoDto BE). */
export async function updateQcReviewPhoto(id: string, photoUrl: string | null): Promise<BeQcReview> {
  return http.patch<BeQcReview>(`/qc-reviews/${id}/photo`, { photoUrl });
}


/** Gộp nhiều PI 1 lần - "Bảng thống kê" (ThongKePagePlan.tsx) cần tiến độ Phôi (đoạn đã cắt / định mức)
 *  của nhiều lệnh. Trả về map piId -> danh sách loại sắt (cùng dạng getPhoiProgress). */
export async function getPhoiProgressBatch(productionInvoiceIds: string[]): Promise<Record<string, BePhoiProgressItem[]>> {
  if (productionInvoiceIds.length === 0) return {};
  return http.get<Record<string, BePhoiProgressItem[]>>(
    `/production-invoices/phoi-progress/batch?ids=${encodeURIComponent(productionInvoiceIds.join(','))}`,
  );
}
