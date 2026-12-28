'use client'

import { useEffect } from 'react'
import './globals.css'
import './theme-palette.css'
import ScreenError from '../components/ScreenError'

/** Lỗi ngay ở layout gốc: Next thay cả <html>, nên phải tự nạp lại CSS. */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error('Lỗi hiển thị toàn trang:', error) }, [error])
  return (
    <html lang="vi">
      <body><ScreenError error={error} onRetry={reset} /></body>
    </html>
  )
}
