'use client'

/** Tab "Cần nhập lại": lệnh đã tạo mà đổi (huỷ 1 mã, nạp lại định mức...) nên bảng cắt cũ không còn đúng. */
import Button from '../../../components/ui/Button'
import EmptyState from '../../../components/EmptyState'
import { fmtDateTime } from '../../../utils/dateFormat'
import { fmtNum } from '../../../utils/numberFormat'
import type { CutImportReimport } from '../../../services/cut-import-api'
import { panel } from './ui'

export default function ReimportTab({ rows, onPick }: { rows: CutImportReimport[]; onPick: (row: CutImportReimport) => void }) {
  if (!rows.length) return <EmptyState message="Không có lệnh nào cần nhập lại bảng cắt." />
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {rows.map((r) => (
        <div key={r.code + r.at} style={{ ...panel, padding: '14px 16px', overflowWrap: 'anywhere' }}>
          <div style={{ display: 'flex', gap: '8px 20px', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ flex: '1 1 220px', minWidth: 0 }}>
              <b style={{ fontSize: 14 }}>{r.code}</b>
              <div style={{ fontSize: 12, color: 'var(--text2)' }}>{r.items.map((i) => `${i.skuName ?? i.skuCode} ${fmtNum(i.quantity)} bộ`).join(' + ')}</div>
              <div style={{ fontSize: 12, color: 'var(--text2)' }}>{r.workshopName} · {fmtDateTime(r.at)}</div>
              {r.currentBars != null && <div style={{ fontSize: 12, color: 'var(--text2)' }}>Bảng đang dùng: <b>{fmtNum(r.currentBars)}</b> cây</div>}
            </div>
            <Button variant="primary" size="lg" disabled={r.pendingSlips.length > 0} onClick={() => onPick(r)}>Nhập bảng cắt</Button>
          </div>
          <div style={{ fontSize: 13, paddingTop: 8, marginTop: 8, borderTop: '1px solid var(--border)' }}>
            {r.reason}
            {r.pendingSlips.length > 0 && (
              <div style={{ color: 'var(--red)' }}>Phiếu kho {r.pendingSlips.join(', ')} đang chờ ký. Nhờ thủ kho xác nhận hoặc huỷ phiếu rồi mới nhập lại được.</div>
            )}
          </div>
        </div>
      ))}
    </div>
  )
}
