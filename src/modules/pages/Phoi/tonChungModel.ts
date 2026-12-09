/**
 * Model thuần của khối "Chốt, pat — tồn chung" (Phôi, lỗi C 07/12/2026). Không import React / api để test bằng vitest.
 * Công thức đã bật tồn chung báo cắt THEO XƯỞNG (không chọn lệnh): tách khỏi danh sách theo lệnh, số cần 0 vẫn cho nhập.
 */
import type { ProcessStep } from '../../../types/sku'

export interface TonChungRecipe {
  id: string | number
  sharedPoolSince?: string | null
  processSteps?: ProcessStep[]
}

export interface TonChungSummaryRow {
  recipeId: string
  outputMaterialCode: string
  outputMaterialName: string
  unit: string
  workshopId: string
  workshopName: string
  stock: number
  demand: number
  steps: { step: ProcessStep; reported: number; pendingKcs: number; passed: number }[]
}

/** Công thức đang theo tồn chung. */
export function isTonChungRecipe(r: TonChungRecipe | null | undefined): boolean {
  return !!r?.sharedPoolSince
}

/** Bỏ khỏi danh sách THEO LỆNH các dòng của công thức đã bật tồn chung (chúng nằm ở khối tồn chung). */
export function withoutTonChung<T extends { recipeId: string }>(
  items: readonly T[],
  recipeById: ReadonlyMap<string, TonChungRecipe>,
): T[] {
  return items.filter(i => !isTonChungRecipe(recipeById.get(i.recipeId)))
}

/** Tồn đang âm (kho xưởng ghi lệch) - hiện cảnh báo, vẫn báo cắt được. */
export function isNegativeStock(row: Pick<TonChungSummaryRow, 'stock'>): boolean {
  return row.stock < 0
}

/** Còn phải cắt = nhu cầu − tồn, không âm. Tồn âm làm số cần tăng thêm. */
export function remainingNeed(row: Pick<TonChungSummaryRow, 'stock' | 'demand'>): number {
  return Math.max(0, row.demand - row.stock)
}

export const NEGATIVE_STOCK_TEXT = 'Tồn chung âm — kho đếm lại'

const num = (n: number) => (Math.round(n * 100) / 100).toLocaleString('vi-VN')

/** Dòng tóm tắt: "Tồn 5 kg · Nhu cầu 50 kg · Còn cần 45 kg". */
export function summaryLine(row: TonChungSummaryRow): string {
  return `Tồn ${num(row.stock)} ${row.unit} · Nhu cầu ${num(row.demand)} ${row.unit} · Còn cần ${num(remainingNeed(row))} ${row.unit}`
}

/** Công đoạn hiện ở thẻ: lấy theo BE (có số liệu); BE không trả thì theo công đoạn khai ở công thức. */
export function stepsOf(row: TonChungSummaryRow, recipe: TonChungRecipe | null | undefined) {
  if (row.steps.length > 0) return row.steps
  return (recipe?.processSteps ?? []).map(step => ({ step, reported: 0, pendingKcs: 0, passed: 0 }))
}

/** Số báo hợp lệ: nguyên ≥ 1. Số cần 0 vẫn hợp lệ (báo vượt được). Sai → null. */
export function parseReportQty(text: string): number | null {
  const n = Number(text.trim().replace(',', '.'))
  if (!Number.isFinite(n)) return null
  const q = Math.floor(n)
  return q >= 1 ? q : null
}

/** Body báo cắt tồn chung - không có lệnh; `workshopId` chỉ gửi khi có chọn. */
export function buildReportBody(recipeId: string, step: ProcessStep, qty: number, workshopId?: string) {
  return { recipeId, step, qty, ...(workshopId ? { workshopId } : {}) }
}

/** Xưởng tồn chung đang chọn (để biết xưởng đó bật nhập thay chưa): xưởng của tài khoản, rồi xưởng đã chọn; '' = chưa biết. */
export function activeWorkshopId(userWorkshopId: string | null | undefined, picked: string): string {
  return userWorkshopId || picked || ''
}

/** Body gửi KCS tồn chung. */
export function buildSubmitBody(recipeId: string, step: ProcessStep, workshopId?: string) {
  return { recipeId, step, ...(workshopId ? { workshopId } : {}) }
}

/** BE trả 400 "Chọn xưởng để xem tồn chung" cho tài khoản không có xưởng → FE cho chọn xưởng. */
export function needsWorkshopPick(errorMessage: string | null | undefined): boolean {
  return !!errorMessage && errorMessage.includes('Chọn xưởng')
}

/** Xưởng gửi lên: tài khoản có xưởng thì để BE tự lấy (không gửi). */
export function workshopParam(userWorkshopId: string | null | undefined, picked: string): string | undefined {
  if (userWorkshopId) return undefined
  return picked || undefined
}

/** Chỉ gọi summary khi đã biết xưởng: tài khoản có xưởng, hoặc đã chọn xưởng (tránh 400 "Chọn xưởng để xem tồn chung"). */
export function canLoadSummary(userWorkshopId: string | null | undefined, picked: string): boolean {
  return !!userWorkshopId || !!picked
}
