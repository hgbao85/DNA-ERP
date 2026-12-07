/**
 * Model thuần của hộp nhắc "Bắt đầu sớm" (lỗi C, 07/12/2026, AC38-AC40) ở Tổng hợp lệnh SX.
 * `GET /production-orders/:id/floor-start-check` chỉ đọc, không chặn. Không import React / api để test bằng vitest.
 */
import type {
  FloorStartCheck, FloorStartCheckHolder, FloorStartCheckSteel, FloorStartCheckEarlier,
} from '../../../services/production-batches-api'

export type { FloorStartCheck, FloorStartCheckHolder, FloorStartCheckSteel, FloorStartCheckEarlier }

export type FloorAction = 'start' | 'resume' | 'pause' | 'finish'

/** Chỉ "Bắt đầu" mới gọi kiểm tra; "Tiếp tục" (từ Tạm dừng), "Tạm dừng", "Kết thúc" không gọi. */
export function shouldCheckBeforeStart(action: FloorAction): boolean {
  return action === 'start'
}

/** 'yyyy-MM-dd' → 'dd/MM'; sai dạng → ''. */
export function fmtDayMonth(day: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(day ?? '')
  return m ? `${m[3]}/${m[2]}` : ''
}

const mm = (n: number) => n.toLocaleString('vi-VN')

/** Tiêu đề hộp: "Lệnh này bắt đầu sớm N ngày so với kế hoạch bắt đầu Phôi dd/MM". */
export function warnTitle(check: Pick<FloorStartCheck, 'daysEarly' | 'phoiStart'>): string {
  return `Lệnh này bắt đầu sớm ${check.daysEarly ?? 0} ngày so với kế hoạch bắt đầu Phôi ${fmtDayMonth(check.phoiStart)}`
}

/** Dòng (a): sắt lệnh này còn chờ về mà ô đó đang giữ cho lệnh khác. */
export function steelLine(s: FloorStartCheckSteel): string {
  const holders = s.heldFor.map((h) => {
    const when = fmtDayMonth(h.needDay)
    return `${mm(h.qty)} cây đang giữ cho lệnh ${h.lenhCode}${when ? ` (cần từ ${when})` : ''}`
  })
  const names = s.heldFor.map((h) => h.lenhCode).join(', ')
  const held = holders.length > 0 ? `; kho có ${holders.join(', ')}` : ''
  const tail = holders.length > 0 ? ` — phần đang giữ cho ${names} chưa lấy trước được, phải chờ hàng về` : ''
  return `${s.materialName} dài ${mm(s.stockLengthMm)}: còn chờ về ${mm(s.waitingQty)} cây${held}${tail}`
}

/** Dòng (b): lệnh có kế hoạch Phôi sớm hơn còn chờ về đúng ô sắt lệnh này đang giữ. */
export function earlierLine(e: FloorStartCheckEarlier): string {
  const when = fmtDayMonth(e.phoiStart)
  return `Lệnh ${e.lenhCode}${when ? ` (bắt đầu Phôi ${when}, sớm hơn)` : ''} còn chờ về ${mm(e.waitingQty)} cây ${e.materialName} dài ${mm(e.stockLengthMm)}; lệnh này đang giữ ${mm(e.heldQty)} cây ở ô đó`
}

export interface StartPrompt {
  title: string
  message: string
  confirmLabel: string
  cancelLabel: string
  danger: boolean
}

/**
 * Nội dung hộp khi bấm "Bắt đầu". `check` null (gọi kiểm tra lỗi mạng / lỗi khác) hoặc không `warn` → null = dùng hộp xác nhận
 * cũ, KHÔNG chặn bắt đầu.
 */
export function buildStartPrompt(check: FloorStartCheck | null | undefined, label: string): StartPrompt | null {
  if (!check || !check.warn) return null
  const lines = [...check.steel.map(steelLine), ...check.heldForEarlier.map(earlierLine)]
  const body = lines.length > 0 ? `\n\n${lines.map((l) => `• ${l}`).join('\n')}` : ''
  return {
    title: warnTitle(check),
    message: `${label}${body}\n\nBắt đầu sớm thì xưởng được báo sản lượng ngay; sắt có thể phải lấy trước phần đang giữ cho lệnh khác.`,
    confirmLabel: 'Vẫn bắt đầu',
    cancelLabel: 'Huỷ',
    danger: false,
  }
}
