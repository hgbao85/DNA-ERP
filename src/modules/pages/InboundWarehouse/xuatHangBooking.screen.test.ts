// T3-18 (26/12/2026): đang tải thì không được báo "không có booking".
import { describe, expect, it, vi } from 'vitest'
import { byName, findAll } from '../../../utils/reactTree.testutil'
import XuatHangBookingSection from './XuatHangBookingSection'

const h = vi.hoisted(() => ({ states: [] as unknown[], loading: false }))

// Hook React chạy tay: mỗi lần useState lấy giá trị kế tiếp trong hàng đợi `states`, hết thì dùng giá trị đầu.
vi.mock('react', async (orig) => {
  const actual = await orig<typeof import('react')>()
  const fake = {
    useState: (init: unknown) => [h.states.length ? h.states.shift() : typeof init === 'function' ? (init as () => unknown)() : init, () => {}],
    useEffect: () => {},
    useMemo: (f: () => unknown) => f(),
    useCallback: (f: unknown) => f,
    useRef: (v: unknown) => ({ current: v }),
  }
  return { ...actual, ...fake, default: { ...actual, ...fake } }
})
vi.mock('../../../hooks/useFetch', () => ({
  useFetch: (fn: () => unknown) => ({ data: fn(), isLoading: h.loading, error: null, refetch: () => {}, mutate: () => {} }),
}))
vi.mock('../../../services/booking-shipments-api', () => ({
  getBookingsToShip: () => null, reserveShipSlipCode: vi.fn(), shipBooking: vi.fn(),
}))
vi.mock('../../../realtime/hooks', () => ({ useRealtimeRefetch: () => {} }))
vi.mock('./viTriKho/BookingLoadPanel', () => ({ default: () => null }))
vi.mock('../../../services/vi-tri-kho-api', () => ({ getPickList: vi.fn() }))
vi.mock('../../../hooks/useViTriKhoEnabled', () => ({ useViTriKhoEnabled: () => false }))
vi.mock('../../../services/uploads-api', () => ({ uploadDocument: vi.fn() }))

const count = (name: string) => findAll(XuatHangBookingSection(), byName(name)).length

describe('Xuất hàng theo booking', () => {
  it('đang tải: hiện đang tải, không hiện câu rỗng', () => {
    h.loading = true
    expect(count('EmptyState')).toBe(0)
    expect(count('LoadingState')).toBe(1)
  })
  it('tải xong mà rỗng: hiện câu rỗng', () => {
    h.loading = false
    expect(count('EmptyState')).toBe(1)
    expect(count('LoadingState')).toBe(0)
  })
})
