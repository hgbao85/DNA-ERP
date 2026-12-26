// 26/12/2026: kế hoạch xuất / bảng chuyền kiểm tải lỗi phải báo lỗi - trước đây bị nuốt thành danh sách rỗng, thủ kho thấy "không có vật tư nào".
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('./production-invoice-item', async (orig) => ({
  ...(await orig<typeof import('./production-invoice-item')>()),
  resolveProductionInvoiceRef: () => Promise.resolve({ productionInvoiceId: '411', itemId: '495' }),
}))
vi.mock('./core/http', () => ({ http: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), del: vi.fn() } }))

import { http } from './core/http'
import { getMaterialIssuePlan } from './material-issues-api'
import { getMaterialYieldIssuePlan } from './material-yield-issues-api'
import { getTransferCheckPieces } from './transfer-check-api'
import { getWeavingIssuePlan } from './weaving-issues-api'
import type { Sku } from '../types/sku'

const get = http.get as ReturnType<typeof vi.fn>
const sku = { id: '1', mfgProductId: '9', productionOrderId: '416' } as Sku

beforeEach(() => { get.mockReset() })

describe('kế hoạch xuất: lỗi tải không thành danh sách rỗng', () => {
  it.each([
    ['vật tư tiêu hao', () => getMaterialIssuePlan(sku, 'HAN')],
    ['vật tư thành phẩm', () => getMaterialYieldIssuePlan(sku)],
    ['đan', () => getWeavingIssuePlan(sku)],
    ['chuyền kiểm', () => getTransferCheckPieces(sku)],
  ])('%s', async (_ten, load) => {
    get.mockRejectedValue(new Error('mất mạng'))
    await expect(load()).rejects.toThrow('mất mạng')
  })

  it('vật tư tiêu hao: chỉ lấy đúng tổ', async () => {
    get.mockResolvedValue([{ materialId: '1', stage: 'HAN' }, { materialId: '2', stage: 'SON' }])
    expect(await getMaterialIssuePlan(sku, 'SON')).toEqual([{ materialId: '2', stage: 'SON' }])
  })
})
