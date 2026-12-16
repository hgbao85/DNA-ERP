/**
 * Tin "cần chuyển hàng" mang mã kho nguồn trong đường dẫn (tham số `kho`). Người giữ nhiều kho mà đang làm ở kho khác
 * thì màn Xuất theo đơn hàng không hiện hàng đó: hàm này cho biết cần nhắc gì.
 */
export type XuatKhoLinkHint = { kind: 'none' } | { kind: 'switch'; code: string } | { kind: 'no-access'; code: string }

export function xuatKhoLinkHint(
  linkKho: string | null | undefined,
  activeScope: string | null | undefined,
  scopes: readonly string[] | null | undefined,
): XuatKhoLinkHint {
  if (!linkKho || linkKho === activeScope) return { kind: 'none' }
  if (scopes?.includes(linkKho)) return { kind: 'switch', code: linkKho }
  return { kind: 'no-access', code: linkKho }
}
