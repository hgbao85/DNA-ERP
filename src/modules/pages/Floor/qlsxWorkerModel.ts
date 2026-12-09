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
 * Danh sách tổ chọn được: Phôi, Hàn, Sơn, Chuyền kiểm, Đóng gói LUÔN có (không phụ thuộc công tắc quét);
 * KCS chuyền kiểm chỉ khi công tắc quét bật.
 */
export function accountStageOptions(ckDgScanOn: boolean): FloorAccountStage[] {
  const list: FloorAccountStage[] = [...BASE_STAGES, 'CHUYEN_KIEM', 'DONG_GOI']
  return ckDgScanOn ? [...list, 'KCS_CHUYEN_KIEM'] : list
}

/** Câu báo lỗi của mật khẩu QLSX đặt; null = được. */
export function workerPasswordError(pw: string): string | null {
  if (!pw) return 'Nhập mật khẩu'
  if (pw.length < WORKER_PASSWORD_MIN) return `Mật khẩu tối thiểu ${WORKER_PASSWORD_MIN} ký tự`
  return null
}

/** Kiểm form tạo công nhân; trả câu lỗi đầu tiên hoặc null. */
export function createWorkerError(f: {
  firstName: string; username: string; password: string; stage: FloorAccountStage; fgWarehouseCode: string
}): string | null {
  if (!f.firstName.trim()) return 'Nhập tên công nhân'
  if (f.username.trim().length < 3) return 'Tên đăng nhập tối thiểu 3 ký tự'
  const pw = workerPasswordError(f.password)
  if (pw) return pw
  if (needsFgWarehouse(f.stage) && !f.fgWarehouseCode) return 'Chọn kho thành phẩm cho công nhân chuyền kiểm / đóng gói'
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
