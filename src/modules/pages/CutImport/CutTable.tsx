'use client'

/**
 * Bảng số của 1 loại sắt, xếp giống file Excel của tool: mỗi dòng 1 kiểu cắt, mỗi chi tiết 1 cột, các cột cùng chiều dài chung 1 nhóm đầu bảng.
 * Đầu khung: dài cây mua (sửa được), số cây, hao; rồi lỗi của loại sắt này ngay trên bảng.
 */
import { Fragment } from 'react'
import Button from '../../../components/ui/Button'
import { fmtNum } from '../../../utils/numberFormat'
import type { CutImportEdits, CutIssue, CutLine, CutSegmentRow } from '../../../services/cut-import-api'
import {
  acceptHandCuts, bundleText, columnGroups, handCutLabel, handCutOffers, MACHINE_NAME, noteText, patternGroups, pct, segmentText, setBars, setLength, setManualCut, setPurchaseLength,
  setStockUse, shortMessage, stockOffer, warningTitle,
} from './cutImportModel'
import { linkBtn, Messages, NumberInput, num } from './ui'

interface Props {
  line: CutLine
  segments: CutSegmentRow[]
  blocks: CutIssue[]
  warnings: CutIssue[]
  /** Cả bảng không còn lỗi chặn nào. */
  canSave: boolean
  edits: CutImportEdits
  onEdit: (next: CutImportEdits) => void
  /** Bỏ chỗ đã chọn loại sắt (file không ghi độ dày) để chọn lại. */
  onRechoose: (specText: string) => void
  isMobile: boolean
  /** Khung hẹp (điện thoại, máy tính bảng): số bó và ghi chú xuống dòng dưới, không đứng cột riêng. */
  notesBelow: boolean
}

const redBar: React.CSSProperties = {
  display: 'flex', alignItems: 'center', gap: '8px 14px', flexWrap: 'wrap', padding: '8px 12px', borderTop: '1px solid var(--border)',
  background: 'var(--red-bg)', color: 'var(--red)', fontSize: 13, fontWeight: 600, minHeight: 44,
}
const plainBar: React.CSSProperties = {
  display: 'flex', flexWrap: 'wrap', gap: '4px 14px', alignItems: 'center', justifyContent: 'space-between', padding: '8px 12px',
  borderTop: '1px solid var(--border)', fontSize: 13,
}
const smallLabel: React.CSSProperties = { display: 'block', fontSize: 12, color: 'var(--text2)' }
const bigValue: React.CSSProperties = { ...num, display: 'flex', alignItems: 'center', fontSize: 16, fontWeight: 650 }

export default function CutTable({ line, segments, blocks, warnings, canSave, edits, onEdit, onRechoose, isMobile, notesBelow }: Props) {
  const own = segments.filter((s) => s.materialId === line.materialId)
  const groups = columnGroups(line, segments)
  const purchase = line.lengths.find((l) => !l.fromStock) ?? line.lengths[0]
  const odd = line.lengths.filter((l) => l !== purchase)
  const pendingLength = purchase
    ? edits.lengths?.find((l) => l.materialId === line.materialId && purchase.fileLengthsMm.includes(l.fileLengthMm))?.stockLengthMm
    : undefined
  const fileLength = purchase?.fileLengthsMm.find((f) => f !== purchase.stockLengthMm)
  const badLength = line.hasBadPattern || blocks.some((b) => b.code === 'LENGTH_RANGE' || b.code === 'LENGTH_STEP')
  const inputHeight = isMobile ? 44 : 36
  const short = blocks.some((b) => b.code === 'SEGMENT_SHORT')
  const offers = own.map((s) => ({ seg: s, qty: stockOffer(s) })).filter((o) => o.qty !== null)
  const byHand = handCutOffers(own)

  // Từng cạnh riêng: cột ghim trái đổi paddingLeft, trộn với padding thì React cảnh báo khi đổi cỡ màn.
  const side = { paddingLeft: isMobile ? 6 : 8, paddingRight: isMobile ? 6 : 8 }
  const th: React.CSSProperties = {
    background: 'var(--surface2)', fontWeight: 400, fontSize: 12, lineHeight: 1.4, paddingTop: 7, paddingBottom: 7, ...side,
    borderTop: '1px solid var(--border)', borderBottom: '1px solid var(--border)', verticalAlign: 'top', color: 'var(--text2)', textAlign: 'right',
  }
  const td: React.CSSProperties = { ...num, paddingTop: isMobile ? 5 : 4, paddingBottom: isMobile ? 5 : 4, ...side, borderBottom: '1px solid var(--border)', textAlign: 'right', height: 44 }
  const stickyLeft: React.CSSProperties = { position: 'sticky', left: 0, zIndex: 1, textAlign: 'left', paddingLeft: 12 }
  const stickyRight: React.CSSProperties = isMobile ? { position: 'sticky', right: 0, zIndex: 1, borderLeft: '1px solid var(--border)' } : {}
  const sep: React.CSSProperties = { borderLeft: '1px solid var(--border)' }
  // File máy laser không chia bó, không ghi chú: bỏ hẳn cột để khỏi chừa 1/3 bảng trống.
  const notesColumn = !notesBelow && line.patterns.some((p) => p.note || (edits.bars?.[p.id] ?? p.bars) !== p.barsInFile || (p.machine !== 'LASER' && bundleText(p.bundles)))
  const columnCount = line.columns.length + (notesColumn ? 4 : 3)

  return (
    <div style={{ minWidth: 0 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px 20px', alignItems: 'flex-end', padding: 12 }}>
        <div style={{ flex: isMobile ? '1 1 100%' : '1 1 180px', minWidth: 0 }}>
          <div style={{ fontSize: 16, fontWeight: 650, overflowWrap: 'anywhere' }}>{line.label}</div>
          <div style={{ fontSize: 12, color: 'var(--text2)' }}>
            Trong file: {line.specTexts.join(', ')}
            {line.chosen && <> <button type="button" style={{ ...linkBtn, fontSize: 12 }} onClick={() => onRechoose(line.chosen!.specText)}>Chọn lại</button></>}
          </div>
        </div>
        {purchase && (
          <div>
            <span style={smallLabel}>Dài cây mua (mm)</span>
            <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <NumberInput key={`${line.materialId}|${purchase.stockLengthMm}`} value={pendingLength ?? purchase.stockLengthMm} width={88} height={inputHeight}
                label={`Dài cây mua ${line.label}`} tone={badLength ? 'bad' : fileLength !== undefined ? 'edited' : undefined}
                onCommit={(n) => onEdit(setLength(edits, line, purchase, n))} />
              {fileLength !== undefined && (
                <button type="button" style={linkBtn} onClick={() => onEdit(setLength(edits, line, purchase, null))}>File {fmtNum(fileLength)}</button>
              )}
            </span>
          </div>
        )}
        <div><span style={smallLabel}>Số cây</span><span style={{ ...bigValue, minHeight: inputHeight }}>{fmtNum(line.bars)}</span></div>
        <div><span style={smallLabel}>Hao hụt</span><span style={{ ...bigValue, minHeight: inputHeight }}>{line.hasBadPattern ? '–' : pct(line.wastePct)}</span></div>
      </div>

      {blocks.length > 0 && (
        <div style={redBar}>
          <div style={{ flex: '1 1 240px', minWidth: 0 }}>
            <Messages items={blocks.map((b) => shortMessage(b.message, line.label))} max={4} moreText={(n) => `Còn ${fmtNum(n)} chỗ nữa, xem các ô đỏ ở bảng dưới`} />
            {short && offers.length === 0 && byHand.length === 0 && <div style={{ fontWeight: 400 }}>Sửa số cây ở bảng dưới.</div>}
          </div>
          {offers.map(({ seg, qty }) => (
            <Button key={seg.cutLengthMm} size="lg" onClick={() => onEdit(setStockUse(edits, seg.segmentSpecId!, qty))}>
              Lấy {fmtNum(qty! - seg.fromStock)} đoạn {fmtNum(seg.cutLengthMm)} mm từ kho Phôi
            </Button>
          ))}
          {byHand.length > 0 && <Button size="lg" onClick={() => onEdit(acceptHandCuts(edits, byHand))}>{handCutLabel(byHand)}</Button>}
        </div>
      )}

      {own.filter((s) => s.fromStock > 0).map((s) => (
        <div key={s.cutLengthMm} style={plainBar}>
          <span>Lấy <b style={num}>{fmtNum(s.fromStock)} đoạn {fmtNum(s.cutLengthMm)} mm</b> từ kho Phôi</span>
          <button type="button" style={linkBtn} onClick={() => onEdit(setStockUse(edits, s.segmentSpecId!, null))}>Bỏ</button>
        </div>
      ))}
      {own.filter((s) => s.manualCut > 0).map((s) => (
        <div key={`tay-${s.cutLengthMm}`} style={plainBar}>
          <span>Cắt tay <b style={num}>{fmtNum(s.manualCut)} đoạn {fmtNum(s.cutLengthMm)} mm</b> từ phôi dư, không có trong file</span>
          <button type="button" style={linkBtn} onClick={() => onEdit(setManualCut(edits, s.segmentSpecId!, null))}>Bỏ</button>
        </div>
      ))}
      {purchase && odd.map((l) => (
        <div key={l.stockLengthMm} style={plainBar}>
          <span>Cây lẻ kho Phôi: <b style={num}>{fmtNum(l.bars)} cây {fmtNum(l.stockLengthMm)} mm</b>{l.stockFree !== null && <>, kho còn {fmtNum(l.stockFree)}</>}</span>
          <button type="button" style={linkBtn} onClick={() => onEdit(setPurchaseLength(edits, line.materialId, l.stockLengthMm))}>
            Mua cây {fmtNum(l.stockLengthMm)} thay vì {fmtNum(purchase.stockLengthMm)}
          </button>
        </div>
      ))}

      {/* Bảng chỉ cuộn ngang trong khung này, khi không đủ chỗ. */}
      <div style={{ overflowX: 'auto', borderTop: '1px solid var(--border)' }}>
        <table style={{ width: '100%', borderCollapse: 'separate', borderSpacing: 0, fontSize: 14 }}>
          <thead>
            <tr>
              <th style={{ ...th, ...stickyLeft, borderTop: 'none' }}>
                <b style={{ display: 'block', fontSize: isMobile ? 12 : 14, color: 'var(--text)', whiteSpace: 'nowrap' }}>Dài (mm)</b>
                <span style={{ whiteSpace: 'nowrap' }}>Cắt / cần</span>
              </th>
              {groups.map((g) => {
                const info = segmentText(g.segment)
                const status = g.segment?.status
                const bad = status === 'SHORT' || status === 'UNKNOWN'
                return (
                  <th key={g.cutLengthMm} colSpan={g.columns.length} style={{
                    ...th, ...sep, textAlign: 'center', borderTop: 'none',
                    background: bad ? 'var(--red-bg)' : th.background,
                    boxShadow: bad ? 'inset 0 3px 0 var(--red)' : status === 'EXTRA' ? 'inset 0 3px 0 var(--amber)' : 'none',
                  }}>
                    <b style={{ display: 'block', fontSize: 14, color: 'var(--text)', whiteSpace: 'nowrap' }}>{fmtNum(g.cutLengthMm)}</b>
                    <span style={{ ...num, display: 'block', whiteSpace: 'nowrap' }}>{info.count}</span>
                    <span style={{ display: 'block', fontWeight: 650, color: bad ? 'var(--red)' : status === 'EXTRA' ? 'var(--amber)' : status === 'OK' ? 'var(--green)' : 'var(--text2)' }}>{info.status}</span>
                  </th>
                )
              })}
              <th rowSpan={2} style={{ ...th, ...sep, borderTop: 'none' }}><b style={{ display: 'block', color: 'var(--text)', whiteSpace: 'nowrap' }}>Dư /cây</b>mm</th>
              <th rowSpan={2} style={{ ...th, ...stickyRight, borderTop: 'none' }}><b style={{ color: 'var(--text)', whiteSpace: 'nowrap' }}>Số cây</b></th>
              {notesColumn && <th rowSpan={2} style={{ ...th, textAlign: 'left', paddingLeft: 16, width: '30%', borderTop: 'none' }}><b style={{ color: 'var(--text)' }}>Số bó, ghi chú</b></th>}
            </tr>
            <tr>
              <th style={{ ...th, ...stickyLeft, borderTop: 'none' }}>Kiểu</th>
              {groups.flatMap((g) => g.columns.map((c, i) => (
                <th key={c.key} title={c.name || undefined} style={{ ...th, ...(i === 0 ? sep : null), borderTop: 'none', textAlign: 'center', fontWeight: 600, whiteSpace: 'nowrap', minWidth: 32 }}>
                  {c.symbol ?? (c.pin ? 'Chốt' : '–')}
                </th>
              )))}
            </tr>
          </thead>
          <tbody>
            {patternGroups(line).map((group) => (
              <Fragment key={group.key}>
                <tr>
                  <td colSpan={columnCount} style={{ padding: '8px 12px 6px', fontSize: 13, borderBottom: '1px solid var(--border)' }}>
                    <span style={{ position: 'sticky', left: 12 }}>
                      <b>{MACHINE_NAME[group.machine]}</b>{group.fromStock && `, cây lẻ ${fmtNum(group.stockLengthMm)} mm`}
                      <span style={{ ...num, color: 'var(--text2)' }}> {fmtNum(group.bars)} cây</span>
                    </span>
                  </td>
                </tr>
                {group.patterns.map((p) => {
                  const bars = edits.bars?.[p.id] ?? p.bars
                  const changed = bars !== p.barsInFile
                  const bundles = p.machine !== 'LASER' && p.bars ? bundleText(p.bundles) : ''
                  const notes = (
                    <>
                      {bundles && <b style={{ color: 'var(--text)', fontWeight: 600 }}>{bundles}</b>}
                      {changed && <>{bundles && ' · '}<button type="button" style={{ ...linkBtn, fontSize: 12 }} onClick={() => onEdit(setBars(edits, p, null))}>File ghi {fmtNum(p.barsInFile)}</button></>}
                      {p.note && <>{(bundles || changed) && ' · '}{noteText(p.note)}</>}
                    </>
                  )
                  const hasNotes = !!bundles || changed || !!p.note
                  const rowBg = p.bad ? 'var(--red-bg)' : 'var(--surface)'
                  const line2 = notesBelow && hasNotes
                  const cellBorder = line2 ? 'none' : td.borderBottom
                  return (
                    <Fragment key={p.id}>
                      <tr style={{ background: rowBg }}>
                        <td style={{ ...td, ...stickyLeft, background: rowBg, fontWeight: 650, color: p.bad ? 'var(--red)' : 'var(--text2)', borderBottom: cellBorder }}>{p.patternNo}</td>
                        {groups.flatMap((g) => g.columns.map((c, i) => {
                          const st = g.segment?.status
                          return (
                            <td key={c.key} style={{ ...td, ...(i === 0 ? sep : null), textAlign: 'center', borderBottom: cellBorder, background: !p.bad && (st === 'SHORT' || st === 'UNKNOWN') ? 'color-mix(in srgb, var(--red-bg) 55%, var(--surface))' : undefined }}>
                              {p.counts.find((x) => x.columnKey === c.key)?.count || ''}
                            </td>
                          )
                        }))}
                        <td style={{ ...td, ...sep, borderBottom: cellBorder, whiteSpace: 'nowrap', color: p.bad ? 'var(--red)' : 'var(--text2)', fontWeight: p.bad ? 650 : 400 }}>
                          {p.offcutMm < 0 ? `hụt ${fmtNum(-p.offcutMm)}` : fmtNum(p.offcutMm)}
                        </td>
                        <td style={{ ...td, ...stickyRight, background: rowBg, borderBottom: cellBorder }}>
                          <NumberInput key={p.id} value={bars} width={isMobile ? 56 : 66} height={inputHeight} label={`Số cây kiểu ${p.patternNo}`}
                            tone={changed ? 'edited' : undefined} onCommit={(n) => onEdit(setBars(edits, p, n))} />
                        </td>
                        {notesColumn && <td style={{ ...td, textAlign: 'left', paddingLeft: 16, fontSize: 12, color: 'var(--text2)' }}>{notes}</td>}
                      </tr>
                      {line2 && (
                        <tr style={{ background: rowBg }}>
                          <td colSpan={columnCount} style={{ padding: '0 12px 8px', fontSize: 12, color: 'var(--text2)', borderBottom: '1px solid var(--border)' }}>
                            <span style={{ position: 'sticky', left: 12 }}>{notes}</span>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  )
                })}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>

      {warnings.length > 0 && (
        <div style={{ padding: 12, borderTop: '1px solid var(--border)', fontSize: 13, color: 'var(--text2)' }}>
          <b style={{ display: 'block', fontWeight: 650 }}>{warningTitle(canSave)}</b>
          <Messages items={warnings.map((w) => shortMessage(w.message, line.label))} />
        </div>
      )}
    </div>
  )
}
