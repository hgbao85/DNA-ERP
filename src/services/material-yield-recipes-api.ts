/**
 * Adapter MATERIAL YIELD RECIPES: FE ⇄ BE thật (module `material-yield-recipes`, 2026-10-01).
 * Định mức "vật tư thành phẩm không gắn piece" (vd thanh nhôm → chân nhôm) - xem doc comment
 * MaterialYieldRecipesService (BE). outputMaterialId PHẢI thuộc nhóm Sắt + nhóm con
 * FINISHED_COMPONENT (BE tự validate, xem MaterialsPage.tsx field "Nhóm con Sắt").
 */
import { http } from './core/http';
import type { ProcessStep } from '../types/sku';

export interface BeMaterialYieldRecipe {
  id: number;
  outputMaterialId: string;
  outputMaterialCode: string;
  outputMaterialName: string;
  inputMaterialId: string;
  inputMaterialCode: string;
  inputMaterialName: string;
  /** Số vật tư ra cắt được từ 1 đơn vị vật tư vào (vd 1 thanh nhôm = 12 chân). */
  piecesPerBar: number;
  processSteps: ProcessStep[];
  isActive: boolean;
  /** Lỗi C (07/12/2026): giờ bật "Theo tồn chung" (ISO); null = theo lệnh như cũ. */
  sharedPoolSince?: string | null;
  createdAt: string;
  updatedAt: string;
}

export async function getMaterialYieldRecipes(): Promise<BeMaterialYieldRecipe[]> {
  const res = await http.get<BeMaterialYieldRecipe[] | { data: BeMaterialYieldRecipe[] }>(
    '/material-yield-recipes',
  );
  return Array.isArray(res) ? res : res.data;
}

/** Vật tư tự làm (pat, chân nhôm...) đang dùng mà nguyên liệu cắt chưa được tính mua. */
export interface BeMissingYieldRecipe {
  materialId: string;
  materialCode: string;
  materialName: string;
  unit: string;
  hasInactiveRecipe: boolean;
  needsSharedPool: boolean;
  products: string[];
  lenhCodes: string[];
  requiredQty: number;
}

export async function getMissingYieldRecipes(): Promise<BeMissingYieldRecipe[]> {
  return http.get<BeMissingYieldRecipe[]>('/material-yield-recipes/missing');
}

export async function createMaterialYieldRecipe(
  data: Record<string, unknown>,
): Promise<BeMaterialYieldRecipe> {
  return http.post<BeMaterialYieldRecipe>('/material-yield-recipes', {
    outputMaterialId: data.outputMaterialId,
    inputMaterialId: data.inputMaterialId,
    piecesPerBar: data.piecesPerBar,
    processSteps: data.processSteps ?? [],
  });
}

export async function updateMaterialYieldRecipe(
  id: number | string,
  data: Record<string, unknown>,
): Promise<BeMaterialYieldRecipe> {
  return http.patch<BeMaterialYieldRecipe>(`/material-yield-recipes/${id}`, {
    outputMaterialId: data.outputMaterialId,
    inputMaterialId: data.inputMaterialId,
    piecesPerBar: data.piecesPerBar,
    processSteps: data.processSteps ?? [],
    isActive: data.isActive,
    // Chỉ gửi khi Admin đổi ô "Theo tồn chung" (undefined thì axios bỏ khỏi body) - BE chỉ cho Admin.
    sharedPool: data.sharedPool,
  });
}

/** Kết quả "Tính mua tồn chung" (Admin): từng xưởng, từng vật tư vào. */
export interface BeSharedPoolRecomputeResult {
  workshops: {
    workshopName: string;
    inputs: { materialCode: string; need: number; available: number; incoming: number; added: number }[];
  }[];
}

/** Admin "Tính mua tồn chung": chạy mua gộp chốt / pat cho mọi xưởng. 409 = có xưởng lỗi (các xưởng khác đã ghi). */
export async function recomputeSharedPoolPurchase(): Promise<BeSharedPoolRecomputeResult> {
  return http.post<BeSharedPoolRecomputeResult>('/material-yield-recipes/shared-pool/recompute-purchase', {});
}

export async function deleteMaterialYieldRecipe(
  id: number | string,
): Promise<{ id: number | string }> {
  await http.del(`/material-yield-recipes/${id}`);
  return { id };
}
