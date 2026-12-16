/**
 * Tách nội dung thông báo thành từng ý cho hộp chi tiết (NotificationDetailDialog, 16/12/2026). BE nối các dòng của tin gom (tin
 * sáng, cảnh báo vật tư tới hạn, tin sáng Giám đốc…) bằng "; " hoặc xuống dòng → mỗi dòng 1 ý.
 */
export function notificationMessageLines(message: string | null | undefined): string[] {
  return (message ?? '')
    .split(/\r?\n|;\s+/)
    .map((s) => s.trim())
    .filter(Boolean)
}

/** 1 ý của hộp chi tiết: `items` rỗng = 1 dòng chữ `head`; có `items` = dòng đầu `head` + danh sách con. */
export interface NotificationMessageBlock {
  head: string
  items: string[]
}

/** Tách theo `sep` chỉ ở ngoài ngoặc ( ) [ ] - "Sắp trễ (GP-1 (ghế), GP-2)" giữ nguyên. */
function splitTopLevel(s: string, sep: string): string[] {
  const out: string[] = []
  let depth = 0
  let start = 0
  for (let i = 0; i < s.length; i++) {
    const c = s[i]
    if (c === '(' || c === '[') depth++
    else if ((c === ')' || c === ']') && depth > 0) depth--
    else if (depth === 0 && s.startsWith(sep, i)) {
      out.push(s.slice(start, i))
      start = i + sep.length
      i += sep.length - 1
    }
  }
  out.push(s.slice(start))
  return out
}

/** Đầu dòng dài tối đa chừng này (vd "GP-202-2 (còn 3 ngày tới hạn chót):", "MY-313 · SKU-1:") mới coi là tiêu đề nhóm. */
const MAX_HEAD = 80
/** Từ chừng này mục trở lên mới tách thành danh sách con (2 mục giữ 1 dòng cho gọn). */
const MIN_ITEMS = 3

/**
 * Như `notificationMessageLines`, thêm: dòng dạng "<đầu>: a, b, c…" (tin gom theo lệnh: vật tư còn thiếu, mốc trễ…) có từ 3 mục trở
 * lên thì tách thành đầu dòng + danh sách con. Chỉ tách ở ", " (dấu phẩy + khoảng trắng) ngoài ngoặc: số thập phân "1,05", tên có
 * dấu phẩy liền ("Mỹ,EU") và danh sách trong ngoặc giữ nguyên.
 */
export function notificationMessageBlocks(message: string | null | undefined): NotificationMessageBlock[] {
  return notificationMessageLines(message).map((line) => {
    const parts = splitTopLevel(line, ': ')
    if (parts.length < 2 || parts[0].length > MAX_HEAD) return { head: line, items: [] }
    const head = `${parts[0]}:`
    const items = splitTopLevel(parts.slice(1).join(': '), ', ')
      .map((s) => s.trim())
      .filter(Boolean)
    const last = items.length - 1
    if (last >= 0 && /[^.]\.$/.test(items[last])) items[last] = items[last].slice(0, -1)
    // Ít hơn 3 mục vẫn tách khi MỌI mục là dòng có số / trạng thái (vd 1 vật tư "Sơn còn thiếu 1,05 Lon") - để hộp hiện cùng 1 kiểu bảng.
    if (items.length < MIN_ITEMS && !items.every((s) => parseMessageRow(s).value)) return { head: line, items: [] }
    return { head, items }
  })
}

export type MessageTone = 'red' | 'amber' | 'neutral'

/** Màu theo chữ hạn: quá hạn / trễ / hạn chót hôm nay → đỏ; còn N ngày → cam; còn lại trung tính. */
export function messageTone(text: string): MessageTone {
  const t = text.toLowerCase()
  // \b của regex JS không hiểu chữ có dấu ("trễ" kết thúc bằng "ễ") → tự so khoảng trắng / đầu-cuối chuỗi.
  if (t.includes('quá hạn') || /(^|\s)trễ(\s|$)/.test(t) || t.includes('hôm nay')) return 'red'
  if (/còn \d+ ngày/.test(t)) return 'amber'
  return 'neutral'
}

/** Đầu nhóm "GP-202-2 (còn 3 ngày tới hạn chót):" → tiêu đề "GP-202-2" + trạng thái "còn 3 ngày tới hạn chót". */
export function parseMessageHead(head: string): { title: string; status: string | null } {
  const h = head.replace(/:\s*$/, '').trim()
  const m = /^(.*\S)\s*\(([^()]+)\)$/.exec(h)
  return m ? { title: m[1], status: m[2] } : { title: h, status: null }
}

/** 1 mục của nhóm: "Bì zipper còn thiếu 702,38 Cái" → nhãn + số (kind shortage); "Phôi trễ 42 ngày" → nhãn + trạng thái (kind status). */
export function parseMessageRow(item: string): { label: string; value: string | null; kind: 'shortage' | 'status' | 'text' } {
  const s = /^(.+?)\s+còn thiếu\s+(.+)$/.exec(item)
  if (s) return { label: s[1], value: s[2], kind: 'shortage' }
  const st = /^(.+?)\s+(trễ \d+ ngày|còn \d+ ngày|hôm nay)$/.exec(item)
  if (st) return { label: st[1], value: st[2], kind: 'status' }
  return { label: item, value: null, kind: 'text' }
}
