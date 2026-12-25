/**
 * Trang nào hỏi định kỳ số thông báo chưa đọc (`/notifications/unread-count`) và số việc chờ (`/me/work-queue`).
 *
 * Rà màn 23/12: 2 bộ hỏi này gắn ở `app/layout.tsx` nên chạy ở MỌI trang, kể cả màn công nhân `/floor` (không có chuông, không
 * có menu số đỏ), trang hướng dẫn mở ở tab riêng và trang đăng nhập. Mỗi trang đó tốn 2 lần gọi lúc mở + 1 lần mỗi 30–120 giây
 * vô ích, và cộng vào trần 100 lần gọi / phút / người của BE.
 */
const NO_SHELL_POLL_PATHS = ['/floor', '/login', '/guide', '/demo-ton-kho'] as const;

/** Chưa biết đường dẫn (ngoài router, test) thì giữ như cũ: có hỏi. */
export function shellPollingEnabled(pathname: string | null | undefined): boolean {
  if (!pathname) return true;
  return !NO_SHELL_POLL_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}
