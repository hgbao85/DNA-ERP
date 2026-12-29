'use client'

/**
 * Có hiện mục "Nhập bảng cắt" không (được nhập, hoặc còn bảng treo để xem / xoá) + số đỏ. Chỉ hỏi BE cho tài khoản có thể được nhập
 * (Admin hoặc thống kê Phôi). Lỗi / BE chưa có đường dẫn thì ẩn mục, không báo gì.
 */
import { useEffect, useState } from 'react'
import { useAuth } from '../../../context/AuthContext'
import { getCutImportStatus, type CutImportStatus } from '../../../services/cut-import-api'
import { canReceiveSteel } from '../StatsEntry/steelReceiveModel'

/** Phát sau khi lưu / xoá bảng cắt để số đỏ tải lại. */
export const CUT_IMPORT_CHANGED = 'cut-import:changed'

export function useCutImportStatus(): { ready: boolean; show: boolean; badge: number } {
  const { user } = useAuth()
  const allowed = canReceiveSteel(user)
  // undefined = chưa hỏi xong.
  const [status, setStatus] = useState<CutImportStatus | null | undefined>(undefined)
  useEffect(() => {
    if (!allowed) return
    let live = true
    const load = () => {
      getCutImportStatus().then(
        (s) => { if (live) setStatus(s) },
        () => { if (live) setStatus((prev) => prev ?? null) },
      )
    }
    load()
    window.addEventListener(CUT_IMPORT_CHANGED, load)
    return () => { live = false; window.removeEventListener(CUT_IMPORT_CHANGED, load) }
  }, [allowed])
  const show = allowed && !!status && (status.canImport || (status.openCount ?? 0) > 0)
  return { ready: !allowed || status !== undefined, show, badge: show ? status.reimportCount : 0 }
}
