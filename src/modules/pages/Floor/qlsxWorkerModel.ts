/**
 * Logic thuần của form tài khoản công nhân ở QLSX (09/12/2026): mật khẩu do QLSX đặt, tổ Chuyền kiểm / Đóng gói gắn với 1 kho
 * thành phẩm. Tách khỏi giao diện để kiểm thử.
 */

import type { FloorAccountStage, FloorStage } from '../../../services/floor-api'

export const WORKER_PASSWORD_MIN = 8

const FG_STAGES: readonly FloorAccountStage[] = ['CHUYEN_KIEM', 'DONG_GOI']
const BASE_STAGES: FloorStage[] = ['PHOI', 'HAN', 'SON']

/** Tổ Chuyền kiểm / Đóng gói phải gắn kho thành phẩm. */
export const needsFgWarehouse = (s: FloorAccountStage | null | undefined): boolean => !!s && FG_STAGES.includes(s)

/**
 * Danh sách tổ chọn được (chốt 09/12: chuyền kiểm / đóng gói không ghi tên công nhân): Phôi, Hàn, Sơn luôn có;
 * Chuyền kiểm / Đóng gói KHÔNG đưa vào, trừ khi công nhân đang ở đúng tổ đó (`currentStage`) để còn hiện đúng tổ hiện tại;
 * KCS chuyền kiểm luôn có ở cuối (ghi mảnh lỗi chuyền kiểm dùng được kể cả khi công tắc quét tắt).
 */
export function accountStageOptions(_ckDgScanOn?: boolean, currentStage?: FloorAccountStage | null): FloorAccountStage[] {
  const list: FloorAccountStage[] = [...BASE_STAGES]
  if (currentStage && needsFgWarehouse(currentStage)) list.push(currentStage)
  return [...list, 'KCS_CHUYEN_KIEM']
}

/** Câu báo lỗi của mật khẩu QLSX đặt; null = được. */
export function workerPasswordError(pw: string): string | null {
  if (!pw) return 'Nhập mật khẩu'
  if (pw.length < WORKER_PASSWORD_MIN) return `Mật khẩu tối thiểu ${WORKER_PASSWORD_MIN} ký tự`
  return null
}

/** Tổ Phôi / Hàn / Sơn làm theo xưởng: phải biết xưởng nào thì người thống kê mới chọn được công nhân. */
const WORKSHOP_STAGES: readonly FloorAccountStage[] = ['PHOI', 'HAN', 'SON']

/**
 * Ô Xưởng của form thêm công nhân (10/12/2026): QLSX gắn xưởng thì chọn sẵn xưởng mình và khoá; QLSX / Admin không gắn xưởng
 * thì bắt chọn với tổ Phôi / Hàn / Sơn, còn Chuyền kiểm / Đóng gói / KCS chuyền kiểm không bắt (thuộc kho thành phẩm).
 */
export function workshopFieldRule(stage: FloorAccountStage, scopedWorkshopId: string | null): { locked: boolean; required: boolean } {
  if (scopedWorkshopId) return { locked: true, required: false }
  return { locked: false, required: WORKSHOP_STAGES.includes(stage) }
}

/** Chỉ gửi xưởng khi có chọn (QLSX gắn xưởng gửi xưởng mình; bỏ trống thì BE tự lấy xưởng của QLSX). */
export const workshopForCreate = (workshopId: string): { workshopId?: string } => (workshopId ? { workshopId } : {})

/** Hộp hỏi khi đổi xưởng của công nhân ngay trên dòng (BE đăng xuất công nhân trên mọi máy). */
export function workerWorkshopChangeMessage(
  workerName: string, fromName: string | null | undefined, toName: string | null | undefined,
): { title: string; message: string; confirmLabel: string } {
  return {
    title: 'Đổi xưởng của công nhân',
    message: `Đổi xưởng của ${workerName}: ${fromName || 'chưa gắn xưởng'} → ${toName || 'chưa gắn xưởng'}?\nĐổi xưởng sẽ đăng xuất công nhân này trên mọi máy.`,
    confirmLabel: 'Đổi xưởng',
  }
}

/** Kiểm form tạo công nhân; trả câu lỗi đầu tiên hoặc null. `scopedWorkshopId` = xưởng của QLSX đang đăng nhập (nếu có). */
export function createWorkerError(f: {
  firstName: string; username: string; password: string; stage: FloorAccountStage; fgWarehouseCode: string
  workshopId?: string; scopedWorkshopId?: string | null
}): string | null {
  if (!f.firstName.trim()) return 'Nhập tên công nhân'
  if (f.username.trim().length < 3) return 'Tên đăng nhập tối thiểu 3 ký tự'
  const pw = workerPasswordError(f.password)
  if (pw) return pw
  if (needsFgWarehouse(f.stage) && !f.fgWarehouseCode) return 'Chọn kho thành phẩm cho công nhân chuyền kiểm / đóng gói'
  if (workshopFieldRule(f.stage, f.scopedWorkshopId ?? null).required && !f.workshopId) return 'Chọn xưởng của công nhân'
  return null
}

/** Kiểm form sửa tổ / kho. */
export function editWorkerError(f: { stage: FloorAccountStage; fgWarehouseCode: string }): string | null {
  if (needsFgWarehouse(f.stage) && !f.fgWarehouseCode) return 'Chọn kho thành phẩm cho công nhân chuyền kiểm / đóng gói'
  return null
}

/** Chỉ gửi mã kho cho tổ cần kho (tổ khác BE bỏ qua). */
export const fgCodeForStage = (stage: FloorAccountStage, code: string): { fgWarehouseCode?: string } =>
  needsFgWarehouse(stage) && code ? { fgWarehouseCode: code } : {}

/** Trạng thái mật khẩu hiện trên dòng công nhân: BE trả pinState cũ (PENDING / EXPIRED = chưa có mật khẩu). */
export function passwordState(pinState: 'SET' | 'ADMIN_SET' | 'PENDING' | 'EXPIRED'): { text: string; tone: 'green' | 'amber' } {
  return pinState === 'PENDING' || pinState === 'EXPIRED'
    ? { text: 'Chưa có mật khẩu', tone: 'amber' }
    : { text: 'Đã có mật khẩu', tone: 'green' }
}

/** Dòng kho thành phẩm dưới tên công nhân: tên kho (hoặc mã nếu BE chưa trả tên); null với tổ khác. */
export function fgWarehouseLine(w: { stage: FloorAccountStage | null; fgWarehouseCode?: string | null; fgWarehouseName?: string | null }): string | null {
  if (!needsFgWarehouse(w.stage)) return null
  const name = w.fgWarehouseName ?? w.fgWarehouseCode
  return name ? `Kho thành phẩm: ${name}` : 'Chưa gắn kho thành phẩm'
}
