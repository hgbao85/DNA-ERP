/**
 * Đang nhập dở mà rời màn thì hỏi lại. Màn có bản nhập dở (hiện là "Nhập bảng cắt") đăng ký `setLeaveGuard`; mọi thao tác rời màn
 * (mục menu, thông báo, đăng xuất, về màn Giám đốc) gọi qua `runGuarded`.
 */
type Guard = (go: () => void) => void

let guard: Guard | null = null

export function setLeaveGuard(next: Guard | null) {
  guard = next
}

export function runGuarded(go: () => void) {
  if (guard) guard(go)
  else go()
}
