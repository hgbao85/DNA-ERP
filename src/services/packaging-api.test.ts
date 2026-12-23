import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('./core/http', () => ({ http: { get: vi.fn(), post: vi.fn() } }))
vi.mock('./production-invoice-item', () => ({
  resolveProductionInvoiceRef: vi.fn(async () => ({ productionInvoiceId: '7', itemId: '20' })),
}))
import { http } from './core/http'
import { ApiError } from './core/apiError'
import { getPackaging } from './packaging-api'
import type { Sku } from '../types/sku'

const get = vi.mocked(http.get)
const sku = {} as Sku

describe('getPackaging', () => {
  beforeEach(() => { get.mockReset() })
  it.each([404, 409])('BE trả %i (chưa có lệnh xưởng): coi như chưa có gì để đóng gói', async (code) => {
    get.mockRejectedValue(new ApiError('x', code, 'x'))
    expect(await getPackaging(sku)).toEqual({ totalQty: 0, packedQty: 0, remainingQty: 0 })
  })
  it.each([0, 403, 429, 502])('lỗi %i: ném ra, không giả thành số 0', async (code) => {
    get.mockRejectedValue(new ApiError('x', code, 'x'))
    await expect(getPackaging(sku)).rejects.toThrow('x')
  })
})
