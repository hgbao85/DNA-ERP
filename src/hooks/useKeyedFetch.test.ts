// 26/12/2026: số của bản ghi đang chọn - đổi bản ghi thì chờ, tải ngầm lỗi thì giữ số cũ.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { hooks } from '../utils/hookHarness.testutil'
import { useKeyedFetch } from './useKeyedFetch'

vi.mock('react', async (orig) => (await import('../utils/hookHarness.testutil')).mockReact(await orig()))

const tick = () => new Promise((r) => setTimeout(r, 0))
const load = vi.fn<(key: string) => Promise<string[]>>()
const useIt = (key: string | null) => useKeyedFetch(key, () => load(key!))
const show = (key: string | null) => hooks.render(() => useIt(key))
const settle = async (key: string | null) => { show(key); await tick(); return show(key) }

beforeEach(() => { hooks.reset(); load.mockReset(); vi.spyOn(console, 'error').mockImplementation(() => {}) })

describe('useKeyedFetch', () => {
  it('chưa chọn gì: không gọi, không đang tải', async () => {
    expect(await settle(null)).toMatchObject({ data: null, error: null, isLoading: false })
    expect(load).not.toHaveBeenCalled()
  })

  it('đổi sang bản ghi khác: đang tải, không giữ số của bản ghi trước', async () => {
    load.mockResolvedValueOnce(['A'])
    expect(await settle('a')).toMatchObject({ data: ['A'], isLoading: false })
    load.mockResolvedValueOnce(['B'])
    expect(show('b')).toMatchObject({ data: null, isLoading: true })
    await tick()
    expect(show('b')).toMatchObject({ data: ['B'], isLoading: false })
  })

  it('tải lại ngầm bị lỗi: giữ số đang hiện, không báo lỗi', async () => {
    load.mockResolvedValueOnce(['A'])
    const first = await settle('a')
    load.mockRejectedValueOnce(new Error('rớt mạng'))
    first.refetch()
    expect(await settle('a')).toMatchObject({ data: ['A'], error: null, isLoading: false })
  })

  it('lần đầu của bản ghi bị lỗi: báo lỗi, Thử lại được', async () => {
    load.mockResolvedValueOnce(['A'])
    await settle('a')
    load.mockRejectedValueOnce(new Error('rớt mạng'))
    const failed = await settle('b')
    expect(failed).toMatchObject({ data: null, error: 'rớt mạng', isLoading: false })
    load.mockResolvedValueOnce(['B'])
    failed.refetch()
    expect(await settle('b')).toMatchObject({ data: ['B'], error: null })
  })
})
