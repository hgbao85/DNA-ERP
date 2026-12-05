/** 05/12 (V10): chọn tab con của Phân phối nội bộ từ tham số `sub` trên URL.
 *  `sub` không thuộc tab được phép của kho đó (hoặc thiếu) thì về tab mặc định (tab đầu). */
export function pickSubTab<T extends string>(urlSub: string | null | undefined, allowed: readonly T[]): T {
  if (urlSub && (allowed as readonly string[]).includes(urlSub)) return urlSub as T
  return allowed[0]
}
