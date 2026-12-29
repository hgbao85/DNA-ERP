'use client'

/** Lệnh cần nhập lại bảng cắt (26/12/2026): nhãn + lý do + việc đang chờ ai, cho mọi người xem. */
import { AlertTriangle } from 'lucide-react'
import type { CutReimport } from '../../../services/production-invoices-api'
import { reimportNextStep } from './cutSourceRules'

export function CutReimportBadge() {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11, fontWeight: 700, padding: '2px 9px', borderRadius: 20, whiteSpace: 'nowrap', background: 'var(--bg-fffbeb)', color: 'var(--fg-b45309)', border: '1px solid var(--fg-fcd34d)' }}>
      <AlertTriangle size={11} /> Cần nhập lại bảng cắt
    </span>
  )
}

export function CutReimportNotice({ code, cutReimport, next, focusProps }: {
  /** Bỏ trống khi màn đã ghi tên lệnh ngay phía trên. */
  code?: string
  cutReimport: CutReimport
  /** Câu việc cần làm của riêng màn đó; bỏ trống = ai đang phải làm lại bảng cắt. */
  next?: string
  focusProps?: { 'data-focus-id'?: string }
}) {
  return (
    <div {...focusProps} style={{ padding: '10px 14px', borderRadius: 8, background: 'var(--bg-fffbeb)', border: '1px solid var(--fg-fcd34d)', fontSize: 12.5, color: 'var(--fg-854d0e)', overflowWrap: 'anywhere' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        {code && <b style={{ fontSize: 13 }}>{code}</b>}
        <CutReimportBadge />
      </div>
      <div style={{ marginTop: 3 }}>{cutReimport.reason}</div>
      <div style={{ marginTop: 3 }}>{next ?? reimportNextStep(cutReimport.source)}</div>
    </div>
  )
}
