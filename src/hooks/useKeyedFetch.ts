import { useRef } from 'react'
import { useFetch } from './useFetch'
import { errMsg } from '../utils/errors'

interface KeyedResult<T> { key: string | null; data: T | null; error: string | null }

/**
 * useFetch cho dữ liệu thuộc MỘT bản ghi đang chọn (26/12/2026). useFetch giữ data cũ và không bật lại isLoading khi đổi bản ghi nên
 * màn hình kết luận trên số của bản ghi trước ("chưa cần vật tư", "không có vật tư nào"). Ở đây kết quả gắn với `key`:
 *  - đổi `key` thì coi là đang tải tới khi số của key mới về;
 *  - tải lại ngầm cùng key mà lỗi thì giữ số đang hiện, chỉ báo lỗi khi chưa có gì.
 * `key = null` = chưa chọn gì, không tải.
 */
export function useKeyedFetch<T>(key: string | null, load: () => Promise<T>) {
  const good = useRef<{ key: string; data: T } | null>(null)
  const { data: res, refetch } = useFetch<KeyedResult<T>>(() => {
    if (key === null) return Promise.resolve({ key, data: null, error: null })
    return load().then(
      data => { good.current = { key, data }; return { key, data, error: null } },
      (e: unknown) => (good.current?.key === key
        ? { key, data: good.current.data, error: null }
        : { key, data: null, error: errMsg(e, 'Không tải được dữ liệu') }),
    )
  }, [key])
  const cur = res?.key === key ? res : null
  return { data: cur?.data ?? null, error: cur?.error ?? null, isLoading: key !== null && !cur, refetch }
}
