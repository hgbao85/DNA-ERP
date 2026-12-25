import { useCallback, useSyncExternalStore } from 'react';

/** Mốc responsive dùng chung - gọn (drawer thay sidebar) và điện thoại (thẻ thay bảng). */
export const BREAKPOINT_COMPACT = 900;
export const BREAKPOINT_MOBILE = 640;

/** Câu truy vấn của mốc `maxWidth`: trừ 0,02 px để đúng bằng mốc vẫn là "không hẹp". */
export function maxWidthQuery(maxWidth: number): string {
  return `(max-width: ${maxWidth - 0.02}px)`;
}

/** Đọc ngay khổ màn hiện tại. Ngoài trình duyệt (dựng HTML sẵn, test) hoặc không có matchMedia: false = bố cục máy tính. */
export function readMaxWidth(
  maxWidth: number,
  win: Pick<Window, 'matchMedia'> | undefined = typeof window === 'undefined' ? undefined : window,
): boolean {
  if (!win || typeof win.matchMedia !== 'function') return false;
  return win.matchMedia(maxWidthQuery(maxWidth)).matches;
}

/**
 * true khi viewport hẹp hơn `maxWidth` px.
 *
 * Rà màn 23/12: trước đây `useState(false)` + `useEffect` nên lần vẽ ĐẦU luôn là bố cục máy tính rồi mới đổi. Khung `AppShell`
 * dựng 2 cây khác nhau cho máy tính / điện thoại, nên trên điện thoại màn con bị dựng 2 lần và gọi mọi API 2 lần mỗi lần mở app.
 * `useSyncExternalStore`: phần vẽ hẳn ở trình duyệt (khung sau đăng nhập) đọc khổ thật ngay lần đầu; phần có HTML dựng sẵn
 * (vd /guide) lúc hydrate vẫn dùng `false` rồi cập nhật như cũ, không lệch HTML máy chủ.
 */
export function useMaxWidth(maxWidth: number): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return () => {};
      const mql = window.matchMedia(maxWidthQuery(maxWidth));
      mql.addEventListener('change', onChange);
      return () => mql.removeEventListener('change', onChange);
    },
    [maxWidth],
  );
  return useSyncExternalStore(subscribe, () => readMaxWidth(maxWidth), () => false);
}

export const useIsCompact = () => useMaxWidth(BREAKPOINT_COMPACT);
export const useIsMobile = () => useMaxWidth(BREAKPOINT_MOBILE);
