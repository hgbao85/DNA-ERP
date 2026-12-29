'use client'

/** Loại sắt file không có mà kho Phôi còn đủ đoạn: hỏi lấy hết từ kho, không có bảng số cây để sửa. */
import Button from '../../../components/ui/Button'
import { fmtNum } from '../../../utils/numberFormat'
import type { CutImportEdits } from '../../../services/cut-import-api'
import { setStockUse, stockOffer, type StockSteel } from './cutImportModel'
import { linkBtn, num } from './ui'

export default function StockSteelPanel({ steel, edits, onEdit }: { steel: StockSteel; edits: CutImportEdits; onEdit: (next: CutImportEdits) => void }) {
  const offers = steel.segments.flatMap((s) => { const qty = stockOffer(s); return qty === null ? [] : [{ id: s.segmentSpecId!, qty }] })
  const used = steel.segments.filter((s) => s.fromStock > 0)
  const row: React.CSSProperties = { display: 'flex', flexWrap: 'wrap', gap: '2px 16px', padding: '10px 0', borderTop: '1px solid var(--border)', fontSize: 14 }
  return (
    <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0 }}>
      <div>
        <div style={{ fontSize: 16, fontWeight: 650, overflowWrap: 'anywhere' }}>{steel.label}</div>
        <div style={{ fontSize: 13, color: 'var(--text2)' }}>
          {offers.length > 0 ? 'File không có loại sắt này. Kho Phôi còn đủ đoạn: lấy từ kho, hoặc thêm file có loại sắt này.' : 'File không có loại sắt này, lấy hết đoạn từ kho Phôi.'}
        </div>
      </div>
      <div>
        {steel.segments.map((s) => (
          <div key={s.cutLengthMm} style={row}>
            <b style={{ ...num, minWidth: 90 }}>{fmtNum(s.cutLengthMm)} mm</b>
            <span style={num}>Cần {fmtNum(s.need)}</span>
            <span style={{ ...num, color: 'var(--text2)' }}>Kho còn {fmtNum(s.stockFree)}</span>
            {s.fromStock > 0 && <span style={{ ...num, color: 'var(--green)', fontWeight: 600 }}>Lấy {fmtNum(s.fromStock)}</span>}
          </div>
        ))}
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px 16px', alignItems: 'center' }}>
        {offers.length > 0 && <Button size="lg" onClick={() => onEdit(offers.reduce((e, o) => setStockUse(e, o.id, o.qty), edits))}>Lấy đủ từ kho Phôi</Button>}
        {used.length > 0 && <button type="button" style={linkBtn} onClick={() => onEdit(used.reduce((e, s) => setStockUse(e, s.segmentSpecId!, null), edits))}>Không lấy từ kho nữa</button>}
      </div>
    </div>
  )
}
