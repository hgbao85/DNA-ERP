import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// 26/12/2026 (lỗi E8 + E13): thao tác ghi đã xong thì không được báo "thất bại" vì lượt tải lại hỏng, và số đỏ trên menu
// phải tải lại ngay. Vẽ Provider ở phía máy chủ để lấy đúng các hàm thao tác thật (không cần DOM).

const m = vi.hoisted(() => ({
  refresh: vi.fn(async () => {}),
  write: vi.fn(async () => ({ id: 'r1' })),
  getOne: vi.fn(),
}))

vi.mock('./AuthContext', () => ({ useAuth: () => ({ token: 't', user: { id: 1 } }) }))
vi.mock('./WorkQueueContext', () => ({ useWorkQueue: () => ({ refresh: m.refresh }) }))
vi.mock('../realtime/hooks', () => ({ useRealtimeRefetch: () => {} }))
vi.mock('../services/purchasing-api', () => ({
  getPurchaseProposals: vi.fn(async () => []),
  getPurchaseProposal: m.getOne,
  updateProposalItemApprovalFile: m.write,
  updateProposalItemOrderQty: m.write,
}))
vi.mock('../services/purchase-receipts-api', () => ({ createPurchaseReceipt: m.write, rejectPurchaseReceipt: m.write }))
vi.mock('../services/supplier-orders-api', () => ({
  approveSupplierOrder: m.write,
  cancelSupplierOrder: m.write,
  createSupplierOrder: m.write,
  removeSupplierOrderItem: m.write,
  reviseSupplierOrder: m.write,
  closeSupplierOrderShortage: m.write,
}))

import { InspectionProvider, useInspection } from './InspectionContext'

type Ctx = ReturnType<typeof useInspection>

function context(): Ctx {
  let captured: Ctx | undefined
  const Probe = () => {
    captured = useInspection()
    return null
  }
  renderToStaticMarkup(createElement(InspectionProvider, null, createElement(Probe)))
  return captured!
}

const actions: [string, (c: Ctx) => Promise<unknown>][] = [
  ['tạo đơn', c => c.createSupplierOrder('1', ['i'], ['p'])],
  ['Sếp đã duyệt', c => c.approveSupplierOrder('o', 'url', ['p'])],
  ['huỷ đơn', c => c.cancelSupplierOrder('o', 'lý do', ['p'])],
  ['gỡ dòng', c => c.removeSupplierOrderItem('o', 'i', ['p'])],
  ['thay phiếu', c => c.reviseSupplierOrder('o', 'lý do', ['p'])],
  ['đóng phần thiếu', c => c.closeSupplierOrderShortage('o', ['i'], 'lý do', ['p'])],
  ['sửa số mua', c => c.updateOrderQty('p', 'i', 120)],
  ['thay file phiếu ký', c => c.updateApprovalFile('p', 'i', 'url')],
]

beforeEach(() => {
  vi.clearAllMocks()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  m.getOne.mockResolvedValue({ id: 'p' })
})

describe('E13: ghi đã xong mà tải lại lỗi thì không ném lỗi', () => {
  it.each(actions)('%s', async (_label, run) => {
    m.getOne.mockRejectedValue(new Error('rớt mạng'))
    await expect(run(context())).resolves.toBeUndefined()
    expect(m.write).toHaveBeenCalledTimes(1)
  })

  it('nhập kho vẫn trả kết quả ghi', async () => {
    m.getOne.mockRejectedValue(new Error('rớt mạng'))
    await expect(context().receivePurchase({} as never, 'k', ['p'])).resolves.toEqual({ id: 'r1' })
  })

  it('ghi hỏng thì vẫn ném lỗi như cũ', async () => {
    m.write.mockRejectedValueOnce(new Error('đơn đã duyệt'))
    await expect(context().approveSupplierOrder('o', 'url', ['p'])).rejects.toThrow('đơn đã duyệt')
    expect(m.refresh).not.toHaveBeenCalled()
  })
})

describe('E8: thao tác đơn xong thì tải lại số nhắc việc ngay', () => {
  it.each(actions)('%s', async (_label, run) => {
    await run(context())
    expect(m.refresh).toHaveBeenCalledTimes(1)
  })
})
