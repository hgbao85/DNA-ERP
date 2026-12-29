import { afterEach, describe, expect, it, vi } from 'vitest'
import { runGuarded, setLeaveGuard } from './leaveGuard'

describe('hỏi lại trước khi rời màn đang nhập dở', () => {
  afterEach(() => setLeaveGuard(null))

  it('không có bản nhập dở thì đi luôn; có thì chờ người dùng đồng ý', () => {
    const go = vi.fn()
    runGuarded(go)
    expect(go).toHaveBeenCalledTimes(1)

    let agreed: (() => void) | null = null
    setLeaveGuard((next) => { agreed = next })
    runGuarded(go)
    expect(go).toHaveBeenCalledTimes(1)
    agreed!()
    expect(go).toHaveBeenCalledTimes(2)

    setLeaveGuard(null)
    runGuarded(go)
    expect(go).toHaveBeenCalledTimes(3)
  })
})
