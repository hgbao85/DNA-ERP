import { describe, expect, it } from 'vitest'
import ErrorBoundary from './ErrorBoundary'

describe('ErrorBoundary', () => {
  const err = new Error('hỏng')

  it('có lỗi thì giữ màn báo lỗi khi vẽ lại cùng mục', () => {
    expect(ErrorBoundary.getDerivedStateFromError(err)).toEqual({ error: err })
    expect(ErrorBoundary.getDerivedStateFromProps({ resetKey: 'a', children: null }, { error: err, resetKey: 'a' })).toBeNull()
  })

  it('chuyển mục menu thì bỏ lỗi', () => {
    expect(ErrorBoundary.getDerivedStateFromProps({ resetKey: 'b', children: null }, { error: err, resetKey: 'a' })).toEqual({ error: null, resetKey: 'b' })
  })
})
