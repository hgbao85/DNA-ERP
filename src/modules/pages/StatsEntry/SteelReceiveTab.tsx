'use client'

/**
 * Mục "Nhận sắt" của màn "Nhập sản lượng" (09/12/2026): người thống kê nhận sắt thay tem "Khu nhận sắt".
 * Chọn xưởng -> danh sách lô kho đã xuất chờ nhận -> gõ số cây đếm được (bắt buộc; "Đủ N cây" điền nhanh; 0 bị chặn) -> hộp xác
 * nhận -> lưu.
 */

import { useRef, useState } from 'react'
import LenhCode from '../../../components/LenhCode'
import {
  getEntryScope, listEntrySteelToReceive, receiveEntrySteel, type BeEntrySteel,
} from '../../../services/floor-entry-api'
import { describeError, ZERO_RECEIVE_MESSAGE } from '../Floor/floorUi'
import { Banner } from '../Floor/scan/ScanParts'
import { btn, card, chip, chipRow, column, hint, hintFaint, loadingText, numInput } from '../Floor/scan/scanUi'
import { defaultSteelWorkshopId, digitsOnly, receiveConfirm, receiveCountOf } from './steelReceiveModel'
import { useEntryLoad } from './useEntryLoad'

const fmtMm = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.')

function SteelRow({ issue, onReceive }: {
  issue: BeEntrySteel
  onReceive: (issue: BeEntrySteel, count: number) => Promise<string | null>
}) {
  const [text, setText] = useState('')
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const lock = useRef(false)
  const { count, verdict } = receiveCountOf(text, issue.barCount)
  const zero = verdict.kind === 'zero'
  const view = count === null ? null : receiveConfirm(count, issue.barCount)

  const send = async () => {
    if (lock.current || count === null) return
    lock.current = true
    setBusy(true)
    setError(null)
    const err = await onReceive(issue, count)
    // Lưu được thì dòng này biến mất khỏi danh sách; lỗi thì giữ số đã gõ, đóng hộp xác nhận, hiện nguyên câu BE.
    if (err) { setError(err); setConfirming(false) }
    setBusy(false)
    lock.current = false
  }

  return (
    <div style={{ ...card, ...column(12) }}>
      <div>
        <div style={{ fontSize: 18, fontWeight: 700, overflowWrap: 'anywhere' }}>{issue.materialName}</div>
        <div style={hint}>
          <LenhCode piCode={issue.piCode} /> · kho xuất <b style={{ color: 'var(--text)' }}>{issue.barCount} cây</b>
          {' '}× {fmtMm(issue.barLengthMm)}mm
          {issue.issuedByName ? ` · ${issue.issuedByName}` : ''}
        </div>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <span style={{ fontSize: 15 }}>Đếm được</span>
        <input aria-label={`Số cây ${issue.materialName} thực nhận`} inputMode="numeric" value={text}
          placeholder="?" style={numInput} disabled={busy}
          onChange={(e) => { setText(digitsOnly(e.target.value)); setConfirming(false); setError(null) }} />
        <span style={{ fontSize: 15, color: 'var(--text2)' }}>cây</span>
        <button type="button" disabled={busy} style={{ ...chip(false), marginLeft: 'auto' }}
          onClick={() => { setText(String(issue.barCount)); setConfirming(false); setError(null) }}>
          Đủ {issue.barCount} cây
        </button>
      </div>
      {zero && <Banner tone="warn">{ZERO_RECEIVE_MESSAGE}</Banner>}
      {error && <Banner tone="err">{error}</Banner>}
      {confirming && view ? (
        <>
          <Banner tone={view.warn ? 'warn' : 'info'}>{view.text}</Banner>
          <button type="button" disabled={busy} style={btn(true, busy)} onClick={() => void send()}>
            {busy ? 'Đang lưu…' : `Đúng, nhận ${view.count} cây`}
          </button>
          <button type="button" disabled={busy} style={btn(false, busy)} onClick={() => setConfirming(false)}>Đếm lại</button>
        </>
      ) : (
        <>
          <button type="button" disabled={count === null || busy} style={btn(true, count === null || busy)} onClick={() => setConfirming(true)}>
            {zero ? 'Nhập từ 1 cây trở lên' : count === null ? 'Nhập số cây đếm được' : 'Xác nhận đã nhận'}
          </button>
        </>
      )}
    </div>
  )
}

export default function SteelReceiveTab({ initialWorkshopId = null, onUserPick }: {
  /** Xưởng chọn sẵn (quét tem Khu nhận sắt). */
  initialWorkshopId?: string | null
  onUserPick?: () => void
}) {
  const scope = useEntryLoad('scope', () => getEntryScope())
  const [picked, setPicked] = useState<string | null>(initialWorkshopId)
  const [done, setDone] = useState<string | null>(null)

  const workshops = scope.data?.workshops ?? []
  const workshopId = picked ?? defaultSteelWorkshopId(workshops)
  const list = useEntryLoad(workshopId && `steel|${workshopId}`, () => listEntrySteelToReceive(workshopId as string))

  const receive = async (issue: BeEntrySteel, count: number): Promise<string | null> => {
    try {
      await receiveEntrySteel(issue.steelIssueId, {
        workshopId: workshopId as string,
        receivedBarCount: count,
      })
    } catch (e) {
      return describeError(e).text
    }
    setDone(`Đã nhận ${issue.materialName} (lệnh ${issue.piCode}).`)
    await list.reload()
    return null
  }

  if (scope.error) return <Banner tone="err">{scope.error}</Banner>
  if (scope.loading || !scope.data) return <div style={loadingText}>Đang tải…</div>

  return (
    <div style={column(16)}>
      {workshops.length === 0 && <Banner tone="warn">Tài khoản này chưa được gắn xưởng nào để nhập. Báo quản trị viên.</Banner>}

      <section style={{ ...card, ...column(10) }}>
        <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0 }}>1. Xưởng nhận sắt</h3>
        <div style={chipRow}>
          {workshops.map((w) => (
            <button key={w.id} type="button" aria-pressed={workshopId === w.id} style={chip(workshopId === w.id)}
              onClick={() => { setPicked(w.id); setDone(null); onUserPick?.() }}>
              {w.name}
            </button>
          ))}
        </div>
      </section>

      {workshopId && (
        <section style={column(12)}>
          <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0 }}>2. Lô sắt chờ nhận</h3>
          {done && <Banner tone="ok">{done}</Banner>}
          {list.error && <Banner tone="err">{list.error}</Banner>}
          {list.loading && <div style={loadingText}>Đang tải…</div>}
          {list.data && list.data.length === 0 && <div style={hintFaint}>Xưởng này không còn lô sắt nào chờ nhận.</div>}
          {(list.data ?? []).map((it) => (
            <SteelRow key={it.steelIssueId} issue={it} onReceive={receive} />
          ))}
        </section>
      )}
    </div>
  )
}
