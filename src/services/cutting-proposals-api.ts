/**
 * Adapter CẮT SẮT (Phase 7): FE ⇄ BE thật (module `cutting-proposals`).
 *
 * Chưa có màn hình nghiệp vụ riêng nào dùng module này (Phôi/QLSX chưa có UI) - adapter này
 * hiện chỉ phục vụ màn Admin "Cắt sắt" (business-data), nơi tạm đặt nút "Tính lại" (chỉ dùng
 * khi tính lỗi/không khả thi) cho tới khi Phase 7 có màn nghiệp vụ chính thức. Duyệt phương án
 * cắt vẫn chỉ làm qua API (POST /cutting-proposals/:id/approve), chưa có UI.
 */
import { http, withIdempotencyKey } from './core/http';
import { getAllPages } from './core/getAllPages';
import type { CutPlanSource, SolverMachine } from '../types/admin';

export type CuttingProposalStatus = 'CALCULATING' | 'DRAFT' | 'FAILED' | 'APPROVED' | 'SUPERSEDED';

/** Trạng thái RÚT GỌN cho hiển thị (2026-08-19) - dùng field này để quyết định chip/màu, KHÔNG
 *  dùng `status` trực tiếp (5 giá trị DB không map 1-1 ra 3 chip). Xem BE
 *  CuttingProposalDisplayStatus cho định nghĩa từng nhánh (bao gồm chống nháy trạng thái khi vừa
 *  tính xong đang chờ tự-duyệt, và chống treo CALCULATING quá lâu). */
// (30/11/2026) CANCELLED: lượt tính KHSX đã huỷ (DB FAILED + "Đã huỷ") - không tính là "Cần xử lý".
export type CuttingProposalDisplayStatus = 'CALCULATING' | 'OK' | 'NEEDS_ACTION' | 'SUPERSEDED' | 'CANCELLED';

export interface CuttingProposalSegment {
  segmentSpecId: string;
  cutLengthMm: number;
  countPerBar: number;
}

/** Cách cắt theo bó của MỘT kiểu cắt (MC Tự động): khoá là hệ số bó ("14","16","18","20") -> số bó;
 *  khoá "1" -> số CÂY cắt tay. Σ (hệ số × số bó) = barCount của kiểu cắt. */
export type PatternBundles = Record<string, number>;

/** Tóm tắt theo bó của cả một loại sắt (MC Tự động) - "x bó + y cây cắt tay = z lần cắt". */
export interface CuttingBundleSummary {
  factors: number[];
  totalBundles: number;
  manualBars: number;
  totalCuts: number;
  maxSizesPerPattern: number;
  /** Chế độ 2 máy (01/12/2026): số cây / số kiểu cắt chuyển sang MC Laser. Thiếu = dòng chỉ MC Tự động. */
  laserBars?: number;
  laserPatterns?: number;
}

/** Lớp máy của MỘT nhóm cây trong kiểu cắt (13/11/2026): TU_DONG = không có đoạn dập (máy tự động, cây khoan hoặc không lỗ);
 *  LASER = có từ 1 đoạn dập (lỗ ô van) -> không cắt máy tự động. */
export type PatternMachineClass = 'TU_DONG' | 'LASER';

/** Một nhóm cây cùng lớp máy trong 1 kiểu cắt. Σ bars các nhóm của 1 kiểu = barCount. */
export interface CuttingPatternMachineGroup {
  bars: number;
  machineClass: PatternMachineClass;
  /** Đoạn dập (có công đoạn DAP) trên mỗi cây của nhóm. */
  punchedSegments: { cutLengthMm: number; countPerBar: number }[];
}

/** Xưởng của phương án và việc có dùng được laze không (laserAllowed=false: xưởng khoá máy tự động, vd Phước An). */
export interface CuttingMachineContext {
  workshopId: string | null;
  workshopName: string | null;
  laserAllowed: boolean;
}

export interface CuttingProposalPattern {
  id: string;
  patternIndex: number;
  barCount: number;
  wastePerBarMm: number | null;
  /** CS2 (20/11/2026): chiều dài cây của kiểu cắt này - cây lẻ có sẵn ở kho Phôi (khác bestStockLengthMm của dòng) hoặc cây
   *  chiều dài mua. Phương án cũ thì bằng bestStockLengthMm; thiếu = máy chủ cũ. */
  stockLengthMm?: number | null;
  segments: CuttingProposalSegment[];
  /** Có khi tính bằng MC Tự động; null/thiếu = cắt từng cây (MC Laser) hoặc phương án cũ -> hiện như cũ. */
  bundles?: PatternBundles | null;
  /** Nhóm cây theo lớp máy (13/11/2026); null/thiếu = chưa phân loại được hoặc endpoint không trả -> không hiện cột Máy. */
  machineGroups?: CuttingPatternMachineGroup[] | null;
}

/** 1 dòng bảng "TỔNG KẾT CẮT" của bản in hướng dẫn cắt (layout "In kết quả" của MC Laser).
 *  Không có cột Tồn kho (Sếp chốt 2026-08-25 bỏ) - cần thì trừ `produced - demand`. */
export interface CuttingProposalPieceSummary {
  size: number;
  demand: number;
  produced: number;
  /** Tên các mảnh dùng tới cỡ đoạn này (vd ["chân bàn"]). Rỗng nếu BE không tra được tên. */
  names: string[];
  /** Nghiệp vụ câu 14a (24/11/2026): số đoạn dư có sẵn trong kho Phôi đã dùng trước - `demand` là phần còn phải cắt. */
  fromStock?: number;
  /** Bảng nhập từ tool: số đoạn cắt tay từ phôi dư, không nằm trong kiểu cắt nào - `demand` vẫn gồm số này. */
  manualCut?: number;
}

export interface CuttingProposalLine {
  materialId: string;
  materialCode: string;
  materialName: string;
  /** Quy cách của loại sắt (vd "20x20", "Ø21"); null/thiếu khi không có - xem bảng SolveLinesTable. */
  materialSpec?: string | null;
  unit: string;
  feasible: boolean;
  bestStockLengthMm: number | null;
  /** "fixed" = chiều dài chuẩn NCC bán sẵn. "scan" = chiều dài ĐẶT RIÊNG, solver vét cạn ra vì
   *  không cỡ chuẩn nào đạt ngưỡng hao hụt (2026-08-26, Sếp mở lại tính năng này cho ca không gộp
   *  được nữa) - phải hiện rõ ràng, không để người xem tưởng nhầm là cây chuẩn 6000mm. null = dòng
   *  không khả thi, hoặc phương án tính trước 2026-08-26. "stock" (13/11/2026) = chiều dài không chuẩn
   *  nhưng ĐANG CÓ TỒN ở kho Phôi - không phải đặt riêng, song phần thiếu so với tồn vẫn phải mua đúng chiều dài này. */
  lengthSource: 'fixed' | 'scan' | 'stock' | null;
  /** Lý do phải nới số cỡ đoạn/cây so với luật xưởng (13/11/2026) - null/thiếu = không nới. */
  sizesRelaxNote?: string | null;
  totalBars: number | null;
  totalWasteMm: number | null;
  wastePercentage: number | null;
  lengthComparison: { length: number; bars: number; wastePct: number }[] | null;
  /** Tổng kết theo cỡ đoạn cho bản in. null khi dòng không khả thi, hoặc phương án tính trước
   *  2026-08-25 mà chưa chạy backfill ở BE - FE PHẢI chịu được null (hiện "—" ở SL cần), xem
   *  utils/cuttingGuide.ts::buildPieceSummary. */
  pieceSummary: CuttingProposalPieceSummary[] | null;
  /** Lý do KHÔNG cắt được, NGUYÊN VĂN từ solver - null khi feasible=true. Ưu tiên hiển thị
   *  `displayReason` (đã dựng sẵn tiếng Việt) thay vì tự ghép field này. */
  reason: string | null;
  bestAchievable: { length: number; waste_pct: number; bars: number } | null;
  timedOut: boolean | null;
  /** Ngưỡng đã áp khi tính — ĐÃ gồm ngưỡng đặc cách của đợt (nếu có). */
  maxWastePctThreshold: number | null;
  overThreshold: boolean | null;
  /** Ngưỡng hao hụt THƯỜNG của loại sắt này — mức đáng lẽ phải đạt nếu đợt không xin đặc cách. null = bảng nhập từ tool, không so ngưỡng. */
  normalWastePctThreshold: number | null;
  /** true = dòng này chỉ lọt được nhờ ngưỡng đặc cách của đợt. Đây chính là chỗ tiền sắt bị chi
   *  thêm so với lệ thường, nên phải hiện rõ chứ không chỉ nói chung "đã duyệt". */
  usedWasteOverride: boolean;
  /** Câu tiếng Việt ĐÃ DỰNG SẴN cho dòng này - null khi dòng không cần xử lý gì. */
  displayReason: string | null;
  /** Thời gian giải THẬT của riêng loại sắt này (giây) - xem CuttingProposal.totalSolveSeconds
   *  cho tổng cả đợt. null với phương án tính trước khi có field này (2026-09-22). */
  solveSeconds: number | null;
  patterns: CuttingProposalPattern[];
  /** Máy cắt đã dùng để tính dòng này. null/thiếu = phương án cũ (trước khi có lựa chọn máy). */
  machine?: SolverMachine | null;
  /** Chỉ có khi machine='tu_dong'. */
  bundleSummary?: CuttingBundleSummary | null;
}

export interface CuttingProposal {
  id: string;
  /** null với phương án neo vào PI gộp (productionInvoiceId có giá trị thay vào đó) - xem
   *  productionInvoiceId bên dưới. */
  productionOrderId: string | null;
  productionInvoiceId: string | null;
  /** Mã nội bộ (ProductionOrder.poNumber) - chỉ hệ thống dùng, KHÔNG hiển thị. Dùng `salesOrderCode`. */
  poNumber: string;
  /** Mã đơn hàng Sales gốc - đây mới là mã "PO" hiển thị cho người dùng. */
  salesOrderCode: string | null;
  mfgProductCode: string;
  mfgProductName: string | null;
  status: CuttingProposalStatus;
  displayStatus: CuttingProposalDisplayStatus;
  /** Câu tiếng Việt ngắn gọn giải thích displayStatus=NEEDS_ACTION (list-level, không đầy đủ bằng
   *  lines[].displayReason - chỉ có khi gọi getCuttingProposal() chi tiết). null ở trạng thái khác. */
  displayReason: string | null;
  totalBarsAll: number | null;
  totalWasteMm: number | null;
  wastePercentage: number | null;
  /** Tổng thời gian giải THẬT cộng dồn mọi loại sắt (giây) - mức tổng quan/ngoài danh sách, tách
   *  bạch với lines[].solveSeconds riêng từng dòng. null với phương án tính trước khi có field
   *  này (2026-09-22). */
  totalSolveSeconds: number | null;
  errorMessage: string | null;
  requestedAt: string;
  completedAt: string | null;
  approvedAt: string | null;
  /** IMPORT = bảng cắt nhập từ tool. */
  source?: CutPlanSource;
  /** Xưởng của phương án HIỆN lấy bảng cắt từ đâu (Cấu hình hệ thống); chưa có xưởng thì theo `source`. */
  cutSource?: CutPlanSource;
  importedByName?: string | null;
  importFileNames?: string[];
  /** Chỉ GET /cutting-proposals/:id: đoạn chốt trong file mà ERP không theo dõi. BE cũ thiếu = rỗng. */
  importPins?: { materialId: string; cutLengthMm: number; count: number }[];
  /** Bảng nhập cắt thừa bao nhiêu đoạn so với định mức. */
  importExtraSegments?: number;
  /** Chỉ GET /:id: chỗ người nhập đã sửa so với file. */
  importChanges?: { kind: 'BARS' | 'LENGTH' | 'STEEL' | 'STOCK_USE' | 'MANUAL_CUT'; where: string; from: string | null; to: string }[];
  lines?: CuttingProposalLine[];
  /** Danh sách loại sắt SẼ được giải, hiện ngay khi displayStatus=CALCULATING (không cần đợi
   *  solver trả lời) - null/rỗng khi đã có `lines` thật hoặc phương án cũ tính trước khi có field
   *  này (2026-09-22, thay màn trắng trơn "Chưa có dữ liệu"). */
  pendingMaterials?: { materialId: string; materialCode: string; materialName: string }[] | null;
  /** Chỉ GET /cutting-proposals/:id có (13/11/2026); null/thiếu = không rõ xưởng -> coi như laze dùng được. */
  machineContext?: CuttingMachineContext | null;
}

export async function getCuttingProposals(): Promise<CuttingProposal[]> {
  return getAllPages<CuttingProposal>('/cutting-proposals');
}

export async function getCuttingProposal(id: string): Promise<CuttingProposal> {
  return http.get<CuttingProposal>(`/cutting-proposals/${id}`);
}

/** Mọi phương án cắt (mọi trạng thái) đã tính cho 1 PO — dùng để tìm bản APPROVED mới nhất khi
 *  Phôi cần tra đúng pattern đã duyệt lúc báo cắt xong (xem steel-issues-api.ts). */
export async function getCuttingProposalsForOrder(productionOrderId: string): Promise<CuttingProposal[]> {
  return getAllPages<CuttingProposal>(`/production-orders/${productionOrderId}/cutting-proposals`);
}

/** Mọi phương án cắt (mọi trạng thái) phủ 1 PI — gồm cả phương án neo thẳng vào PI (đợt gộp) lẫn
 *  neo vào từng PO thành viên (SKU cắt riêng). Dùng thay getCuttingProposalsForOrder() từ khi
 *  SteelIssue gộp theo cả PI (changelog 2026-08-18-xuat-sat-po-pi-vat-tu.md). */
export async function getCuttingProposalsForInvoice(productionInvoiceId: string): Promise<CuttingProposal[]> {
  return getAllPages<CuttingProposal>(`/production-invoices/${productionInvoiceId}/cutting-proposals`);
}

/** Nút "Tính lại" cho phương án neo VÀO 1 LỆNH SX riêng - gọi theo productionOrderId (không phải
 *  cuttingProposalId). Với phương án neo PI GỘP (productionOrderId=null), dùng
 *  `retryCuttingProposalForInvoice` bên dưới - route BE khác hẳn (trước 2026-08-19 không tồn
 *  tại, gọi nhầm hàm này với id null luôn lỗi). */
export async function retryCuttingProposal(productionOrderId: string): Promise<CuttingProposal> {
  return http.post<CuttingProposal>(
    `/production-orders/${productionOrderId}/cutting-proposals`,
    undefined,
    withIdempotencyKey(),
  );
}

/** Nút "Tính lại" cho phương án neo vào PI GỘP (isMerged) - dùng productionInvoiceId. */
export async function retryCuttingProposalForInvoice(
  productionInvoiceId: string,
): Promise<CuttingProposal> {
  return http.post<CuttingProposal>(
    `/production-invoices/${productionInvoiceId}/cutting-proposals`,
    undefined,
    withIdempotencyKey(),
  );
}
