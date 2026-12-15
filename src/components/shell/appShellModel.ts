// Dữ liệu + hàm thuần của khung dùng chung các phân hệ (gói 3 rà giao diện 11/12/2026). Có test: appShellModel.test.ts.

/** Màu nhấn + tên của từng phân hệ - dùng chung cho khung (AppShell) và trang chọn phân hệ, mỗi phân hệ 1 màu riêng.
 *  Chỉ dùng biến màu có sẵn trong theme-palette.css (có bản giao diện tối). */
export type ModuleKey =
  | 'boss' | 'sales' | 'production_plan' | 'purchasing' | 'inbound_warehouse' | 'production' | 'admin'
  | 'materials_manager' | 'weaving_coordination'

/** `solid`: nền đặc cho nút chính / ô đang chọn có chữ trắng - không đổi ở giao diện tối (fg sáng lên nên không dùng làm nền chữ trắng). */
export interface ModuleMeta { title: string; fg: string; bg: string; solid: string }

export const MODULE_META: Record<ModuleKey, ModuleMeta> = {
  boss:                 { title: 'Giám đốc',       fg: 'var(--fg-2e7d32)', bg: 'var(--bg-e8f5e9)', solid: 'var(--bg-2e7d32)' },
  sales:                { title: 'Bán hàng',       fg: 'var(--fg-1565c0)', bg: 'var(--bg-e3f2fd)', solid: 'var(--bg-1565c0)' },
  production_plan:      { title: 'Kế hoạch SX',    fg: 'var(--fg-0e7490)', bg: 'var(--bg-cffafe)', solid: 'var(--bg-0e7490)' },
  purchasing:           { title: 'Mua hàng',       fg: 'var(--fg-4527a0)', bg: 'var(--bg-ede7f6)', solid: 'var(--bg-4527a0)' },
  inbound_warehouse:    { title: 'Kho',            fg: 'var(--fg-b45309)', bg: 'var(--bg-fef3c7)', solid: 'var(--bg-b45309)' },
  production:           { title: 'Sản xuất',       fg: 'var(--fg-bf360c)', bg: 'var(--bg-fff3e0)', solid: 'var(--bg-bf360c)' },
  admin:                { title: 'Quản trị',       fg: 'var(--fg-3949ab)', bg: 'var(--bg-e8eaf6)', solid: 'var(--bg-3949ab)' },
  materials_manager:    { title: 'Quản lý vật tư', fg: 'var(--fg-ad1457)', bg: 'var(--bg-fce4ec)', solid: 'var(--bg-ad1457)' },
  weaving_coordination: { title: 'Điều phối đan',  fg: 'var(--fg-0277bd)', bg: 'var(--bg-e1f5fe)', solid: 'var(--bg-0277bd)' },
}

export const DEFAULT_MODULE_SUB = 'Đông Nam Á Corp'

export interface ShellNavItemBase { id: string; label: string; badge?: number }
export interface ShellNavGroupBase<I extends ShellNavItemBase = ShellNavItemBase> { key: string; label?: string; items: I[] }

/** Có mục nào có số đỏ > 0 -> chấm đỏ trên nút menu điện thoại. */
export function hasAnyBadge(groups: ShellNavGroupBase[]): boolean {
  return groups.some(g => g.items.some(i => (i.badge ?? 0) > 0))
}

/** Mục đang chọn (tên trang hiện trên thanh trên điện thoại). */
export function findNavItem<I extends ShellNavItemBase>(groups: ShellNavGroupBase<I>[], id: string): I | undefined {
  for (const g of groups) {
    const hit = g.items.find(i => i.id === id)
    if (hit) return hit
  }
  return undefined
}

/** Tên hiện ở chân menu: họ và tên đặt trùng nhau (vd "qlsx qlsx") thì chỉ hiện một lần (rà giao diện 14/12/2026). */
export function displayName(name?: string | null): string {
  const words = (name ?? '').trim().split(/\s+/).filter(Boolean)
  if (words.length >= 2 && words.length % 2 === 0) {
    const half = words.length / 2
    const a = words.slice(0, half).join(' ')
    if (a === words.slice(half).join(' ')) return a
  }
  return words.join(' ')
}

/** Chữ tắt trong ô tròn ở chân menu: 2 chữ đầu của TỪ CUỐI tên (giữ cách cũ của các khung). */
export function initialsOf(name?: string | null): string {
  const last = (name ?? '').trim().split(/\s+/).pop() ?? ''
  return last.substring(0, 2).toUpperCase()
}
