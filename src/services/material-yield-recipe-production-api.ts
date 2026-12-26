/**
 * Adapter SẢN XUẤT vật tư thành phẩm KHÔNG gắn piece (module `material-yield-recipes` các phần
 * issue/production/qc, 2026-10-01) - mirror material-yield-issues-api.ts (xuất/nhận nguyên liệu
 * vào) + production-batches-api.ts (báo công đoạn/gửi KCS/duyệt KCS), nhưng khoá theo
 * (productionInvoiceId, recipeId) thay vì (productionOrderId, pieceId) - vật tư này KHÔNG gắn
 * piece/SKU nào, chỉ thuộc về cả PI. Xem MaterialYieldRecipeProductionService (BE).
 */
import { http, withIdempotencyKey } from './core/http';
import { getAllPages } from './core/getAllPages';
import type { ProcessStep } from '../types/sku';
import { manualPath, withWorker, type ManualEntryOpts } from './production-batches-api';

// ── Nhu cầu sản xuất theo PI (MaterialYieldRecipesService.getProductionDemand) ───────────────────

export interface BeMaterialYieldRecipeDemandItem {
  recipeId: string;
  outputMaterialId: string;
  outputMaterialCode: string;
  outputMaterialName: string;
  requiredOutputQty: number;
  onHandOutputQty: number;
  shortfallOutputQty: number;
  inputMaterialId: string;
  inputMaterialCode: string;
  inputMaterialName: string;
  /** ĐVT nguyên liệu vào (13/11/2026); bản BE cũ chưa có thì undefined. */
  inputMaterialUnit?: string;
  requiredInputQty: number;
  /** 26/12/2026: phần còn thiếu + phần lệnh đã làm - số "Cần" của Phôi (trừ đã làm, cộng lỗi). BE cũ chưa có. */
  outputToMakeQty?: number;
  /** 26/12/2026: số nguyên liệu còn được xuất tiếp (đã trừ phần xuất rồi). BE cũ chưa có. */
  inputToIssueQty?: number;
}

export async function getMaterialYieldRecipeDemand(
  productionInvoiceId: string,
): Promise<BeMaterialYieldRecipeDemandItem[]> {
  return http.get<BeMaterialYieldRecipeDemandItem[]>(
    `/production-invoices/${productionInvoiceId}/material-yield-recipe-demand`,
  );
}

// ── Xuất/nhận nguyên liệu vào (MaterialYieldRecipeIssue) ──────────────────────────────────────────

export interface BeMaterialYieldRecipeIssue {
  id: string;
  productionInvoiceId: string;
  piCode: string;
  recipeId: string;
  inputMaterialId: string;
  inputMaterialCode: string;
  inputMaterialName: string;
  issuedQty: number;
  status: 'ISSUED' | 'RECEIVED';
  issuedAt: string;
  issuedById: string;
  receivedQty: number | null;
  receivedAt: string | null;
  receivedById: string | null;
}

// issueMaterialYieldRecipe() (xuất thẳng, không phiếu) ĐÃ GỠ 09/11/2026 - xuất qua phiếu XK (issue-slips-api.ts).

export async function getMaterialYieldRecipeIssuesForInvoice(
  productionInvoiceId: string,
): Promise<BeMaterialYieldRecipeIssue[]> {
  const res = await http.get<
    BeMaterialYieldRecipeIssue[] | { data: BeMaterialYieldRecipeIssue[] }
  >(`/production-invoices/${productionInvoiceId}/material-yield-recipe-issues`);
  return Array.isArray(res) ? res : res.data;
}

/** Phôi xem đợt chờ/đã nhận của mình - flat qua mọi PI, cùng lý do getMaterialYieldIssuesByStatus(). */
export async function getMaterialYieldRecipeIssuesByStatus(
  status?: 'ISSUED' | 'RECEIVED',
): Promise<BeMaterialYieldRecipeIssue[]> {
  return getAllPages<BeMaterialYieldRecipeIssue>('/material-yield-recipe-issues', { status });
}

export async function receiveMaterialYieldRecipeIssue(
  issueId: string,
  receivedQty?: number,
): Promise<void> {
  await http.post(`/material-yield-recipe-issues/${issueId}/receive`, { receivedQty });
}

// ── Báo công đoạn + gửi KCS (MaterialYieldStepBatch/Bundle) ───────────────────────────────────────

export interface BeMaterialYieldStepBundle {
  id: string;
  /** null = đợt tồn chung của xưởng (lỗi C 07/12/2026), khi đó có `warehouseId` + `workshopName`. */
  productionInvoiceId: string | null;
  piCode: string | null;
  warehouseId?: string | null;
  workshopName?: string | null;
  recipeId: string;
  outputMaterialCode: string;
  outputMaterialName: string;
  step: ProcessStep;
  qty: number;
  status: 'AWAITING_QC' | 'QC_PASSED';
  submittedAt: string;
  submittedById: string;
}

/** Phôi báo "vừa {step} xong N {đơn vị}" cho 1 recipe - tích luỹ vào MaterialYieldStepBatch, chưa gửi KCS. */
export async function recordMaterialYieldStepBatch(
  productionInvoiceId: string,
  data: { recipeId: string; step: ProcessStep; qty: number },
  opts?: ManualEntryOpts,
): Promise<void> {
  await http.post(
    manualPath(opts, `/production-invoices/${productionInvoiceId}/material-yield-step-batches`),
    withWorker(data, opts),
    withIdempotencyKey(),
  );
}

/** Gom mọi batch CHƯA gửi của (recipe, step) thành 1 bundle gửi KCS - service tự tính qty. */
export async function submitMaterialYieldStep(
  productionInvoiceId: string,
  data: { recipeId: string; step: ProcessStep },
  opts?: ManualEntryOpts,
): Promise<BeMaterialYieldStepBundle> {
  return http.post<BeMaterialYieldStepBundle>(
    manualPath(opts, `/production-invoices/${productionInvoiceId}/material-yield-step-bundles`),
    data,
  );
}

/** Phôi xem lại bundle CỦA CHÍNH PI này (mọi status) - khối "Các đợt đã gửi". */
export async function getMaterialYieldStepBundlesForInvoice(
  productionInvoiceId: string,
): Promise<BeMaterialYieldStepBundle[]> {
  return http.get<BeMaterialYieldStepBundle[]>(
    `/production-invoices/${productionInvoiceId}/material-yield-step-bundles`,
  );
}

/** KCS xem bundle đang chờ/đã duyệt - flat qua mọi PI, cùng lý do getPieceStepBundles(). */
export async function getMaterialYieldStepBundles(
  status?: 'AWAITING_QC' | 'QC_PASSED',
): Promise<BeMaterialYieldStepBundle[]> {
  return getAllPages<BeMaterialYieldStepBundle>('/material-yield-step-bundles', { status });
}

/** 1 dòng qc_reviews nhánh công đoạn vật tư không gắn piece (materialYieldStepBundleId != null). */
export interface BeMaterialYieldStepBundleQcReview {
  id: string;
  materialYieldStepBundleId: string | null;
  failedQty: number;
  /** KCS ghi thiếu (P1). Optional: BE cũ chưa trả. */
  shortQty?: number;
  reviewedAt: string;
  reviewedById: string;
}

/** Fetch hết rồi lọc client theo materialYieldStepBundleId != null - cùng idiom getQcReviewsForPieceStepBundles(). */
export async function getQcReviewsForMaterialYieldStepBundles(): Promise<
  BeMaterialYieldStepBundleQcReview[]
> {
  const list = await getAllPages<BeMaterialYieldStepBundleQcReview>('/qc-reviews');
  return list.filter((r) => r.materialYieldStepBundleId != null);
}

export async function reviewMaterialYieldStepQc(
  materialYieldStepBundleId: string,
  data: { failedQty: number; shortQty?: number; reason?: string; defectReasonId?: string; photoUrl?: string },
): Promise<void> {
  await http.post(`/material-yield-step-bundles/${materialYieldStepBundleId}/qc-review`, data);
}


// ── Tồn chung của xưởng (lỗi C, 07/12/2026): chốt / pat báo theo XƯỞNG, không chọn lệnh ───────────

export interface BeSharedPoolSummaryStep {
  step: ProcessStep;
  /** Số đã báo ở công đoạn này (kể cả chưa gửi KCS). */
  reported: number;
  /** Số đã báo mà KCS chưa chấm xong. */
  pendingKcs: number;
  /** Số KCS đã chấm đạt. */
  passed: number;
}

export interface BeSharedPoolSummaryRow {
  recipeId: string;
  outputMaterialCode: string;
  outputMaterialName: string;
  /** ĐVT vật tư ra (kg / cái / ...). */
  unit: string;
  inputMaterialCode: string;
  workshopId: string;
  workshopName: string;
  /** Tồn chung ở kho xưởng - có thể ÂM. */
  stock: number;
  /** Nhu cầu còn lại của các lệnh chưa xong của xưởng. */
  demand: number;
  steps: BeSharedPoolSummaryStep[];
}

/** Khối "Chốt, pat - tồn chung". Tài khoản không có xưởng phải gửi `workshopId` (thiếu → 400 "Chọn xưởng để xem tồn chung"). */
export async function getSharedPoolSummary(workshopId?: string): Promise<BeSharedPoolSummaryRow[]> {
  return http.get<BeSharedPoolSummaryRow[]>('/material-yield-recipes/shared-pool/summary', {
    params: workshopId ? { workshopId } : undefined,
  });
}

/** Báo cắt vào tồn chung, KHÔNG chọn lệnh. Cùng Idempotency-Key như route theo lệnh. */
export async function recordSharedPoolStepBatch(data: {
  recipeId: string;
  step: ProcessStep;
  qty: number;
  workshopId?: string;
}, opts?: ManualEntryOpts): Promise<void> {
  await http.post(
    manualPath(opts, '/material-yield-recipes/shared-pool/step-batches'),
    withWorker(data, opts),
    withIdempotencyKey(),
  );
}

/** Gửi KCS các lần báo chưa gom của (xưởng, công thức, công đoạn). */
export async function submitSharedPoolStep(data: {
  recipeId: string;
  step: ProcessStep;
  workshopId?: string;
}, opts?: ManualEntryOpts): Promise<BeMaterialYieldStepBundle> {
  return http.post<BeMaterialYieldStepBundle>(manualPath(opts, '/material-yield-recipes/shared-pool/step-bundles'), data);
}
