/** Tab URL đòi mà vai không có trong menu thì dùng tab mặc định của vai (hoặc tab đầu tiên của menu). */
export function pickAllowedTab<T extends string>(wanted: T, allowed: readonly T[], fallback: T): T {
  if (allowed.includes(wanted)) return wanted
  return allowed.includes(fallback) ? fallback : (allowed[0] ?? fallback)
}
