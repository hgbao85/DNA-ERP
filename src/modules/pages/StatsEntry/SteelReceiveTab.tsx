'use client'

/**
 * Mục "Nhận sắt" của màn "Nhập sản lượng" (09/12/2026): người thống kê nhận sắt thay tem "Khu nhận sắt".
 * Chọn xưởng -> danh sách lô kho đã xuất chờ nhận -> gõ số cây đếm được (bắt buộc; "Đủ N cây" điền nhanh; 0 bị chặn) -> hộp xác
 * nhận -> lưu.
 */

import { useEffect, useRef, useState } from 'react'
import LenhCode from '../../../components/LenhCode'
import { listEntrySteelToReceive, receiveEntrySteel, type BeEntrySteel } from '../../../services/floor-entry-api'
import { describeError, ZERO_RECEIVE_MESSAGE } from '../Floor/floorUi'
import { Banner } from '../Floor/scan/ScanParts'
import { btn, card, chip, column, hint, hintFaint, loadingText, numInput } from '../Floor/scan/scanUi'
import { digitsOnly, receiveConfirm, receiveCountOf } from './steelReceiveModel'
import { useEntryLoad } from './useEntryLoad'

const fmtMm = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.')

function SteelRow({ issue, highlight, onReceive }: {
  issue: BeEntrySteel
  /** Lô được chọn sẵn (bấm "Nhận ngay" từ màn Nhập theo máy): viền nổi, ô số cây được trỏ vào. */
  highlight: boolean
  onReceive: (issue: BeEntrySteel, count: number) => Promise<string | null>
}) {
  const [text, setText] = useState('')
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const lock = useRef(false)
  const boxRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (!highlight) return
    boxRef.current?.scrollIntoView({ block: 'nearest' })
    inputRef.current?.focus({ preventScroll: true })
  }, [highlight])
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
    <div ref={boxRef} style={{ ...card, ...column(12), ...(highlight ? { border: '2px solid var(--blue)' } : null) }}>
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
        <input ref={inputRef} aria-label={`Số cây ${issue.materialName} thực nhận`} inputMode="numeric" value={text}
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

export default function SteelReceiveTab({ workshopId, highlightIssueId = null }: {
  /** Xưởng nhận sắt: lựa chọn xưởng dùng chung của màn (chọn ở dòng tóm tắt phía trên). */
  workshopId: string | null
  /** Lô chọn sẵn (từ "Nhận ngay"): xếp đầu danh sách, nổi bật. */
  highlightIssueId?: string | null
}) {
  const [done, setDone] = useState<string | null>(null)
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

  if (!workshopId) return <div style={hintFaint}>Chọn xưởng nhận sắt ở trên.</div>
  const rows = [...(list.data ?? [])].sort((a, b) => Number(b.steelIssueId === highlightIssueId) - Number(a.steelIssueId === highlightIssueId))

  return (
    <section style={column(12)}>
      <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0 }}>Lô sắt chờ nhận</h3>
      {done && <Banner tone="ok">{done}</Banner>}
      {list.error && <Banner tone="err">{list.error}</Banner>}
      {list.loading && <div style={loadingText}>Đang tải…</div>}
      {list.data && list.data.length === 0 && <div style={hintFaint}>Xưởng này không còn lô sắt nào chờ nhận.</div>}
      {rows.map((it) => (
        <SteelRow key={it.steelIssueId} issue={it} highlight={it.steelIssueId === highlightIssueId} onReceive={receive} />
      ))}
    </section>
  )
}
