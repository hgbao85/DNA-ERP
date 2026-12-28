'use client'

import { Component, type ReactNode } from 'react'
import ScreenError from './ScreenError'

interface Props {
  /** Đổi giá trị (vd chuyển mục menu) thì bỏ màn báo lỗi, vẽ lại nội dung. */
  resetKey?: string
  children: ReactNode
}
interface State { error: Error | null; resetKey?: string }

/**
 * Chặn lỗi hiển thị trong vùng nội dung (28/12/2026): một màn hỏng thì chỉ vùng đó báo lỗi, menu và nút Đăng xuất vẫn dùng được.
 * Trước đây một lỗi khi vẽ làm trắng cả trang.
 */
export default class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null, resetKey: this.props.resetKey }

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error }
  }

  static getDerivedStateFromProps(props: Props, state: State): Partial<State> | null {
    return props.resetKey === state.resetKey ? null : { error: null, resetKey: props.resetKey }
  }

  componentDidCatch(error: Error) {
    console.error('Lỗi hiển thị màn hình:', error)
  }

  render() {
    if (!this.state.error) return this.props.children
    return <ScreenError error={this.state.error} onRetry={() => this.setState({ error: null })} />
  }
}
