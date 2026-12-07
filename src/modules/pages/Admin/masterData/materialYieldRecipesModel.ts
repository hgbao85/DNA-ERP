/**
 * Model thuần cho Admin > Định mức vật tư thành phẩm: ô "Theo tồn chung" (lỗi C, 07/12/2026) và nút "Tính mua tồn chung".
 * Không import React / api để test bằng vitest.
 */

export interface SharedPoolRecomputeResult {
  workshops: {
    workshopName: string
    inputs: { materialCode: string; need: number; available: number; incoming: number; added: number }[]
  }[]
}

const pad2 = (n: number) => String(n).padStart(2, '0')

/** Giờ bật tồn chung theo giờ VN (UTC+7), dạng "dd/MM/yyyy HH:mm"; rỗng / sai → ''. */
export function formatSharedPoolSince(iso: string | null | undefined): string {
  if (!iso) return ''
  const t = new Date(iso).getTime()
  if (Number.isNaN(t)) return ''
  const d = new Date(t + 7 * 3600_000)
  return `${pad2(d.getUTCDate())}/${pad2(d.getUTCMonth() + 1)}/${d.getUTCFullYear()} ${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())}`
}

/** Chữ ở cột "Tồn chung" của bảng. */
export function sharedPoolColumnText(since: string | null | undefined): string {
  const text = formatSharedPoolSince(since)
  return text ? `Bật từ ${text}` : 'Theo lệnh'
}

/** Công thức đang theo tồn chung (`sharedPoolSince` có giờ). */
export function isSharedPoolOn(since: string | null | undefined): boolean {
  return formatSharedPoolSince(since) !== ''
}

/**
 * Chỉ gửi `sharedPool` khi Admin đổi ô so với trạng thái đang lưu - tránh PATCH sửa chỗ khác lại bị BE chặn
 * vì "tắt tồn chung khi còn tồn" khi công thức vốn chưa bật. Trả `undefined` = không gửi.
 */
export function sharedPoolPatchValue(
  formValue: unknown,
  currentSince: string | null | undefined,
): boolean | undefined {
  if (typeof formValue !== 'boolean') return undefined
  return formValue === isSharedPoolOn(currentSince) ? undefined : formValue
}

/** Câu lỗi hiện nguyên văn của BE (400 / 409), không bọc thêm chữ. */
export function backendErrorText(e: unknown, fallback: string): string {
  return (e instanceof Error && e.message) || fallback
}

const fmt = (n: number) => String(Math.round(n * 100) / 100).replace('.', ',')

/** Kết quả "Tính mua tồn chung" thành các dòng chữ: mỗi xưởng một dòng đầu + mỗi vật tư vào một dòng. */
export function recomputeResultLines(res: SharedPoolRecomputeResult): string[] {
  if (res.workshops.length === 0) return ['Không có xưởng nào cần tính mua tồn chung.']
  const lines: string[] = []
  for (const w of res.workshops) {
    if (w.inputs.length === 0) {
      lines.push(`${w.workshopName}: không có vật tư nào cần mua.`)
      continue
    }
    lines.push(`${w.workshopName}:`)
    for (const i of w.inputs) {
      const head = `  ${i.materialCode}: cần ${fmt(i.need)}, có sẵn ${fmt(i.available)}, đang về ${fmt(i.incoming)}`
      lines.push(i.added > 0 ? `${head} → thêm ${fmt(i.added)} vào đề xuất mua` : i.added < 0 ? `${head} → giảm ${fmt(-i.added)}` : `${head} → không đổi`)
    }
  }
  return lines
}
