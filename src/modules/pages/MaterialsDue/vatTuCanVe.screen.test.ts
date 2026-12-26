// T3-10 (26/12/2026): bấm "Theo ngày" lần đầu phải ghi cả view và date trong đúng 1 lần đổi địa chỉ.
import { describe, expect, it, vi } from 'vitest'
import { byName, findAll, renderEl } from '../../../utils/reactTree.testutil'
import VatTuCanVePage from './VatTuCanVePage'

const h = vi.hoisted(() => ({ states: [] as unknown[], loading: false, replace: vi.fn(), search: '' }))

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
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: h.replace, push: () => {} }),
  usePathname: () => '/',
  useSearchParams: () => new URLSearchParams(h.search),
}))
vi.mock('../../../context/AuthContext', () => ({ useAuth: () => ({ user: null }) }))
vi.mock('../../../hooks/useMediaQuery', () => ({ useIsCompact: () => false, useIsMobile: () => false }))
vi.mock('../../../services/materials-due-api', () => ({ getMaterialsDue: () => null }))
vi.mock('./ThieuVatTuView', () => ({ default: () => null }))

function choose(view: string) {
  h.replace.mockClear()
  const page = renderEl({ type: VatTuCanVePage, props: {} })
  findAll(renderEl(page), byName('FilterPills'))[0].props.onChange(view)
  return h.replace.mock.calls.map((c) => new URLSearchParams(String(c[0]).split('?')[1] ?? ''))
}

describe('Vật tư cần về: đổi bộ lọc', () => {
  it('URL trống, bấm Theo ngày: 1 lần đổi địa chỉ có view=date và date', () => {
    h.search = 'm=x'
    const calls = choose('date')
    expect(calls).toHaveLength(1)
    expect(calls[0].get('view')).toBe('date')
    expect(calls[0].get('date')).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(calls[0].get('m')).toBe('x')
  })

  it('đã có ngày thì giữ ngày; đổi sang Tất cả chỉ đổi view', () => {
    h.search = 'date=2026-01-02'
    expect(choose('date')[0].get('date')).toBe('2026-01-02')
    expect(choose('all')[0].get('view')).toBe('all')
  })
})
