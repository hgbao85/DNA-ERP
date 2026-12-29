'use client'

/** Danh sách loại sắt: máy tính đứng bên trái, điện thoại thành dải vuốt ngang phía trên. */
import { AlertTriangle, CheckCircle2 } from 'lucide-react'
import { useHScrollActive } from '../../../hooks/useHScrollActive'
import type { SteelEntry } from './cutImportModel'
import { num, TONE_COLOR } from './ui'

export default function SteelList({ entries, selected, onSelect, isMobile }: {
  entries: SteelEntry[]; selected: string | null; onSelect: (key: string) => void; isMobile: boolean
}) {
  const { ref, fadeStyle } = useHScrollActive<HTMLDivElement>([selected, entries.length])
  return (
    <div ref={ref} role="group" aria-label="Loại sắt" style={{
      display: 'flex', gap: 4, padding: 8, minWidth: 0,
      ...(isMobile
        ? { flexDirection: 'row', overflowX: 'auto', borderBottom: '1px solid var(--border)', ...fadeStyle }
        : { flexDirection: 'column', borderRight: '1px solid var(--border)' }),
    }}>
      {entries.map((s) => {
        const on = s.key === selected
        const Icon = s.tone === 'ok' ? CheckCircle2 : AlertTriangle
        return (
          <button key={s.key} type="button" aria-pressed={on} onClick={() => onSelect(s.key)} style={{
            display: 'block', textAlign: 'left', borderRadius: 8, padding: '9px 10px', lineHeight: 1.4, cursor: 'pointer', color: 'var(--text)',
            border: `1px solid ${on ? 'var(--module-accent, var(--blue))' : 'transparent'}`,
            background: on ? 'var(--module-accent-bg, var(--surface2))' : 'transparent',
            ...(isMobile ? { flex: '1 0 auto', minWidth: 140 } : { width: '100%' }),
          }}>
            <span style={{ display: 'block', fontSize: 14, fontWeight: 650, overflowWrap: 'anywhere' }}>{s.label}</span>
            <span style={{ ...num, display: 'block', fontSize: 12, color: 'var(--text2)' }}>{s.sub}</span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12, fontWeight: 600, color: TONE_COLOR[s.tone] }}>
              <Icon size={14} />{s.status}
            </span>
          </button>
        )
      })}
    </div>
  )
}
