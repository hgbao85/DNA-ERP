/**
 * Khoá của bản ghi đang mở chi tiết trên URL (vd ?m=sales&p=orders&po=<id>) - để Back/F5/gửi link mở đúng chi tiết.
 * Đổi màn (`p`), phân hệ (`m`) hoặc tab lọc (`filter`) thì phải bỏ, không thì màn sau tự mở chi tiết của màn trước.
 */
export const DETAIL_KEYS = ['po', 'sku', 'pi', 'order'] as const
export type DetailKey = (typeof DETAIL_KEYS)[number]

const SCREEN_KEYS = new Set(['p', 'm', 'filter'])

/** Query mới sau khi đặt `key` = `next` (null = bỏ). */
export function queryWith(currentQuery: string, key: string, next: string | null): string {
  const params = new URLSearchParams(currentQuery)
  // `m`: page.tsx đặt lại cùng giá trị lúc nạp trang (F5/link thông báo) - chỉ bỏ chi tiết khi phân hệ ĐỔI thật.
  // `filter`: Tổng hợp chờ duyệt chỉ có chi tiết SKU; `p`: bấm lại chính mục menu đang mở = về danh sách.
  const leavesScreen = SCREEN_KEYS.has(key) && (key !== 'm' || (params.get('m') !== null && params.get('m') !== next))
  if (leavesScreen) for (const k of DETAIL_KEYS) params.delete(k)
  if (next === null) params.delete(key)
  else params.set(key, next)
  return params.toString()
}
