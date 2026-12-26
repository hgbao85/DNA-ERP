/**
 * Phiếu xuất kho XK (Đợt 6, 2026-11-06 - BE IssueSlipsService, bản v8 YC4): 1 phiếu = 1 kho, nhiều dòng (sắt theo lệnh, vật tư
 * tiêu hao theo SKU, dòng "Dùng chung"). 2 bước: tạo phiếu (cấp số, chưa trừ tồn) -> in, người nhận ký -> tải ảnh phiếu đã ký và
 * "Xác nhận xuất" (lúc đó mới trừ tồn mọi dòng). Thay route xuất từng dòng cũ (đã gỡ).
 */
import { http } from './core/http';

/** WEAVING_PIECE / WEAVING_MATERIAL: 2 phiếu xuất đan (nghiệp vụ 09/11/2026) - mảnh từ kho Sơn, dây/gỗ/đinh/nút từ kho Phụ kiện. */
export type IssueSlipLineKind =
  | 'STEEL' | 'CONSUMABLE' | 'SHARED' | 'WEAVING_PIECE' | 'WEAVING_MATERIAL'
  /** 09/11/2026: xuất vật tư đóng gói, vật tư TP cho Phôi (theo SKU / theo công thức của lệnh) cũng đi phiếu XK. */
  | 'PACKAGING' | 'MATERIAL_YIELD' | 'MATERIAL_YIELD_RECIPE'
  /** 12/12/2026: phụ kiện theo lệnh (ốc vít, bulon; gỗ / vải / mút mảnh gỗ) - kho Phụ kiện. */
  | 'ACCESSORY'
  /** 24/11/2026 giao nhận giữa tổ: kho Phôi giao đoạn cho Hàn / Sơn, kho Hàn giao mảnh đã hàn cho Sơn. */
  | 'SEGMENT_HANDOVER' | 'FRAME_HANDOVER';
export type IssueSlipStatus = 'DRAFT' | 'ISSUED' | 'CANCELLED';

export interface IssueSlipLineInput {
  kind: IssueSlipLineKind;
  /** Không có ở dòng mảnh (WEAVING_PIECE). */
  materialId?: string;
  pieceId?: string;
  /** MATERIAL_YIELD_RECIPE: công thức (cùng productionInvoiceId). */
  recipeId?: string;
  /** SEGMENT_HANDOVER: mã đoạn = cỡ đoạn + bộ công đoạn đã chuẩn hoá ('' = trơn). */
  segmentSpecId?: string;
  segmentSteps?: string;
  productionInvoiceId?: string;
  productionOrderId?: string;
  stage?: 'HAN' | 'SON';
  barLengthMm?: number;
  qty: number;
  note?: string;
  /** WEAVING_PIECE (pallet Sơn, 24/11/2026): pallet Sơn xong quét vào dòng - qty ≤ tổng số đã sơn của các pallet. */
  palletIds?: string[];
}

export interface IssueSlipLine {
  id: string;
  kind: IssueSlipLineKind;
  materialId: string | null;
  /** Dòng mảnh: mã/tên mảnh. */
  materialCode: string;
  materialName: string;
  pieceId: string | null;
  /** Dòng vật tư kèm đan: mảnh mà vật tư đi kèm. */
  pieceName: string | null;
  /** Dòng vật tư kèm đan cấp theo hộp (26/12/2026): số đơn vị / hộp - 1 hộp dùng chung các mảnh của lệnh. */
  issuePackQty?: number | null;
  recipeId: string | null;
  unit: string;
  productionInvoiceId: string | null;
  productionOrderId: string | null;
  lenhCode: string | null;
  sku: string | null;
  stage: 'HAN' | 'SON' | null;
  barLengthMm: number | null;
  qty: number;
  note: string | null;
  /** SEGMENT_HANDOVER: mã đoạn (nhãn "SAT-005 @ 460mm · Dập"). */
  segmentSpecId?: string | null;
  segmentSteps?: string;
  segmentLabel?: string | null;
  cutLengthMm?: number | null;
  /** Pallet Sơn (24/11/2026): pallet nguồn của dòng xuất đan (rỗng / thiếu = không theo pallet). */
  palletCodes?: string[];
}

export interface IssueSlip {
  id: string;
  /** XK-yymmdd-NNN */
  code: string;
  status: IssueSlipStatus;
  warehouseCode: string;
  warehouseName: string;
  recipientName: string | null;
  note: string | null;
  signedSlipUrls: string[];
  createdByName: string | null;
  createdAt: string;
  issuedByName: string | null;
  issuedAt: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  /** Phiếu xuất đan: điểm đan nhận. */
  weavingPointId: string | null;
  weavingPointName: string | null;
  /** Phiếu vật tư kèm -> phiếu mảnh cùng chuyến. */
  pairedSlipId: string | null;
  pairedSlipCode: string | null;
  lines: IssueSlipLine[];
}

export function getIssueSlips(status?: IssueSlipStatus): Promise<IssueSlip[]> {
  return http.get<IssueSlip[]>(`/issue-slips${status ? `?status=${status}` : ''}`);
}

export function createIssueSlip(input: {
  lines: IssueSlipLineInput[];
  recipientName?: string;
  note?: string;
  /** Phiếu mảnh xuất đan. */
  weavingPointId?: string;
  /** Phiếu vật tư kèm đan: phiếu mảnh cùng chuyến. */
  pairedSlipId?: string;
}): Promise<IssueSlip> {
  return http.post<IssueSlip>('/issue-slips', input);
}

/** `idempotencyKey` giữ nguyên giữa các lần bấm lại của CÙNG 1 lần xác nhận - mạng chập chờn không xuất 2 lần. */
export function confirmIssueSlip(id: string, signedSlipUrls: string[], idempotencyKey: string): Promise<IssueSlip> {
  return http.post<IssueSlip>(`/issue-slips/${id}/confirm`, { signedSlipUrls }, { headers: { 'Idempotency-Key': idempotencyKey } });
}

export interface WeavingMaterialDemandLine {
  productionOrderId: string;
  lenhCode: string | null;
  sku: string | null;
  pieceId: string;
  pieceCode: string;
  pieceName: string;
  pieceQty: number;
  materialId: string;
  materialCode: string;
  materialName: string;
  unit: string;
  warehouseCode: string | null;
  qtyPerPiece: number;
  demandQty: number;
  /** Đã nằm trên phiếu vật tư kèm (chờ ký hoặc đã xuất) của chuyến này. */
  coveredQty: number;
  remainingQty: number;
  onHandQty: number;
  /** Vật tư tính theo đơn vị đếm (22/12/2026) - ô cấp chỉ nhận số nguyên. Thiếu (BE cũ) coi như không. */
  countable?: boolean;
  /** Cấp theo hộp (26/12/2026): số đơn vị / hộp. Có số này thì dòng gộp mọi mảnh của lệnh trên phiếu. */
  issuePackQty?: number | null;
  /** Các mảnh gộp trong dòng (cấp theo hộp); dòng thường chỉ 1 mảnh. */
  pieces?: { name: string; qty: number }[];
}

/** 1 phiếu mảnh xuất đan còn thiếu vật tư kèm. */
export interface WeavingMaterialDemand {
  slipId: string;
  slipCode: string;
  slipStatus: IssueSlipStatus;
  warehouseName: string;
  weavingPointId: string | null;
  weavingPointName: string | null;
  createdAt: string;
  pairedSlipCodes: string[];
  lines: WeavingMaterialDemandLine[];
}

/** Vật tư cần cấp kèm đan (kho Phụ kiện) - chỉ vật tư thuộc kho của tài khoản. */
export function getWeavingMaterialDemand(): Promise<WeavingMaterialDemand[]> {
  return http.get<WeavingMaterialDemand[]>('/issue-slips/weaving-material-demand');
}

export function cancelIssueSlip(id: string, reason: string): Promise<IssueSlip> {
  return http.post<IssueSlip>(`/issue-slips/${id}/cancel`, { reason });
}
