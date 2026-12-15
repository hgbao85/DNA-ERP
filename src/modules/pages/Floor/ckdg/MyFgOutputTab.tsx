'use client'

/**
 * "Sản lượng của tôi" của công nhân tổ Chuyền kiểm / Đóng gói (09/12/2026). Công nhân không tự báo: thủ kho thành phẩm nhập thay
 * và chọn tên công nhân đã làm. Màn này chỉ xem: bảng theo ngày (giờ · lệnh · SKU · mảnh · số · ai nhập) và tổng của khoảng ngày.
 * Dữ liệu: GET /floor/my-fg-output?from&to (tối đa 62 ngày).
 */

import { useEffect, useState } from 'react'
import LenhCode from '../../../../components/LenhCode'
import { getMyFgOutput, type BeMyFgOutput, type BeMyFgOutputRow } from '../../../../services/floor-api'
import { errText } from '../scan/scanModel'
import { Banner } from '../scan/ScanParts'
import { card, cardFlush, chip, chipRow, divider, fieldInput, hint, label, loadingText, rowBetween, tabColumn } from '../scan/scanUi'
import {
  defaultFgRange, FG_PRESET_LABEL, FG_UNIT, fgDayTotal, fgPresetRange, fgQtyText, fgRangeError, fgRowTitle, fgTotalFor, groupFgRowsByDay,
  type FgPreset,
} from './myFgOutputModel'

type Result = { key: string; data: BeMyFgOutput | null; err: string | null }

/** Tải lại khi đổi khoảng ngày; kết quả gắn với khoảng đã hỏi nên kết quả cũ (về muộn) không đè lên. */
function useMyFgOutput(from: string, to: string, invalid: boolean) {
  const [result, setResult] = useState<Result | null>(null)
  const key = `${from}|${to}`
  useEffect(() => {
    if (invalid) return
    let alive = true
    getMyFgOutput(from, to)
      .then((data) => { if (alive) setResult({ key, data, err: null }) })
      .catch((e) => { if (alive) setResult({ key, data: null, err: errText(e) }) })
    return () => { alive = false }
  }, [from, to, invalid, key])
  return result && result.key === key ? result : null
}

function Item({ r, index }: { r: BeMyFgOutputRow; index: number }) {
  return (
    <div style={{ padding: '12px 16px', ...divider(index) }}>
      <div style={{ ...rowBetween, gap: 8, flexWrap: 'wrap' }}>
        <div style={{ ...hint, flex: '1 1 160px', minWidth: 0, overflowWrap: 'anywhere' }}>
          <b style={{ fontSize: 16, color: 'var(--text)' }}>
            {new Date(r.at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}
          </b>
          {r.piCode ? <> · <LenhCode piCode={r.piCode} /></> : null}
          {` · ${fgRowTitle({ ...r, piCode: null })}`}
        </div>
        <span style={{ fontSize: 16, fontWeight: 700, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{fgQtyText(r)}</span>
      </div>
      <div style={{ ...hint, marginTop: 4 }}>Nhập bởi {r.enteredByName}</div>
    </div>
  )
}

export default function MyFgOutputTab({ kind }: { kind: 'TRANSFER_CHECK' | 'PACKAGING' }) {
  const [range, setRange] = useState(() => defaultFgRange())
  const [preset, setPreset] = useState<FgPreset | null>('7d')
  const rangeErr = fgRangeError(range.from, range.to)
  const cur = useMyFgOutput(range.from, range.to, rangeErr != null)
  const pick = (p: FgPreset) => { setPreset(p); setRange(fgPresetRange(p)) }
  const custom = (patch: Partial<{ from: string; to: string }>) => { setPreset(null); setRange((r) => ({ ...r, ...patch })) }

  let body: React.ReactNode
  if (rangeErr) body = <Banner tone="warn">{rangeErr}</Banner>
  else if (!cur) body = <div style={loadingText}>Đang tải…</div>
  else if (cur.err || !cur.data) body = <Banner tone="err">{cur.err ?? 'Chưa xem được lúc này.'}</Banner>
  else if (cur.data.rows.length === 0) body = <div style={{ padding: '28px 16px', textAlign: 'center', fontSize: 15, fontWeight: 600, color: 'var(--text)', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12 }}>Không có lần nhập nào cho bạn trong khoảng này.</div>
  else {
    const { rows, totals } = cur.data
    body = (
      <>
        <div style={card}>
          <div style={{ fontSize: 28, fontWeight: 700 }}>{fgTotalFor(totals, kind)}</div>
          <div style={hint}>Tổng {kind === 'PACKAGING' ? 'đã đóng' : 'đã kiểm'} ({FG_UNIT[kind]}) · {rows.length} lần nhập</div>
        </div>
        {groupFgRowsByDay(rows).map(([day, list]) => (
          <div key={day}>
            <div style={{ ...rowBetween, gap: 8, marginBottom: 8 }}>
              <div style={{ ...label, marginBottom: 0 }}>
                {new Date(list[0].at).toLocaleDateString('vi-VN', { weekday: 'short', day: '2-digit', month: '2-digit' })}
              </div>
              <div style={{ fontSize: 14, fontWeight: 600, textAlign: 'right' }}>{fgDayTotal(list)}</div>
            </div>
            <div style={cardFlush}>{list.map((r, i) => <Item key={`${r.at}-${i}`} r={r} index={i} />)}</div>
          </div>
        ))}
        {rows.length >= 1000 && <div style={hint}>Chỉ hiện 1000 lần nhập gần nhất trong khoảng này; tổng ở trên vẫn tính đủ.</div>}
      </>
    )
  }

  return (
    <div style={tabColumn}>
      <div role="group" aria-label="Khoảng thời gian" style={chipRow}>
        {(Object.keys(FG_PRESET_LABEL) as FgPreset[]).map((k) => (
          <button key={k} type="button" aria-pressed={preset === k} style={chip(preset === k)} onClick={() => pick(k)}>{FG_PRESET_LABEL[k]}</button>
        ))}
      </div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <label style={{ flex: '1 1 140px', minWidth: 0 }}>
          <div style={label}>Từ ngày</div>
          <input type="date" style={fieldInput} value={range.from} max={range.to || undefined} onChange={(e) => custom({ from: e.target.value })} />
        </label>
        <label style={{ flex: '1 1 140px', minWidth: 0 }}>
          <div style={label}>Đến ngày</div>
          <input type="date" style={fieldInput} value={range.to} min={range.from || undefined} onChange={(e) => custom({ to: e.target.value })} />
        </label>
      </div>
      <div style={hint}>
        Thủ kho thành phẩm nhập số cho bạn và chọn tên bạn. Dưới đây là các lần đã ghi tên bạn (tối đa 62 ngày một lần xem).
      </div>
      {body}
    </div>
  )
}
