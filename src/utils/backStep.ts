/**
 * Nút Back của trình duyệt / điện thoại khi đang nhập dở: chèn một nấc lịch sử CÙNG địa chỉ, Back chỉ lùi khỏi nấc đó nên màn chưa bị
 * tháo và còn kịp hỏi. Dùng qua hooks/useBackGuard.ts.
 * Nhớ "đang có nấc" ở đây chứ không ghi dấu vào history.state: Next.js ghi đè state mỗi lần đổi địa chỉ (vd tự gỡ ?focus=) là mất dấu.
 */
export type BackStepWindow = Pick<Window, 'history' | 'addEventListener'>

export interface BackStep {
  add: () => void
  /** Gọi khi có popstate: true = vừa lùi khỏi nấc đã chèn. */
  popped: () => boolean
  /** Gỡ nấc rồi mới chạy `then` (lùi lịch sử là việc không xong ngay). Không có nấc thì chạy luôn. */
  drop: (then?: () => void) => void
  /** Về hẳn màn trước, lùi MỘT lần qua cả nấc: lùi hai lần liền nhau thì lần sau có thể bị huỷ khi Next.js đang vẽ lại màn. */
  goBack: () => void
}

export function createBackStep(getWindow: () => BackStepWindow): BackStep {
  let on = false
  return {
    add() {
      if (on) return
      on = true
      const { history } = getWindow()
      history.pushState({ ...history.state }, '') // giữ state của Next.js, thiếu thì nó tải lại trang
    },
    popped() {
      const was = on
      on = false
      return was
    },
    drop(then) {
      if (!on) { then?.(); return }
      on = false
      const w = getWindow()
      if (then) w.addEventListener('popstate', () => then(), { once: true })
      w.history.back()
    },
    goBack() {
      const steps = on ? -2 : -1
      on = false
      getWindow().history.go(steps)
    },
  }
}
