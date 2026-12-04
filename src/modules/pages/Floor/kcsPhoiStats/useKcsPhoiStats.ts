import { useCallback, useEffect, useState } from 'react'
import { floorAdmin, type BeKcsPhoiDaily } from '../../../../services/floor-api'
import { useRealtimeRefetch } from '../../../../realtime/hooks'
import { statsErrorText } from '../cutMachineStats'

const TOPICS = ['floor'] as const
const REALTIME_DEBOUNCE_MS = 1500

interface Result { key: string; reqKey: string; data: BeKcsPhoiDaily | null; err: string | null }

/**
 * Tải lỗi KCS Phôi theo ngày theo xưởng + khoảng ngày. Kết quả gắn với lựa chọn đã hỏi nên số của lựa chọn cũ
 * không hiện (cũng không cho xuất) khi đã đổi xưởng / khoảng ngày; số cũ chỉ giữ khi làm mới cùng lựa chọn.
 */
export function useKcsPhoiStats(workshopId: string | null, from: string, to: string, enabled: boolean) {
  const [result, setResult] = useState<Result | null>(null)
  const [tick, setTick] = useState(0)
  const key = `${workshopId ?? ''}|${from}|${to}`
  const reqKey = `${key}|${tick}`

  useEffect(() => {
    if (!enabled) return
    let alive = true
    floorAdmin.kcsPhoiDaily({ workshopId, from, to })
      .then((data) => { if (alive) setResult({ key, reqKey, data, err: null }) })
      .catch((e) => { if (alive) setResult({ key, reqKey, data: null, err: statsErrorText(e, 'Không thể tải dữ liệu') }) })
    return () => { alive = false }
  }, [enabled, workshopId, from, to, key, reqKey])

  const reload = useCallback(() => setTick((t) => t + 1), [])
  useRealtimeRefetch(TOPICS, reload, { debounceMs: REALTIME_DEBOUNCE_MS })

  const current = result?.key === key ? result : null
  return {
    data: current?.data ?? null,
    error: current?.err ?? null,
    loading: enabled && !current,
    fetching: enabled && result?.reqKey !== reqKey,
    reload,
  }
}
