'use client'

/** Tải một lần danh sách lệnh đang tạm dừng (cùng nguồn băng "N lệnh đang tạm dừng"). Lỗi mạng: coi như không có lệnh nào. */

import { getAllPages } from '../../../services/core/getAllPages'
import { NO_PAUSED, pausedPiSet } from './entryFlowModel'
import { useEntryLoad } from './useEntryLoad'

type Row = Parameters<typeof pausedPiSet>[0][number]

export function usePausedPis() {
  const q = useEntryLoad('paused-pis', async () => {
    try { return pausedPiSet(await getAllPages<Row>('/production-orders')) } catch { return NO_PAUSED }
  })
  return { paused: q.data ?? NO_PAUSED, ready: !q.loading }
}
