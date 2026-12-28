'use client'

import { useEffect } from 'react'
import ScreenError from '../components/ScreenError'

/** Lỗi ngoài khung phân hệ (28/12/2026). Lỗi trong một màn đã được ErrorBoundary ở AppShell giữ lại, không tới đây. */
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error('Lỗi hiển thị trang:', error) }, [error])
  return <ScreenError error={error} onRetry={reset} />
}
