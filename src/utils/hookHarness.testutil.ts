// Dùng cho test môi trường node (không DOM): hook React chạy tay CÓ nhớ state giữa các lần vẽ (26/12/2026).
// Cách dùng: vi.mock('react', async (orig) => (await import('.../hookHarness.testutil')).mockReact(await orig()))
/* eslint-disable @typescript-eslint/no-explicit-any */

let slots: any[] = []
let cursor = 0
let pending: (() => void)[] = []

const changed = (a?: unknown[], b?: unknown[]) => !a || !b || a.length !== b.length || a.some((v, i) => !Object.is(v, b[i]))

function memo(make: () => unknown, deps?: unknown[]) {
  const i = cursor++
  if (!slots[i] || changed(slots[i].deps, deps)) slots[i] = { deps, value: make() }
  return slots[i].value
}

export const hooks = {
  reset() { slots = []; cursor = 0; pending = [] },
  /** Đặt trước giá trị state thứ `i` (đếm theo thứ tự gọi hook trong component). */
  set(i: number, value: unknown) { slots[i] = { value } },
  /** Vẽ 1 lần: gọi component rồi chạy các effect có deps đổi. */
  render<T>(component: () => T): T {
    cursor = 0
    pending = []
    const tree = component()
    for (const run of pending) run()
    return tree
  },
}

export function mockReact(actual: any) {
  const fake = {
    useState(init: unknown) {
      const i = cursor++
      if (!slots[i]) slots[i] = { value: typeof init === 'function' ? (init as () => unknown)() : init }
      return [slots[i].value, (next: unknown) => { slots[i].value = typeof next === 'function' ? (next as (p: unknown) => unknown)(slots[i].value) : next }]
    },
    useRef(init: unknown) {
      const i = cursor++
      if (!slots[i]) slots[i] = { current: init }
      return slots[i]
    },
    useMemo: (f: () => unknown, deps?: unknown[]) => memo(f, deps),
    useCallback: (f: unknown, deps?: unknown[]) => memo(() => f, deps),
    useEffect(run: () => void, deps?: unknown[]) {
      const i = cursor++
      if (!slots[i] || changed(slots[i].deps, deps)) {
        slots[i] = { deps }
        pending.push(run)
      }
    },
  }
  return { ...actual, ...fake, default: { ...actual, ...fake } }
}
