import { describe, expect, it } from 'vitest'
import type { BeProductionBatchPlan, BeProductionOrderSummary } from '../../../services/production-batches-api'
import type { BeMaterialYieldRecipeDemandItem } from '../../../services/material-yield-recipe-production-api'
import { buildManualPiRows, chanNhomLine, vatTuTpKey, vatTuTpLine } from './manualEntryModel'

const order = (id: string, piId: string, piCode: string) =>
  ({ id, productionInvoiceId: piId, piCode, poNumber: `PO-${id}` }) as unknown as BeProductionOrderSummary

const plan = (items: { pieceId: string; pieceName: string }[]) =>
  ({
    salesOrderCode: 'SO-1', productName: 'Ghế J55', poNumber: 'PO', quantity: 10,
    items: items.map((i) => ({
      pieceId: i.pieceId, pieceCode: i.pieceId, pieceName: i.pieceName, plannedQty: 10, awaitingQcQty: 0, passedQty: 3,
      rawMaterialOnHand: null, processSteps: [], stepProgress: [], qtyPerPiece: null,
    })),
  }) as unknown as BeProductionBatchPlan

const demand = (recipeId: string, required: number): BeMaterialYieldRecipeDemandItem => ({
  recipeId, outputMaterialId: 'o', outputMaterialCode: 'CN', outputMaterialName: 'Chân nhôm',
  requiredOutputQty: required, onHandOutputQty: 0, shortfallOutputQty: required,
  inputMaterialId: 'i', inputMaterialCode: 'TN', inputMaterialName: 'Thanh nhôm', requiredInputQty: 2,
})

describe('buildManualPiRows', () => {
  it('lệnh có mảnh vật tư thành phẩm: mỗi SKU một nhóm mảnh, giữ thứ tự lệnh', () => {
    const rows = buildManualPiRows(
      [order('1', '10', 'PI-2026-001'), order('2', '10', 'PI-2026-001'), order('3', '11', 'PI-2026-002')],
      { '1': plan([{ pieceId: 'a', pieceName: 'Pat' }]), '2': plan([{ pieceId: 'a', pieceName: 'Pat' }]) },
      new Map(),
      new Map(),
    )
    expect(rows.map((r) => r.productionInvoiceId)).toEqual(['10'])
    expect(rows[0].vatTuTp.map((v) => vatTuTpKey(v))).toEqual(['1:a', '2:a'])
    expect(rows[0].piCode).toBe('PI-2026-001')
    // 26/12/2026: đầu trang chi tiết ghi mã lệnh, không ghi mã đơn (2 lệnh cùng đơn trông giống nhau).
    expect(rows[0].vatTuTp.map((v) => v.poNumber)).toEqual(['PI-2026-001', 'PI-2026-001'])
  })

  it('chân nhôm: bỏ công thức tồn chung và dòng số cần 0; lệnh chỉ có chân nhôm vẫn hiện', () => {
    const recipes = new Map([
      ['r1', { id: 'r1', processSteps: ['CAT' as const] }],
      ['r2', { id: 'r2', sharedPoolSince: '2026-12-07', processSteps: ['CAT' as const] }],
    ])
    const rows = buildManualPiRows(
      [order('1', '10', 'PI-2026-001')],
      {},
      new Map([['10', [demand('r1', 5), demand('r2', 9), demand('r1', 0)]]]),
      recipes,
    )
    expect(rows).toHaveLength(1)
    expect(rows[0].chanNhom).toHaveLength(1)
    expect(rows[0].chanNhom[0]).toMatchObject({ recipeId: 'r1', requiredOutputQty: 5, processSteps: ['CAT'], piCode: 'PI-2026-001' })
  })

  it('lệnh không có gì để nhập thì bỏ; dữ liệu chưa tải thì rỗng', () => {
    expect(buildManualPiRows([order('1', '10', 'PI-1')], {}, new Map(), new Map())).toEqual([])
    expect(buildManualPiRows([], null, null, new Map())).toEqual([])
  })
})

describe('chữ dòng', () => {
  it('mảnh và chân nhôm', () => {
    expect(vatTuTpLine({ pieceName: 'Pat', productName: 'Ghế J55', plannedQty: 10, passedQty: 3 })).toBe('Pat · Ghế J55 · đạt 3/10')
    expect(chanNhomLine({ outputMaterialName: 'Chân nhôm', shortfallOutputQty: 20 })).toBe('Chân nhôm · còn thiếu 20')
    expect(chanNhomLine({ outputMaterialName: 'Chân nhôm', shortfallOutputQty: -2 })).toBe('Chân nhôm · còn thiếu 0')
  })
})
