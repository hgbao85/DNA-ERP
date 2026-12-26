import { describe, expect, it } from 'vitest'
import { inputToIssue, outputToMake, remainingToMake, toChanNhomItem } from './chanNhomModel'

const d = {
  recipeId: 'r1', outputMaterialId: 'o', outputMaterialCode: 'CN', outputMaterialName: 'Chân nhôm',
  requiredOutputQty: 120, onHandOutputQty: 72, shortfallOutputQty: 48,
  inputMaterialId: 'i', inputMaterialCode: 'TN', inputMaterialName: 'Thanh nhôm', requiredInputQty: 4,
}

describe('chanNhomModel (D11)', () => {
  it('còn xuất: lấy số BE, không trừ đã xuất lần nữa; BE cũ thì trừ', () => {
    expect(inputToIssue({ requiredInputQty: 4, inputToIssueQty: 4 }, 6)).toBe(4)
    expect(inputToIssue({ requiredInputQty: 10, inputToIssueQty: 0 }, 0)).toBe(0)
    expect(inputToIssue({ requiredInputQty: 10 }, 6)).toBe(4)
    expect(inputToIssue({ requiredInputQty: 4 }, 6)).toBe(0)
  })

  it('cần làm: lấy outputToMakeQty; BE cũ lấy phần thiếu; còn lại cộng lỗi, không âm', () => {
    expect(outputToMake({ shortfallOutputQty: 48, outputToMakeQty: 120 })).toBe(120)
    expect(outputToMake({ shortfallOutputQty: 48 })).toBe(48)
    expect(remainingToMake(120, 72, 12)).toBe(60)
    expect(remainingToMake(48, 72, 0)).toBe(0)
  })

  it('dựng dòng chân nhôm giữ 2 trường mới', () => {
    expect(toChanNhomItem({ ...d, outputToMakeQty: 120, inputToIssueQty: 4 }, '10', 'PI-1', ['CAT']))
      .toMatchObject({ productionInvoiceId: '10', piCode: 'PI-1', outputToMakeQty: 120, inputToIssueQty: 4, processSteps: ['CAT'] })
  })
})
