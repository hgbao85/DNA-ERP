import { useEffect, useState } from 'react'
import { getPlanningParams } from '../services/system-config-api'

/**
 * Đơn vị đếm (cái, tấm, gói...) Admin khai ở Cấu hình hệ thống (`SystemConfig.countableUnits`) - đọc qua
 * `GET /system-config/planning-params` (mọi người đăng nhập đọc được). Vật tư có đơn vị trong danh sách được làm tròn lên khi mua /
 * nhận / xuất; ô "Làm tròn khi mua" của từng vật tư ghi đè. Lỗi / BE cũ chưa có field -> [] (chỉ để gợi ý chữ, BE vẫn là nguồn đúng).
 * Nhớ trong phiên trang; Admin lưu Cấu hình thì gọi `invalidateCountableUnits()`.
 */
let cache: Promise<string[]> | null = null

function loadCountableUnits(): Promise<string[]> {
  if (!cache) {
    cache = getPlanningParams()
      .then((p) => {
        const list = (p as { countableUnits?: unknown } | null)?.countableUnits
        return Array.isArray(list) ? list.filter((u): u is string => typeof u === 'string') : []
      })
      .catch(() => {
        cache = null // lần sau thử lại
        return []
      })
  }
  return cache
}

/** Admin vừa lưu Cấu hình -> bỏ nhớ để màn khác đọc lại. */
export function invalidateCountableUnits() {
  cache = null
}

export function useCountableUnits(): string[] {
  const [units, setUnits] = useState<string[]>([])
  useEffect(() => {
    let alive = true
    loadCountableUnits().then((u) => { if (alive) setUnits(u) })
    return () => { alive = false }
  }, [])
  return units
}

/** Chữ Admin gõ ("Cái, Con; Tấm") -> danh sách đơn vị: cắt trắng, gộp khoảng trắng, bỏ rỗng, bỏ trùng không phân biệt hoa thường (giữ cách viết đầu tiên). */
export function parseCountableUnits(text: string): string[] {
  const out: string[] = []
  const seen = new Set<string>()
  for (const part of text.split(/[,;\n]+/)) {
    const u = part.normalize('NFC').trim().replace(/\s+/g, ' ')
    const key = u.toLocaleLowerCase('vi')
    if (u && !seen.has(key)) {
      seen.add(key)
      out.push(u)
    }
  }
  return out
}

export const COUNTABLE_UNIT_MAX_COUNT = 60
export const COUNTABLE_UNIT_MAX_LEN = 20

/** Lỗi của chữ đang gõ (null = hợp lệ). Danh sách rỗng vẫn cho lưu (chỉ cảnh báo ở màn). */
export function countableUnitsError(text: string): string | null {
  const list = parseCountableUnits(text)
  if (list.length > COUNTABLE_UNIT_MAX_COUNT) return `Danh sách đơn vị đếm tối đa ${COUNTABLE_UNIT_MAX_COUNT} mục.`
  const tooLong = list.find((u) => u.length > COUNTABLE_UNIT_MAX_LEN)
  if (tooLong) return `Đơn vị “${tooLong}” dài quá ${COUNTABLE_UNIT_MAX_LEN} ký tự.`
  return null
}

/** Đơn vị có nằm trong danh sách không (so không phân biệt hoa thường, giữ dấu) - dùng cho gợi ý chữ ở màn Vật tư. */
export function isCountableUnitIn(unit: string | null | undefined, list: string[]): boolean {
  const key = (unit ?? '').normalize('NFC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('vi')
  return !!key && list.some((u) => u.normalize('NFC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('vi') === key)
}
