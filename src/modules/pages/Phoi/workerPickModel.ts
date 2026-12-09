/**
 * Model thuần của ô "Công nhân đã làm" ở các màn nhập tay Phôi (vật tư thành phẩm, chân nhôm, tồn chung) - Gói 2, 08/12/2026.
 * Xưởng bật "thống kê nhập thay" thì người nhập phải chọn công nhân đã làm; xưởng tắt thì như cũ (không hiện ô). Không import
 * React / api để test bằng vitest.
 */

/** Câu BE trả khi thiếu công nhân ở chỗ bắt buộc (400). */
export const WORKER_REQUIRED_TEXT = 'Chọn công nhân đã làm'
/** Tài khoản không có tổ nhập thay mà xưởng đã bật: không nhập được. */
export const NO_STATS_STAGE_TEXT = 'Tài khoản chưa được gán tổ nhập thay — báo Admin'
export const NO_WORKER_TEXT = 'Xưởng này chưa có công nhân nào thuộc tổ Phôi. Báo Admin gắn xưởng cho công nhân.'

export interface PickWorkshop {
  id: string
  statsEntryEnabled?: boolean
}

export interface PickWorker {
  id: string
  fullName: string
  username: string
}

/** ẩn = như hôm nay; chọn = hiện ô chọn công nhân (bắt buộc); chặn = xưởng bật nhưng tài khoản không được nhập thay. */
export type WorkerPickMode = 'off' | 'pick' | 'blocked'

/** Xưởng của lệnh: xưởng của PI; PI chưa có xưởng thì xưởng mặc định (xưởng đầu danh sách - BE xếp theo thứ tự hiển thị). */
export function resolveWorkshopId(
  workshopId: string | null | undefined,
  workshops: readonly PickWorkshop[] | null | undefined,
): string | null {
  if (workshopId) return workshopId
  return workshops && workshops.length > 0 ? workshops[0].id : null
}

export function isStatsEntryOn(workshops: readonly PickWorkshop[] | null | undefined, workshopId: string | null | undefined): boolean {
  if (!workshopId) return false
  return !!workshops?.find((w) => w.id === workshopId)?.statsEntryEnabled
}

/** Tài khoản có được nhập thay cho tổ này (Admin luôn được). */
export function canEnterForStage(
  user: { role?: string | null; statsStages?: readonly string[] | null } | null | undefined,
  stage: string,
): boolean {
  if (!user) return false
  return user.role === 'ADMIN' || (user.statsStages ?? []).includes(stage)
}

export function workerPickMode(p: {
  workshops: readonly PickWorkshop[] | null | undefined
  workshopId: string | null | undefined
  user: { role?: string | null; statsStages?: readonly string[] | null } | null | undefined
  stage: string
  /** BE đã trả "Chọn công nhân đã làm" cho lần gửi trước (danh sách xưởng chưa tải kịp hoặc không biết xưởng của lệnh). */
  forced?: boolean
}): WorkerPickMode {
  if (!p.forced && !isStatsEntryOn(p.workshops, p.workshopId)) return 'off'
  return canEnterForStage(p.user, p.stage) ? 'pick' : 'blocked'
}

/** Câu chặn trước khi gửi; null = gửi được. */
export function workerPickError(mode: WorkerPickMode, workerId: string): string | null {
  if (mode === 'blocked') return NO_STATS_STAGE_TEXT
  if (mode === 'pick' && !workerId) return WORKER_REQUIRED_TEXT
  return null
}

/** Mã công nhân gửi lên BE: chỉ khi đang ở chế độ chọn. */
export function workerIdToSend(mode: WorkerPickMode, workerId: string): string | undefined {
  return mode === 'pick' && workerId ? workerId : undefined
}

/** BE trả "Chọn công nhân đã làm" (màn chưa biết xưởng bật) thì mở ô chọn công nhân. */
export function isWorkerRequiredError(message: string | null | undefined): boolean {
  return !!message && message.includes(WORKER_REQUIRED_TEXT)
}

/** Bỏ dấu + chữ thường để tìm không dấu ("Nguyễn" khớp "nguyen"). */
export function normalizeVi(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim()
}

/** Lọc danh sách công nhân theo tên hoặc tên đăng nhập, không dấu; ô tìm rỗng = cả danh sách. Người đang chọn luôn còn trong danh sách. */
export function filterWorkers(workers: readonly PickWorker[], query: string, selectedId = ''): PickWorker[] {
  const q = normalizeVi(query)
  if (!q) return [...workers]
  return workers.filter((w) => w.id === selectedId || normalizeVi(w.fullName).includes(q) || normalizeVi(w.username).includes(q))
}

export function workerLabel(w: PickWorker): string {
  return w.fullName || w.username
}
