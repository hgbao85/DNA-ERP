/**
 * Tab "Nhập tay" của màn Nhập sản lượng (tổ Phôi): gom dữ liệu để chọn lệnh -> mảnh vật tư thành phẩm (pat) / chân nhôm.
 * Cách dựng từng dòng giống màn "Lệnh sản xuất - Công đoạn Phôi" (LenhSanXuatPhoi): cùng nguồn
 * `production-batch-plan` (mảnh theo SKU) và `material-yield-recipe-demand` (chân nhôm theo lệnh, bỏ công thức tồn chung).
 */

import type { BeProductionBatchPlan, BeProductionOrderSummary } from '../../../services/production-batches-api'
import type { BeMaterialYieldRecipeDemandItem } from '../../../services/material-yield-recipe-production-api'
import type { ProcessStep } from '../../../types/sku'
import type { ChanNhomRecipeItem } from '../Phoi/ChanNhomDetail'
import type { VatTuTpItem } from '../Phoi/VatTuTpDetail'
import { withoutTonChung, type TonChungRecipe } from '../Phoi/tonChungModel'

export interface ManualPiRow {
  productionInvoiceId: string
  /** Mã PI (khoá nội bộ) - hiện ra bằng <LenhCode> để thành mã lệnh. */
  piCode: string
  vatTuTp: VatTuTpItem[]
  chanNhom: ChanNhomRecipeItem[]
}

type RecipeLike = TonChungRecipe & { processSteps?: ProcessStep[] }

/** Các lệnh có mảnh vật tư thành phẩm hoặc chân nhôm cần nhập; lệnh không có gì thì bỏ. Giữ thứ tự lệnh của máy chủ. */
export function buildManualPiRows(
  orders: readonly BeProductionOrderSummary[],
  plans: Record<string, BeProductionBatchPlan> | null | undefined,
  demandByPi: ReadonlyMap<string, readonly BeMaterialYieldRecipeDemandItem[]> | null | undefined,
  recipeById: ReadonlyMap<string, RecipeLike>,
): ManualPiRow[] {
  const order: string[] = []
  const piCode = new Map<string, string>()
  const vatTu = new Map<string, VatTuTpItem[]>()
  for (const o of orders) {
    if (!piCode.has(o.productionInvoiceId)) {
      piCode.set(o.productionInvoiceId, o.piCode)
      order.push(o.productionInvoiceId)
    }
    const plan = plans?.[o.id]
    if (!plan || plan.items.length === 0) continue
    const arr = vatTu.get(o.productionInvoiceId) ?? []
    for (const item of plan.items) {
      arr.push({
        orderId: o.id, poNumber: plan.salesOrderCode ?? o.piCode, productName: plan.productName,
        pieceId: item.pieceId, pieceCode: item.pieceCode, pieceName: item.pieceName,
        plannedQty: item.plannedQty, awaitingQcQty: item.awaitingQcQty, passedQty: item.passedQty,
        rawMaterialOnHand: item.rawMaterialOnHand, processSteps: item.processSteps,
        stepProgress: item.stepProgress, qtyPerPiece: item.qtyPerPiece,
      })
    }
    vatTu.set(o.productionInvoiceId, arr)
  }
  const rows: ManualPiRow[] = []
  for (const piId of order) {
    const chanNhom: ChanNhomRecipeItem[] = []
    for (const d of withoutTonChung(demandByPi?.get(piId) ?? [], recipeById)) {
      if (d.requiredOutputQty <= 0) continue
      chanNhom.push({
        productionInvoiceId: piId, piCode: piCode.get(piId) ?? piId,
        recipeId: d.recipeId, outputMaterialCode: d.outputMaterialCode, outputMaterialName: d.outputMaterialName,
        inputMaterialCode: d.inputMaterialCode, inputMaterialName: d.inputMaterialName,
        requiredOutputQty: d.requiredOutputQty, onHandOutputQty: d.onHandOutputQty, shortfallOutputQty: d.shortfallOutputQty,
        requiredInputQty: d.requiredInputQty, processSteps: recipeById.get(d.recipeId)?.processSteps ?? [],
      })
    }
    const vt = vatTu.get(piId) ?? []
    if (vt.length === 0 && chanNhom.length === 0) continue
    rows.push({ productionInvoiceId: piId, piCode: piCode.get(piId) ?? piId, vatTuTp: vt, chanNhom })
  }
  return rows
}

/** Khoá chọn 1 mảnh trong 1 lệnh: 2 SKU cùng lệnh có thể cùng tên mảnh nên phải kèm id SKU. */
export const vatTuTpKey = (v: Pick<VatTuTpItem, 'orderId' | 'pieceId'>) => `${v.orderId}:${v.pieceId}`

/** Dòng chữ nhỏ cho mảnh: "Pat · GHE-J55 · đạt 3/10". */
export function vatTuTpLine(v: Pick<VatTuTpItem, 'pieceName' | 'productName' | 'plannedQty' | 'passedQty'>): string {
  return `${v.pieceName} · ${v.productName} · đạt ${v.passedQty}/${v.plannedQty}`
}

/** Dòng chữ nhỏ cho chân nhôm: "Chân nhôm · còn thiếu 20". */
export function chanNhomLine(c: Pick<ChanNhomRecipeItem, 'outputMaterialName' | 'shortfallOutputQty'>): string {
  return `${c.outputMaterialName} · còn thiếu ${Math.max(0, c.shortfallOutputQty)}`
}
