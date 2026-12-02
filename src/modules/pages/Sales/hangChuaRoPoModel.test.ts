import { describe, expect, it } from 'vitest'
import { assignProblem, assignTotal } from './hangChuaRoPoModel'

const cands = [
  { salesOrderItemId: '1', poCode: 'PO-A', roomQty: 4, canAssign: true },
  { salesOrderItemId: '2', poCode: 'PO-B', roomQty: 10, canAssign: true },
  { salesOrderItemId: '3', poCode: 'PO-C', roomQty: 10, canAssign: false },
]

describe('hàng chưa rõ PO - gán (lượt 6c)', () => {
  it('cộng số bộ đang gõ, ô trống / sai tính 0', () => {
    expect(assignTotal({ '1': '4', '2': '2', '3': '' })).toBe(6)
    expect(assignTotal({ '1': 'x' })).toBe(0)
  })

  it('chia 1 ô cho nhiều PO được (câu 2b)', () => {
    expect(assignProblem({ '1': '4', '2': '2' }, 6, cands)).toBeNull()
  })

  it('chặn: vượt số ở ô, vượt số PO còn nhận, PO không phụ trách, chưa nhập, số sai', () => {
    expect(assignProblem({ '1': '4', '2': '3' }, 6, cands)).toBe('Ô này chỉ có 6 bộ chưa rõ PO')
    expect(assignProblem({ '1': '5' }, 6, cands)).toBe('PO PO-A chỉ còn nhận 4 bộ')
    expect(assignProblem({ '3': '1' }, 6, cands)).toBe('Có PO bạn không phụ trách')
    expect(assignProblem({}, 6, cands)).toBe('Nhập số bộ gán cho ít nhất 1 PO')
    expect(assignProblem({ '1': '1.5' }, 6, cands)).toBe('Số bộ phải là số nguyên không âm')
  })
})
