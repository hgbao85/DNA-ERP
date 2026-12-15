// Định dạng ngày giờ dùng chung (giờ địa phương, đệm số 0). Rỗng / không hợp lệ -> '—'.
type DateInput = string | Date | null | undefined

const p2 = (n: number) => String(n).padStart(2, '0')

function toDate(v: DateInput): Date | null {
  if (v === null || v === undefined || v === '') return null
  const d = v instanceof Date ? v : new Date(v)
  return Number.isNaN(d.getTime()) ? null : d
}

/** 'dd/MM/yyyy' */
export function fmtDate(v: DateInput): string {
  const d = toDate(v)
  if (!d) return '—'
  return `${p2(d.getDate())}/${p2(d.getMonth() + 1)}/${d.getFullYear()}`
}

/** 'dd/MM/yyyy HH:mm' */
export function fmtDateTime(v: DateInput): string {
  const d = toDate(v)
  if (!d) return '—'
  return `${fmtDate(d)} ${p2(d.getHours())}:${p2(d.getMinutes())}`
}

/** 'dd/MM HH:mm'; khác năm với `now` thì ghi đủ năm 'dd/MM/yyyy HH:mm'. */
export function fmtDateTimeShort(v: DateInput, now: Date = new Date()): string {
  const d = toDate(v)
  if (!d) return '—'
  if (d.getFullYear() !== now.getFullYear()) return fmtDateTime(d)
  return `${p2(d.getDate())}/${p2(d.getMonth() + 1)} ${p2(d.getHours())}:${p2(d.getMinutes())}`
}
