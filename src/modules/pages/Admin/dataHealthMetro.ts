import type { DataHealthArea, DataHealthCheck, DataHealthSeverity } from '../../../services/data-health-api'

// Logic thuần của "Bản đồ luồng" (mẫu A3, 22/12/2026): toạ độ ga + đường ray, chữ viên trạng thái, danh sách "Cần gọi",
// xu hướng 7 ngày. Toạ độ lấy đúng mẫu mau-a3.html. BE trả sẵn trạng thái từng bước - FE chỉ đặt lên bản đồ và đặt chữ.

export type MetroAnchor = 'start' | 'middle' | 'end'
export type RailTone = 'main' | 'sup' | 'X' | 'line2'

export interface MetroStation {
  x: number
  y: number
  label: { x: number; y: number; anchor: MetroAnchor }
}
export interface MetroRail {
  d: string
  tone: RailTone
  w: number
  dash?: string
  /** Có hiệu ứng sáng (nền tối) / đổ bóng (nền sáng). */
  glow?: boolean
  /** Đường để tàu chạy theo. */
  id?: 'main' | 'sup'
}
export interface MetroTrain {
  rail: 'main' | 'sup'
  n: number
  dur: number
  grad: 'comet' | 'comet2'
}
export interface MetroZone {
  x: number
  y: number
  no: string
  text: string
  anchor?: MetroAnchor
}
export interface MetroLayout {
  width: number
  height: number
  bands: { x: number; y: number; w: number; h: number }[]
  zones: MetroZone[]
  rails: MetroRail[]
  trains: MetroTrain[]
  junction?: { x: number; y: number }
  server?: { x: number; y: number; labelY: number; text: string }
  stations: Record<string, MetroStation>
}

const st = (x: number, y: number, lx: number, ly: number, anchor: MetroAnchor): MetroStation => ({ x, y, label: { x: lx, y: ly, anchor } })

/** Khổ máy tính: viewBox 760 x 468. */
export const METRO_DESKTOP: MetroLayout = {
  width: 760,
  height: 468,
  bands: [
    { x: 0, y: 0, w: 318, h: 468 },
    { x: 560, y: 0, w: 200, h: 468 },
  ],
  zones: [
    { x: 16, y: 24, no: '01', text: 'VĂN PHÒNG' },
    { x: 440, y: 24, no: '02', text: 'VẬT TƯ · KHO' },
    { x: 744, y: 24, no: '03', text: 'XƯỞNG · GIAO HÀNG', anchor: 'end' },
    { x: 16, y: 388, no: '04', text: 'HẠ TẦNG DÙNG CHUNG' },
  ],
  rails: [
    { d: 'M330 196 V318 Q330 334 346 334 H718 Q734 334 734 318 V196', tone: 'X', w: 3, dash: '1 8' },
    { d: 'M330 196 L370 270 H530 L590 196', tone: 'X', w: 3, dash: '1 8' },
    { d: 'M330 196 L370 112 H530 L590 196', tone: 'sup', w: 7, glow: true, id: 'sup' },
    { d: 'M406 56 V100', tone: 'sup', w: 2.2 },
    { d: 'M414 56 V100', tone: 'sup', w: 2.2 },
    { d: 'M44 196 H662', tone: 'main', w: 7, glow: true, id: 'main' },
    { d: 'M662 196 H734', tone: 'X', w: 3.5, dash: '1 8' },
    { d: 'M24 408 H736', tone: 'line2', w: 2.5, dash: '10 6' },
    { d: 'M24 416 H736', tone: 'line2', w: 2.5, dash: '10 6' },
  ],
  trains: [
    { rail: 'main', n: 3, dur: 11, grad: 'comet' },
    { rail: 'sup', n: 2, dur: 8, grad: 'comet2' },
  ],
  junction: { x: 330, y: 196 },
  server: { x: 660, y: 412, labelY: 440, text: 'Máy chủ & CSDL · sắp có' },
  stations: {
    DINH_MUC: st(44, 196, 26, 150, 'start'),
    DON_LENH: st(124, 196, 124, 234, 'middle'),
    CAT_SAT: st(204, 196, 204, 150, 'middle'),
    SEP_DUYET: st(284, 196, 318, 234, 'end'),
    MUA_HANG: st(410, 44, 390, 38, 'end'),
    TON_KHO: st(410, 112, 424, 142, 'start'),
    PHIEU_KHO: st(500, 112, 500, 78, 'middle'),
    PHOI_HAN_SON: st(590, 196, 602, 150, 'start'),
    KCS: st(662, 196, 662, 234, 'middle'),
    DONG_GOI_GIAO: st(734, 196, 750, 104, 'end'),
    PHU_TAI: st(450, 270, 450, 298, 'middle'),
    GO_SOFA: st(530, 334, 530, 362, 'middle'),
    NGUOI_MAY: st(250, 412, 250, 440, 'middle'),
    VIEC_NEN: st(480, 412, 480, 440, 'middle'),
  },
}

const mob = (code: string, x: number, y: number): [string, MetroStation] => [code, st(x, y, 146, y - 3, 'start')]

/** Khổ điện thoại: bản đồ dọc, viewBox 343 x 770. */
export const METRO_MOBILE: MetroLayout = {
  width: 343,
  height: 770,
  bands: [],
  zones: [{ x: 140, y: 648, no: '04', text: 'HẠ TẦNG' }],
  rails: [
    { d: 'M70 176 H34 Q22 176 22 188 V548 L70 592', tone: 'X', w: 3, dash: '1 8' },
    { d: 'M70 176 L46 202 V390 L70 416', tone: 'X', w: 3, dash: '1 8' },
    { d: 'M70 176 L96 202 V364 L70 392', tone: 'sup', w: 6, glow: true, id: 'sup' },
    { d: 'M98 236 L120 268', tone: 'sup', w: 2 },
    { d: 'M104 232 L126 264', tone: 'sup', w: 2 },
    { d: 'M70 30 V488', tone: 'main', w: 6, glow: true, id: 'main' },
    { d: 'M70 488 V592', tone: 'X', w: 3.5, dash: '1 8' },
    { d: 'M67 666 V744', tone: 'line2', w: 2.5, dash: '7 5' },
    { d: 'M73 666 V744', tone: 'line2', w: 2.5, dash: '7 5' },
  ],
  trains: [
    { rail: 'main', n: 2, dur: 9, grad: 'comet' },
    { rail: 'sup', n: 1, dur: 6, grad: 'comet2' },
  ],
  stations: Object.fromEntries([
    mob('DINH_MUC', 70, 30),
    mob('DON_LENH', 70, 80),
    mob('CAT_SAT', 70, 130),
    mob('SEP_DUYET', 70, 176),
    mob('TON_KHO', 96, 232),
    mob('MUA_HANG', 124, 278),
    mob('PHIEU_KHO', 96, 326),
    mob('PHU_TAI', 46, 370),
    mob('PHOI_HAN_SON', 70, 440),
    mob('KCS', 70, 488),
    mob('GO_SOFA', 22, 536),
    mob('DONG_GOI_GIAO', 70, 592),
    mob('NGUOI_MAY', 70, 686),
    mob('VIEC_NEN', 70, 734),
  ]),
}

/** Bảng "nhận từ / chuyển tới" của từng bước, theo luồng thật (chữ người dùng). Bước dùng chung không có. */
export const METRO_LINKS: Record<string, { from: string; to: string }> = {
  DINH_MUC: { from: '—', to: 'Đơn hàng và lệnh' },
  DON_LENH: { from: 'Định mức SKU', to: 'Cắt sắt' },
  CAT_SAT: { from: 'Đơn hàng và lệnh', to: 'Sếp duyệt' },
  SEP_DUYET: { from: 'Cắt sắt', to: 'Tồn kho · Phôi · Gỗ / sofa · Phú Tài' },
  MUA_HANG: { from: 'Tồn kho (thiếu vật tư)', to: 'Tồn kho (hàng về)' },
  TON_KHO: { from: 'Sếp duyệt · Mua hàng', to: 'Phiếu xuất' },
  PHIEU_KHO: { from: 'Tồn kho', to: 'Phôi – Hàn – Sơn' },
  PHOI_HAN_SON: { from: 'Sếp duyệt · Phiếu xuất · Phú Tài', to: 'KCS' },
  KCS: { from: 'Phôi – Hàn – Sơn', to: 'Đan, đóng gói, giao' },
  DONG_GOI_GIAO: { from: 'KCS · Gỗ / sofa', to: 'Khách hàng' },
  GO_SOFA: { from: 'Sếp duyệt', to: 'Đan, đóng gói, giao' },
  PHU_TAI: { from: 'Sếp duyệt', to: 'Phôi – Hàn – Sơn' },
}

export interface PlacedArea {
  area: DataHealthArea
  x: number
  y: number
  label: { x: number; y: number; anchor: MetroAnchor }
}

/** Đặt các bước lên bản đồ theo thứ tự mảng. Mã chưa có toạ độ (BE thêm bước mới) vào `unplaced`. */
export function placeAreas(areas: DataHealthArea[], layout: MetroLayout): { placed: PlacedArea[]; unplaced: DataHealthArea[] } {
  const placed: PlacedArea[] = []
  const unplaced: DataHealthArea[] = []
  for (const area of areas) {
    const s = Object.prototype.hasOwnProperty.call(layout.stations, area.code) ? layout.stations[area.code] : undefined
    if (s) placed.push({ area, x: s.x, y: s.y, label: s.label })
    else unplaced.push(area)
  }
  return { placed, unplaced }
}

/** Số ga 1..n cho các bước FLOW theo thứ tự trong mảng. Nhánh và dùng chung không có số. */
export function stationNo(areas: DataHealthArea[]): Map<string, number> {
  const m = new Map<string, number>()
  for (const a of areas) if (a.kind === 'FLOW') m.set(a.code, m.size + 1)
  return m
}

const fmt = (n: number) => n.toLocaleString('vi-VN')

/** Chữ trong viên trạng thái dưới tên ga. */
export function pillText(a: DataHealthArea): string {
  if (a.status === 'GREEN') return '✓ Ổn'
  if (a.status === 'GRAY') {
    if (a.reason === 'NO_CHECK') return '◌ Chưa có phép kiểm'
    if (a.reason === 'NOT_RUN') return `◌ ${fmt(a.notRunCount)}/${fmt(a.checkCount)} chưa chạy`
    return '◌ Số liệu cũ'
  }
  const glyph = a.status === 'RED' ? '●' : '▲'
  if (a.status === 'YELLOW' && a.openCount === 0) return '▲ Phép kiểm lỗi'
  return `${glyph} ${fmt(a.openCount)}${a.hasMore ? '+' : ''} dòng`
}

/** Bề ngang ước của viên (chữ đơn cách 11 px) + lề 8 mỗi bên. */
export function pillWidth(text: string): number {
  return text.length * 6.7 + 16
}

/** Các bước cần gọi: đỏ trước, rồi vàng; mỗi nhóm số dòng giảm dần. Xanh và xám không vào. */
export function callList(areas: DataHealthArea[]): DataHealthArea[] {
  const rank = (a: DataHealthArea) => (a.status === 'RED' ? 0 : 1)
  return areas
    .filter((a) => a.status === 'RED' || a.status === 'YELLOW')
    .map((a, i) => ({ a, i }))
    .sort((p, q) => rank(p.a) - rank(q.a) || q.a.openCount - p.a.openCount || p.i - q.i)
    .map((x) => x.a)
}

/** So điểm có số cuối với điểm có số đầu của xu hướng 7 ngày (null = ngày chưa có số). Rỗng thì null; dưới 2 điểm có số thì "Chưa đủ số liệu". */
export function trendSummary(trend: (number | null)[]): { text: string; dir: 1 | -1 | 0 } | null {
  if (trend.length === 0) return null
  const nums = trend.filter((v): v is number => v !== null)
  if (trend.length === 1 && nums.length === 1) return { text: 'đứng yên', dir: 0 }
  if (nums.length < 2) return { text: 'Chưa đủ số liệu', dir: 0 }
  const d = nums[nums.length - 1] - nums[0]
  if (d > 0) return { text: `tăng ${fmt(d)}`, dir: 1 }
  if (d < 0) return { text: `giảm ${fmt(-d)}`, dir: -1 }
  return { text: 'đứng yên', dir: 0 }
}

/** Điểm "x,y" của từng ngày CÓ SỐ (x theo chỉ số ngày gốc, không dồn lại); ngày null là undefined. */
function sparkCoords(trend: (number | null)[], w: number, h: number): (string | undefined)[] {
  const real = trend.filter((v): v is number => v !== null)
  const mx = Math.max(1, ...real)
  const step = trend.length > 1 ? w / (trend.length - 1) : 0
  return trend.map((v, i) => (v === null ? undefined : `${(i * step).toFixed(1)},${(h - 2 - (v / mx) * (h - 6)).toFixed(1)}`))
}

/** Chuỗi `points` cho polyline xu hướng, trong khung w x h (trục y hướng xuống, giá trị lớn nằm cao). Bỏ ngày null. */
export function sparkPoints(trend: (number | null)[], w: number, h: number): string {
  return sparkCoords(trend, w, h)
    .filter((p): p is string => p !== undefined)
    .join(' ')
}

/** Đoạn nối "x1,y1 x2,y2" qua khoảng trống: 2 điểm có số liền kề mà giữa chúng có ít nhất 1 ngày null (vẽ nét đứt mờ). */
export function sparkGaps(trend: (number | null)[], w: number, h: number): string[] {
  const pts = sparkCoords(trend, w, h)
  const out: string[] = []
  let prev = -1
  for (let i = 0; i < pts.length; i++) {
    if (pts[i] === undefined) continue
    if (prev >= 0 && i - prev > 1) out.push(`${pts[prev]} ${pts[i]}`)
    prev = i
  }
  return out
}

const SEV_RANK: Record<DataHealthSeverity, number> = { HIGH: 0, MEDIUM: 1, LOW: 2 }

/** Phép kiểm của một bước: có dòng trước, rồi mức Cao > Trung bình > Thấp (cùng hạng giữ thứ tự BE). */
export function checksOfArea(
  checks: DataHealthCheck[],
  code: string,
): { title: string; severity: DataHealthSeverity; count: number }[] {
  return checks
    .filter((c) => c.area === code)
    .map((c, i) => ({ title: c.title, severity: c.severity, count: c.findings.length, i }))
    .sort((p, q) => Number(q.count > 0) - Number(p.count > 0) || SEV_RANK[p.severity] - SEV_RANK[q.severity] || p.i - q.i)
    .map(({ title, severity, count }) => ({ title, severity, count }))
}

const pad2 = (n: number) => String(n).padStart(2, '0')
const VN_OFFSET_MS = 7 * 3600 * 1000

/** Giờ VN (UTC+7, không có giờ mùa hè) của một mốc ISO - không phụ thuộc múi giờ máy. null nếu ISO sai. */
function vnParts(iso: string): { h: string; m: string; d: string; mo: string } | null {
  const t = new Date(iso).getTime()
  if (Number.isNaN(t)) return null
  const v = new Date(t + VN_OFFSET_MS)
  return { h: pad2(v.getUTCHours()), m: pad2(v.getUTCMinutes()), d: pad2(v.getUTCDate()), mo: pad2(v.getUTCMonth() + 1) }
}

/** "12:00" - giờ VN của lượt tự kiểm kế tiếp. */
export function nextRunText(nextRunAt: string): string {
  const p = vnParts(nextRunAt)
  return p ? `${p.h}:${p.m}` : ''
}

/** "08:32 22/12" - giờ VN của lần kiểm. */
export function runStampText(iso: string): string {
  const p = vnParts(iso)
  return p ? `${p.h}:${p.m} ${p.d}/${p.mo}` : ''
}
