'use client'

import type { ButtonHTMLAttributes, CSSProperties, ReactNode } from 'react'

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger'
export type ButtonSize = 'sm' | 'md' | 'lg'

/**
 * Nút dùng chung (chuẩn C2, rà giao diện 14/12/2026).
 * - primary: nền màu phân hệ (--module-accent, AppShell đặt; ngoài khung thì xanh dương), chữ trắng. Mỗi vùng tối đa 1 nút.
 * - secondary: nền trắng, viền mảnh. ghost: chỉ chữ màu nhấn. danger: chữ + viền đỏ (nền đỏ đặc chỉ trong hộp xác nhận).
 * - Cỡ: sm 32 px (trong bảng / thẻ), md 36 px (đầu trang / hàng lọc), lg 44 px (điện thoại, nút chính cuối form).
 * - Đang khoá: nền xám nhạt, chữ nhạt, con trỏ cấm (rõ là khoá, không giống nút phụ).
 */
/** Nền đặc màu phân hệ cho nút có chữ trắng - giữ nguyên ở giao diện tối (--module-accent thì sáng lên để làm chữ). */
export const ACCENT_SOLID = 'var(--module-accent-solid, var(--bg-2563eb))'

export function buttonStyle(variant: ButtonVariant = 'secondary', size: ButtonSize = 'md', disabled = false): CSSProperties {
  const h = size === 'sm' ? 32 : size === 'lg' ? 44 : 36
  const base: CSSProperties = {
    display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: h,
    padding: size === 'sm' ? '0 10px' : '0 14px', fontSize: size === 'sm' ? 12 : 13, fontWeight: 600, lineHeight: 1.2,
    borderRadius: 8, border: '1px solid transparent', cursor: disabled ? 'not-allowed' : 'pointer', whiteSpace: 'nowrap',
    textDecoration: 'none', transition: 'background .12s, border-color .12s',
  }
  if (disabled) return { ...base, background: 'var(--surface2)', color: 'var(--text3)', borderColor: 'var(--border)' }
  switch (variant) {
    case 'primary': return { ...base, background: ACCENT_SOLID, color: '#fff' }
    case 'ghost': return { ...base, background: 'transparent', color: 'var(--module-accent, var(--blue))', paddingLeft: 8, paddingRight: 8 }
    case 'danger': return { ...base, background: 'var(--surface)', color: 'var(--red)', borderColor: 'var(--red)' }
    default: return { ...base, background: 'var(--surface)', color: 'var(--text)', borderColor: 'var(--border)', fontWeight: 500 }
  }
}

export default function Button({ variant = 'secondary', size = 'md', icon, children, style, disabled, type = 'button', ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant
  size?: ButtonSize
  icon?: ReactNode
}) {
  return (
    <button type={type} disabled={disabled} style={{ ...buttonStyle(variant, size, !!disabled), ...style }} {...rest}>
      {icon}
      {children}
    </button>
  )
}
