import { describe, expect, it, vi } from 'vitest'
import { createBackStep, type BackStepWindow } from './backStep'

/** Lịch sử giả: lùi xong mới báo popstate, như trình duyệt. */
function setup() {
  const stack: unknown[] = [{ page: 'truoc' }, { page: 'nhap', __NA: true }]
  const moves: number[] = []
  let listeners: { fn: () => void; once: boolean }[] = []
  const history = {
    get state() { return stack[stack.length - 1] },
    pushState: (s: unknown) => { stack.push(s) },
    replaceState: (s: unknown) => { stack[stack.length - 1] = s },
    back: () => history.go(-1),
    go: (n: number) => {
      moves.push(n)
      stack.splice(stack.length + n)
      const now = listeners
      listeners = listeners.filter((l) => !l.once)
      now.forEach((l) => l.fn())
    },
  }
  const w = {
    history,
    addEventListener: (_: string, fn: () => void, o?: { once?: boolean }) => { listeners.push({ fn, once: !!o?.once }) },
  } as unknown as BackStepWindow
  return { step: createBackStep(() => w), history, stack, moves }
}

describe('nấc lịch sử chặn nút Back', () => {
  it('chèn một nấc, giữ state của Next, gọi lại không chèn thêm', () => {
    const { step, history, stack } = setup()
    step.add()
    step.add()
    expect(stack).toHaveLength(3)
    expect(history.state).toEqual({ page: 'nhap', __NA: true })
  })

  it('Back lùi khỏi nấc thì báo một lần, popstate khác không tính', () => {
    const { step, history } = setup()
    expect(step.popped()).toBe(false)
    step.add()
    history.back()
    expect(step.popped()).toBe(true)
    expect(step.popped()).toBe(false)
  })

  it('gỡ nấc xong mới rời màn, lịch sử không thừa nấc', () => {
    const { step, stack } = setup()
    step.add()
    const go = vi.fn(() => { expect(stack).toHaveLength(2) })
    step.drop(go)
    expect(go).toHaveBeenCalledTimes(1)
  })

  it('không có nấc thì rời luôn, không lùi lịch sử', () => {
    const { step, moves } = setup()
    const go = vi.fn()
    step.drop(go)
    expect(go).toHaveBeenCalledTimes(1)
    expect(moves).toEqual([])
  })

  it('về màn trước bằng một lần lùi, kể cả khi Next đã ghi đè state của nấc', () => {
    const { step, history, moves } = setup()
    step.add()
    history.replaceState({ page: 'nhap, da go focus' })
    step.goBack()
    expect(moves).toEqual([-2])
    expect(history.state).toEqual({ page: 'truoc' })
  })
})
