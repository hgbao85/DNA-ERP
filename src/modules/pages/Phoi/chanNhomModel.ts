/**
 * Số của vật tư thành phẩm không gắn mảnh (chân nhôm) dùng chung cho màn Kho, màn Phôi và Nhập sản lượng (26/12/2026).
 * BE đã trừ phần làm / xuất trước đó trong số trả về nên FE không trừ lại; BE bản cũ chưa trả trường mới thì tính như cũ.
 */
import type { BeMaterialYieldRecipeDemandItem } from '../../../services/material-yield-recipe-production-api'
import type { ProcessStep } from '../../../types/sku'
import type { ChanNhomRecipeItem } from './ChanNhomDetail'

/** Số nguyên liệu còn được xuất tiếp. */
export function inputToIssue(d: Pick<BeMaterialYieldRecipeDemandItem, 'requiredInputQty' | 'inputToIssueQty'>, issued: number): number {
  return Math.max(0, d.inputToIssueQty ?? d.requiredInputQty - issued)
}

/** Cột "Cần" của Phôi: còn trừ đã làm và cộng lỗi ở ngoài. */
export function outputToMake(d: Pick<BeMaterialYieldRecipeDemandItem, 'shortfallOutputQty' | 'outputToMakeQty'>): number {
  return d.outputToMakeQty ?? d.shortfallOutputQty
}

export function remainingToMake(required: number, done: number, failed: number): number {
  return Math.max(required - done + failed, 0)
}

export function toChanNhomItem(
  d: BeMaterialYieldRecipeDemandItem, productionInvoiceId: string, piCode: string, processSteps: ProcessStep[],
): ChanNhomRecipeItem {
  return {
    productionInvoiceId, piCode,
    recipeId: d.recipeId, outputMaterialCode: d.outputMaterialCode, outputMaterialName: d.outputMaterialName,
    inputMaterialCode: d.inputMaterialCode, inputMaterialName: d.inputMaterialName,
    requiredOutputQty: d.requiredOutputQty, onHandOutputQty: d.onHandOutputQty, shortfallOutputQty: d.shortfallOutputQty,
    requiredInputQty: d.requiredInputQty, outputToMakeQty: d.outputToMakeQty, inputToIssueQty: d.inputToIssueQty,
    processSteps,
  }
}
