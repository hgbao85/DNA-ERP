// F1-F3 (26/12/2026): băng "Đã lưu..." theo đúng lượt tải lại, lỗi tải không theo sang tài khoản sau, sửa số mua / file phiếu ký
// đã ghi thì không báo thất bại. Dùng purchasing-api thật, chỉ giả tầng http.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { findAll, textOf } from '../utils/reactTree.testutil'
import { hooks } from '../utils/hookHarness.testutil'
import { InspectionProvider } from './InspectionContext'

const m = vi.hoisted(() => ({
  token: 'a',
  mobile: false,
  realtime: () => {},
  list: vi.fn(),
  getOne: vi.fn(),
  patch: vi.fn(async () => ({})),
  write: vi.fn(async () => ({})),
}))

vi.mock('react', async (orig) => (await import('../utils/hookHarness.testutil')).mockReact(await orig()))
vi.mock('./AuthContext', () => ({ useAuth: () => ({ token: m.token, user: { id: 1 } }) }))
vi.mock('./WorkQueueContext', () => ({ useWorkQueue: () => ({ refresh: async () => {} }) }))
vi.mock('../realtime/hooks', () => ({ useRealtimeRefetch: (_t: unknown, f: () => void) => { m.realtime = f } }))
vi.mock('../hooks/useMediaQuery', () => ({ useIsMobile: () => m.mobile }))
vi.mock('../services/core/http', () => ({
  PURCHASE_WRITE_TIMEOUT_MS: 45_000,
  http: { get: (url: string) => (url.includes('?') ? Promise.resolve([]) : m.getOne(url)), patch: m.patch, post: vi.fn(), put: vi.fn(), del: vi.fn() },
  withIdempotencyKey: vi.fn(),
}))
vi.mock('../services/core/getAllPages', () => ({ getAllPages: () => m.list() }))
vi.mock('../services/supplier-orders-api', () => ({ approveSupplierOrder: m.write }))

const settle = () => new Promise((r) => setTimeout(r, 0))
const render = () => hooks.render(() => InspectionProvider({ children: null }) as any)
const ctx = () => render().props.value
/** Chữ đang hiện trên băng đỏ (null = không có băng). */
const banner = (): string | null => {
  const el = findAll(render(), (n) => typeof n.type === 'function' && n.type.name === 'ActionErrorBanner')[0]
  // Gọi component băng để đọc đúng chữ người dùng thấy.
  const shown: any = el.type(el.props)
  return shown ? textOf(findAll(shown, (n) => n.type === 'span')[1]) : null
}

async function open() {
  ctx().requestProposals()
  render()
  await settle()
}

beforeEach(() => {
  hooks.reset()
  vi.clearAllMocks()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  m.token = 'a'
  m.mobile = false
  m.list.mockResolvedValue([])
  m.getOne.mockRejectedValue(new Error('rớt mạng'))
})

describe('F1: băng "Đã lưu nhưng chưa tải lại được"', () => {
  it('danh sách tự tải lại xong thì không còn băng', async () => {
    await open()
    await ctx().approveSupplierOrder('o', 'url', ['p'])
    await settle()
    expect(banner()).toBeNull()
  })

  it('tải lại cũng lỗi: bảo nhấn F5, tới lượt tải sau thành công thì tự mất', async () => {
    await open()
    m.list.mockRejectedValue(new Error('rớt mạng'))
    await ctx().approveSupplierOrder('o', 'url', ['p'])
    await settle()
    expect(banner()).toBe('Đã lưu. Danh sách chưa cập nhật - nhấn F5 để tải lại.')
    m.list.mockResolvedValue([])
    m.realtime()
    await settle()
    expect(banner()).toBeNull()
  })

  it('điện thoại: không nhắc F5; bấm đóng thì băng mất', async () => {
    await open()
    m.mobile = true
    m.list.mockRejectedValue(new Error('rớt mạng'))
    await ctx().approveSupplierOrder('o', 'url', ['p'])
    await settle()
    expect(banner()).toBe('Đã lưu. Danh sách chưa cập nhật - tải lại trang.')
    ctx().dismissActionError()
    expect(banner()).toBeNull()
  })
})

describe('F2: lỗi tải của tài khoản trước', () => {
  it('đổi tài khoản thì không còn thấy lỗi cũ', async () => {
    m.list.mockRejectedValue(new Error('máy chủ lỗi'))
    await open()
    expect(ctx().proposalsError).toBe('máy chủ lỗi')
    m.token = 'b'
    m.list.mockReturnValue(new Promise(() => {}))
    expect(ctx().proposalsError).toBeNull()
    expect(ctx().proposalsReady).toBe(false)
  })

  it('đổi tài khoản mà lượt tải sau lỗi: không hiện danh sách của người trước', async () => {
    m.list.mockResolvedValue([{ id: '1', status: 'NEW', createdAt: '2026-12-26T00:00:00Z', items: [] }])
    await open()
    expect(ctx().proposals).toHaveLength(1)
    m.token = 'b'
    m.list.mockRejectedValue(new Error('rớt mạng'))
    render()
    await settle()
    expect(ctx().proposals).toHaveLength(0)
    expect(ctx().proposalsError).toBe('rớt mạng')
  })

  it('cùng tài khoản, tải lại lỗi: vẫn giữ danh sách đang xem', async () => {
    m.list.mockResolvedValue([{ id: '1', status: 'NEW', createdAt: '2026-12-26T00:00:00Z', items: [] }])
    await open()
    m.list.mockRejectedValue(new Error('rớt mạng'))
    m.realtime()
    await settle()
    expect(ctx().proposals).toHaveLength(1)
  })

  it('lượt sau trả 403 thì xoá lỗi cũ', async () => {
    m.list.mockRejectedValue(new Error('máy chủ lỗi'))
    await open()
    m.list.mockRejectedValue(Object.assign(new Error('cấm'), { statusCode: 403 }))
    m.realtime()
    await settle()
    expect(ctx().proposalsError).toBeNull()
    expect(ctx().proposalsReady).toBe(true)
  })
})

describe('F3: ghi xong mà tải lại lỗi thì không báo thất bại', () => {
  it.each([
    ['sửa số mua', () => ctx().updateOrderQty('p', 'i', 120)],
    ['thay file phiếu ký', () => ctx().updateApprovalFile('p', 'i', 'url')],
  ])('%s', async (_label, run) => {
    await open()
    await expect(run()).resolves.toBeUndefined()
    await settle()
    expect(m.patch).toHaveBeenCalledTimes(1)
    expect(banner()).toBeNull()
  })

  it('ghi hỏng thì vẫn báo thất bại', async () => {
    await open()
    m.patch.mockRejectedValueOnce(new Error('đã khoá số mua'))
    await expect(ctx().updateOrderQty('p', 'i', 120)).rejects.toThrow('đã khoá số mua')
    expect(banner()).toBe('Sửa số mua thất bại: đã khoá số mua')
  })
})
