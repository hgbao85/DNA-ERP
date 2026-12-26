// S6 (26/12/2026): BE cho giao dịch chạy tới 30 giây, FE không được bỏ cuộc ở trần chung 20 giây.
import { describe, expect, it, vi } from 'vitest'
import { http, PURCHASE_WRITE_TIMEOUT_MS } from './core/http'
import { changePiWorkshop } from './production-invoices-api'
import { updateProposalItemApprovalFile } from './purchasing-api'

vi.mock('./core/http', () => ({
  PURCHASE_WRITE_TIMEOUT_MS: 45_000,
  http: { patch: vi.fn(async () => { throw new Error('dừng') }), get: vi.fn(), post: vi.fn(), put: vi.fn(), del: vi.fn() },
  withIdempotencyKey: vi.fn(),
}))

describe('trần chờ khi đổi xưởng / thay file phiếu ký', () => {
  it('đổi xưởng', async () => {
    await expect(changePiWorkshop('1', '2', 'lý do')).rejects.toThrow('dừng')
    expect(http.patch).toHaveBeenLastCalledWith('/production-invoices/1/workshop', { workshopId: '2', reason: 'lý do' }, { timeout: PURCHASE_WRITE_TIMEOUT_MS })
  })
  it('thay file phiếu ký', async () => {
    await expect(updateProposalItemApprovalFile('3', '4', null)).rejects.toThrow('dừng')
    expect(http.patch).toHaveBeenLastCalledWith('/purchase-proposals/3/items/4/approval-file', { approvalFileUrl: null }, { timeout: PURCHASE_WRITE_TIMEOUT_MS })
  })
})
