import { describe, expect, it } from 'vitest'
import { sharedLineOptions, sharedPoolInputIds, type SharedLineMaterial } from './sharedLineOptions'

const mat = (over: Partial<SharedLineMaterial> & { id: string | number; code: string }): SharedLineMaterial => ({
  isActive: true, steelSubGroup: null, warehouseCode: 'KHO-A', ...over,
})

const kindOf = () => null

describe('sharedPoolInputIds (AC13)', () => {
  it('chỉ lấy vật tư vào của công thức đã bật (có sharedPoolSince), id về chuỗi', () => {
    const ids = sharedPoolInputIds([
      { inputMaterialId: 1, sharedPoolSince: '2026-12-07T01:30:00Z' },
      { inputMaterialId: '2', sharedPoolSince: null },
      { inputMaterialId: 3 },
    ])
    expect([...ids]).toEqual(['1'])
  })
  it('null / rỗng → tập rỗng', () => {
    expect(sharedPoolInputIds(null).size).toBe(0)
    expect(sharedPoolInputIds([]).size).toBe(0)
  })
})

describe('sharedLineOptions (AC13: danh sách Dùng chung của phiếu xuất)', () => {
  const materials = [
    mat({ id: 1, code: 'SAT-PHI-6', steelSubGroup: 'PHI' }),
    mat({ id: 2, code: 'LA-TAM', steelSubGroup: 'LA' }),
    mat({ id: 3, code: 'SAT-CAY-HOP', steelSubGroup: 'HOP' }),
    mat({ id: 4, code: 'SAT-PHI-8', steelSubGroup: 'PHI' }),
    mat({ id: 5, code: 'BULONG' }),
  ]

  it('AC13: sắt phi / la tấm là vật tư vào của công thức đã bật → có trong danh sách', () => {
    const out = sharedLineOptions({ materials, scope: null, sharedPoolInputIds: new Set(['1', '2']), kindOf })
    expect(out.map(m => m.code)).toEqual(['BULONG', 'LA-TAM', 'SAT-PHI-6'])
  })

  it('AC13: sắt cây và sắt phi của công thức CHƯA bật → không có (xuất theo lệnh)', () => {
    const out = sharedLineOptions({ materials, scope: null, sharedPoolInputIds: new Set(['1']), kindOf })
    const codes = out.map(m => m.code)
    expect(codes).not.toContain('SAT-CAY-HOP')
    expect(codes).not.toContain('SAT-PHI-8')
    expect(codes).not.toContain('LA-TAM')
  })

  it('không truyền sharedPoolInputIds → mọi sắt bị loại, vật tư không phải sắt giữ luật cũ', () => {
    const out = sharedLineOptions({ materials, scope: null, kindOf })
    expect(out.map(m => m.code)).toEqual(['BULONG'])
  })

  it('sắt cây KHÔNG vào dù id nằm trong tập đã bật nếu không phải vật tư vào (id khác)', () => {
    const out = sharedLineOptions({ materials, scope: null, sharedPoolInputIds: new Set(['99']), kindOf })
    expect(out.map(m => m.code)).toEqual(['BULONG'])
  })

  it('luật cũ cho vật tư thường: ngưng hoạt động / không có kho bị bỏ; lọc theo kho mình hoặc có tồn ở kho mình', () => {
    const list = [
      mat({ id: 10, code: 'A', warehouseCode: 'KHO-A' }),
      mat({ id: 11, code: 'B', warehouseCode: 'KHO-B' }),
      mat({ id: 12, code: 'C', warehouseCode: 'KHO-B' }),
      mat({ id: 13, code: 'D', isActive: false, warehouseCode: 'KHO-A' }),
      mat({ id: 14, code: 'E', warehouseCode: null }),
    ]
    const out = sharedLineOptions({ materials: list, scope: 'KHO-A', stockedHereIds: new Set(['12']), kindOf })
    expect(out.map(m => m.code)).toEqual(['A', 'C'])
  })

  it('markedOnly: chỉ còn vật tư đánh dấu xuất dùng chung, kho khác vẫn phải có tồn ở kho mình', () => {
    const list = [
      mat({ id: 20, code: 'MANG-PE', sharedIssue: true }),
      mat({ id: 21, code: 'THUNG' }),
      mat({ id: 22, code: 'BANG-KEO', sharedIssue: true, warehouseCode: 'KHO-B' }),
      mat({ id: 23, code: 'SON-DAM', sharedIssue: true, warehouseCode: 'KHO-B' }),
    ]
    const out = sharedLineOptions({ materials: list, scope: 'KHO-A', stockedHereIds: new Set(['22']), markedOnly: true, kindOf })
    expect(out.map(m => m.code)).toEqual(['BANG-KEO', 'MANG-PE'])
  })

  it('materials null → mảng rỗng', () => {
    expect(sharedLineOptions({ materials: null, scope: null, kindOf })).toEqual([])
  })
})
