/**
 * UF5 - client `floor-entry-api` của Gói 2 (thống kê nhập sản lượng thay công nhân), kiểm theo HỢP ĐỒNG, không theo cách cài.
 * AC16: Idempotency-Key bắt buộc ở header, giữ nguyên khi bấm lại sau lỗi mạng, đổi khi nội dung / người làm đổi;
 * AC8 / AC10: `workerId` nằm trong thân; id đi qua đường dẫn được mã hoá.
 * Module chưa có (bản nền) thì nạp rỗng: ca đỏ vì "hàm chưa có", không vì lỗi biên dịch cả file.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createRetrySafeKey } from '../hooks/useRetrySafeKey'
import { ApiError } from './core/apiError'

vi.mock('./core/http', () => ({
  http: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), del: vi.fn() },
}))

import { http } from './core/http'

interface ReportBody {
  productionInvoiceId: string
  productionOrderId: string
  qty?: number
  pieceId?: string
  workerId: string
}

interface EntryApiContract {
  postEntryReport: (workstationId: string, data: ReportBody, idempotencyKey: string) => Promise<unknown>
  getEntryContext: (workstationId: string, p?: { productionInvoiceId?: string | null; workerId?: string | null }) => Promise<unknown>
  listEntryWorkers: (workshopId: string, stage: string) => Promise<unknown>
}

const MODULE_PATH = './floor-entry-api'

async function loadApi(): Promise<Partial<EntryApiContract>> {
  try {
    return (await import(/* @vite-ignore */ MODULE_PATH)) as Partial<EntryApiContract>
  } catch {
    return {}
  }
}

function need<K extends keyof EntryApiContract>(m: Partial<EntryApiContract>, name: K): EntryApiContract[K] {
  const f = m[name]
  if (typeof f !== 'function') throw new Error(`floor-entry-api.${String(name)} is not a function (hàm chưa có)`)
  return f as EntryApiContract[K]
}

const get = http.get as ReturnType<typeof vi.fn>
const post = http.post as ReturnType<typeof vi.fn>

beforeEach(() => {
  get.mockReset()
  post.mockReset()
  get.mockResolvedValue([])
  post.mockResolvedValue({})
})

const body: ReportBody = { productionInvoiceId: '7', productionOrderId: '9', pieceId: '4', qty: 5, workerId: 'u-1' }

describe('UF5 floor-entry-api - hợp đồng gửi', () => {
  it('AC16: Idempotency-Key đi ở header đúng nguyên văn, không lọt vào thân; thân giữ workerId', async () => {
    const api = await loadApi()
    await need(api, 'postEntryReport')('12', body, 'khoa-abc')
    expect(post).toHaveBeenCalledTimes(1)
    const [url, sent, cfg] = post.mock.calls[0] as [string, ReportBody, { headers: Record<string, string> }]
    expect(url).toBe('/floor/entry/workstations/12/reports')
    expect(cfg.headers['Idempotency-Key']).toBe('khoa-abc')
    expect(sent.workerId).toBe('u-1')
    expect(JSON.stringify(sent)).not.toContain('khoa-abc')
  })

  it('AC8: id máy có ký tự lạ được mã hoá trong đường dẫn (không phá URL)', async () => {
    const api = await loadApi()
    await need(api, 'postEntryReport')('a/b?c', body, 'k')
    expect(post.mock.calls[0][0]).toBe('/floor/entry/workstations/a%2Fb%3Fc/reports')
  })

  it('AC14: ngữ cảnh máy không gắn workerId / lệnh rỗng vào query', async () => {
    const api = await loadApi()
    await need(api, 'getEntryContext')('12', { productionInvoiceId: '', workerId: '' })
    await need(api, 'getEntryContext')('12', { productionInvoiceId: '7', workerId: 'u 1' })
    expect(get).toHaveBeenNthCalledWith(1, '/floor/entry/workstations/12/context')
    expect(get).toHaveBeenNthCalledWith(2, '/floor/entry/workstations/12/context?productionInvoiceId=7&workerId=u+1')
  })

  it('AC8: danh sách công nhân gọi đúng xưởng + tổ', async () => {
    const api = await loadApi()
    await need(api, 'listEntryWorkers')('3', 'PHOI')
    expect(get).toHaveBeenCalledWith('/floor/entry/workers?workshopId=3&stage=PHOI')
  })
})

describe('UF5 floor-entry-api - giữ khoá khi bấm lại (AC16, CĐ-T6)', () => {
  /** Mô phỏng nút Lưu: lấy khoá theo nội dung, gửi, báo kết quả cho bộ giữ khoá (như MachineEntry). */
  async function press(api: Partial<EntryApiContract>, rk: ReturnType<typeof createRetrySafeKey>, b: ReportBody) {
    const send = need(api, 'postEntryReport')
    const key = rk.take({ workstationId: '12', ...b })
    try {
      await send('12', b, key)
      rk.settle()
    } catch (e) {
      rk.settle(e)
    }
    return key
  }
  const keyOfCall = (i: number) => (post.mock.calls[i][2] as { headers: Record<string, string> }).headers['Idempotency-Key']

  it('mất mạng (statusCode 0) rồi bấm lại cùng nội dung: CÙNG khoá; thành công thì lần sau khoá mới', async () => {
    const api = await loadApi()
    const rk = createRetrySafeKey()
    post.mockRejectedValueOnce(new ApiError('Mất kết nối', 0, 'Network'))
    const k1 = await press(api, rk, body)
    const k2 = await press(api, rk, body)
    expect(k2).toBe(k1)
    expect(keyOfCall(0)).toBe(keyOfCall(1))
    const k3 = await press(api, rk, body)
    expect(k3).not.toBe(k1)
  })

  it('đổi người làm (cùng máy, cùng số) rồi bấm lại: KHOÁ MỚI - không dùng lại khoá của người khác (422 Q3)', async () => {
    const api = await loadApi()
    const rk = createRetrySafeKey()
    post.mockRejectedValueOnce(new ApiError('Mất kết nối', 0, 'Network'))
    const k1 = await press(api, rk, body)
    const k2 = await press(api, rk, { ...body, workerId: 'u-2' })
    expect(k2).not.toBe(k1)
  })

  it('đổi số rồi bấm lại: khoá mới; lỗi 400 nghiệp vụ: lần sau khoá mới', async () => {
    const api = await loadApi()
    const rk = createRetrySafeKey()
    post.mockRejectedValueOnce(new ApiError('Mất kết nối', 0, 'Network'))
    const k1 = await press(api, rk, body)
    const k2 = await press(api, rk, { ...body, qty: 6 })
    expect(k2).not.toBe(k1)
    post.mockRejectedValueOnce(new ApiError('Chọn công nhân đã làm', 400, 'BadRequestException'))
    const k3 = await press(api, rk, { ...body, qty: 6 })
    expect(k3).not.toBe(k2)
    const k4 = await press(api, rk, { ...body, qty: 6 })
    expect(k4).not.toBe(k3)
  })
})
