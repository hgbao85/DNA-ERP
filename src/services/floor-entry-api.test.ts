import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('./core/http', () => ({
  http: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), del: vi.fn() },
}))

import { http } from './core/http'
import {
  getEntryContext, getEntryScope, listEntryRecent, listEntrySteelToReceive, receiveEntrySteel, listEntryWorkers, listEntryWorkstations, postEntryReport,
} from './floor-entry-api'

const get = http.get as ReturnType<typeof vi.fn>
const post = http.post as ReturnType<typeof vi.fn>

beforeEach(() => {
  get.mockReset()
  post.mockReset()
  get.mockResolvedValue([])
  post.mockResolvedValue({})
})

describe('floor-entry-api', () => {
  it('scope gọi đúng đường dẫn', async () => {
    await getEntryScope()
    expect(get).toHaveBeenCalledWith('/floor/entry/scope')
  })

  it('danh sách máy / công nhân / lần nhập gần đây kèm xưởng + tổ', async () => {
    await listEntryWorkstations('3', 'PHOI')
    await listEntryWorkers('3', 'HAN')
    await listEntryRecent('3', 'SON')
    await listEntryRecent('3', 'SON', 5)
    expect(get).toHaveBeenNthCalledWith(1, '/floor/entry/workstations?workshopId=3&stage=PHOI')
    expect(get).toHaveBeenNthCalledWith(2, '/floor/entry/workers?workshopId=3&stage=HAN')
    expect(get).toHaveBeenNthCalledWith(3, '/floor/entry/recent?workshopId=3&stage=SON&limit=20')
    expect(get).toHaveBeenNthCalledWith(4, '/floor/entry/recent?workshopId=3&stage=SON&limit=5')
  })

  it('ngữ cảnh máy: chỉ gắn lệnh / công nhân khi có', async () => {
    await getEntryContext('12')
    await getEntryContext('12', { productionInvoiceId: '7', workerId: 'u-1' })
    await getEntryContext('12', { productionInvoiceId: null, workerId: null })
    expect(get).toHaveBeenNthCalledWith(1, '/floor/entry/workstations/12/context')
    expect(get).toHaveBeenNthCalledWith(2, '/floor/entry/workstations/12/context?productionInvoiceId=7&workerId=u-1')
    expect(get).toHaveBeenNthCalledWith(3, '/floor/entry/workstations/12/context')
  })

  it('báo sản lượng: gửi workerId trong thân và Idempotency-Key trong header', async () => {
    const body = { productionInvoiceId: '7', productionOrderId: '9', pieceId: '4', qty: 5, workerId: 'u-1' }
    await postEntryReport('12', body, 'khoa-1')
    expect(post).toHaveBeenCalledWith('/floor/entry/workstations/12/reports', body, { headers: { 'Idempotency-Key': 'khoa-1' } })
  })

  it('nhận sắt: danh sách theo xưởng, nhận kèm số cây thực nhận', async () => {
    await listEntrySteelToReceive('3')
    await receiveEntrySteel('55', { workshopId: '3', receivedBarCount: 8 })
    expect(get).toHaveBeenCalledWith('/floor/entry/steel-to-receive?workshopId=3')
    expect(post).toHaveBeenCalledWith('/floor/entry/steel-issues/55/receive', { workshopId: '3', receivedBarCount: 8 })
  })
})
