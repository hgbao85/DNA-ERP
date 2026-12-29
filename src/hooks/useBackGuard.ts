'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { createBackStep } from '../utils/backStep'

/**
 * Đang nhập dở (`active`) mà bấm Back thì gọi `onBack(goBack)` thay vì rời màn; người dùng đồng ý bỏ thì gọi `goBack`.
 * Trả về `leave(go)`: sang màn khác bằng cách không phải Back (mục menu, thông báo) thì đi qua hàm này để lịch sử không thừa nấc.
 */
export function useBackGuard(active: boolean, onBack: (goBack: () => void) => void): (go: () => void) => void {
  const [step] = useState(() => createBackStep(() => window))
  const onBackRef = useRef(onBack)
  useEffect(() => { onBackRef.current = onBack })

  useEffect(() => {
    if (!active) { step.drop(); return } // vừa lưu xong / vừa bỏ file mà vẫn ở lại màn
    step.add()
    const onPop = () => {
      if (!step.popped()) return
      step.add()
      onBackRef.current(step.goBack)
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [active, step])

  return useCallback((go) => step.drop(go), [step])
}
