'use client'

/** Ô thả / chọn file lệnh cắt và danh sách file đã nhận. */
import { useRef, useState } from 'react'
import { AlertTriangle, FileSpreadsheet, Upload, X } from 'lucide-react'
import Button from '../../../components/ui/Button'
import { useIsMobile } from '../../../hooks/useMediaQuery'
import type { CutFileSummary, CutImportFileInput } from '../../../services/cut-import-api'
import { fileText } from './cutImportModel'
import { openBorder } from './ui'

export function DropZone({ onFiles, compact, reading, hint }: { onFiles: (files: File[]) => void; compact?: boolean; reading: boolean; hint?: string }) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)
  const isMobile = useIsMobile() // điện thoại không kéo thả được
  return (
    <div
      onDragOver={(e) => { e.preventDefault(); setOver(true) }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); onFiles([...e.dataTransfer.files]) }}
      style={{
        border: `1.5px dashed ${over ? 'var(--module-accent, var(--blue))' : 'var(--border)'}`, borderRadius: 10,
        background: over ? 'var(--module-accent-bg, var(--surface2))' : 'transparent', color: 'var(--text2)', textAlign: 'center',
        display: 'flex', alignItems: 'center', gap: 8, fontSize: 13,
        ...(compact ? { justifyContent: isMobile ? 'center' : 'space-between', flexWrap: 'wrap', padding: '10px 14px' } : { flexDirection: 'column', padding: '40px 16px' }),
      }}
    >
      {compact ? !isMobile && <span>Kéo thêm file vào đây</span> : (
        <>
          <Upload size={30} />
          <div style={{ fontSize: 16, color: 'var(--text)' }}>{isMobile ? <>Chọn các file <b>LENH_CAT…</b></> : <>Kéo các file <b>LENH_CAT…</b> vào đây</>}</div>
          {hint && <div style={{ fontSize: 12 }}>{hint}</div>}
        </>
      )}
      <input ref={inputRef} type="file" multiple accept=".xlsx,.xls" hidden
        onChange={(e) => { onFiles([...(e.target.files ?? [])]); e.target.value = '' }} />
      <Button variant={compact ? 'secondary' : 'primary'} size="lg" disabled={reading} style={reading || compact ? undefined : openBorder} onClick={() => inputRef.current?.click()}>
        {reading ? 'Đang đọc file…' : compact ? 'Thêm file' : 'Chọn file'}
      </Button>
    </div>
  )
}

export function FileList({ files, summaries, onRemove }: { files: CutImportFileInput[]; summaries: CutFileSummary[]; onRemove: (key: string) => void }) {
  const skipped = summaries.flatMap((f) => (f.unreadable ? [] : f.sheets.filter((s) => s.status === 'SKIPPED').map((s) => s.name)))
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {files.map((f) => {
        const info = fileText(summaries.find((s) => s.key === f.key))
        const Icon = info.bad ? AlertTriangle : FileSpreadsheet
        return (
          <div key={f.key} style={{
            display: 'flex', alignItems: 'center', gap: 12, padding: '8px 8px 8px 14px', borderRadius: 10,
            border: `1px solid ${info.bad ? 'var(--red)' : 'var(--border)'}`, background: info.bad ? 'var(--red-bg)' : 'transparent',
          }}>
            <Icon size={18} style={{ flexShrink: 0, color: info.bad ? 'var(--red)' : 'var(--text2)' }} />
            <div style={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>
              <div style={{ fontWeight: 600, fontSize: 13 }}>{f.fileName}</div>
              {info.text && <div style={{ fontSize: 12, color: 'var(--text2)' }}>{info.text}</div>}
            </div>
            <button type="button" onClick={() => onRemove(f.key)} aria-label={`Bỏ file ${f.fileName}`} title="Bỏ file"
              style={{ width: 40, height: 40, padding: 0, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', border: 'none', background: 'transparent', color: 'var(--text2)', cursor: 'pointer' }}>
              <X size={18} />
            </button>
          </div>
        )
      })}
      {skipped.length > 0 && <div style={{ fontSize: 12, color: 'var(--text2)' }}>Không đọc sheet: {skipped.join(', ')} (không phải bảng cắt)</div>}
    </div>
  )
}
