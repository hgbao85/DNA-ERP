'use client'

/**
 * Khối "Chốt, pat — tồn chung" (lỗi C, 07/12/2026) ở màn Lệnh sản xuất — Phôi: công thức đã bật "Theo tồn chung" báo cắt
 * theo XƯỞNG, không chọn lệnh. Hiện tồn / nhu cầu / tồn âm từ `GET /material-yield-recipes/shared-pool/summary`; "Báo & gửi KCS"
 * = báo cắt (`shared-pool/step-batches`) rồi gửi KCS (`shared-pool/step-bundles`). Số cần 0 vẫn nhập được (báo vượt).
 */
import { useEffect, useState } from 'react'
import { Send } from 'lucide-react'
import { useAuth } from '../../../context/AuthContext'
import { useFetch } from '../../../hooks/useFetch'
import { useRealtimeRefetch } from '../../../realtime/hooks'
import { getWorkshops } from '../../../services/workshops-api'
import {
  getSharedPoolSummary, recordSharedPoolStepBatch, submitSharedPoolStep, type BeSharedPoolSummaryRow,
} from '../../../services/material-yield-recipe-production-api'
import { PROCESS_STEP_LABELS } from '../../../constants/processSteps'
import type { ProcessStep } from '../../../types/sku'
import { errMsg } from '../../../utils/errors'
import { ACCENT, GREEN, RED, AMBER, card, smallBtn, inp, subFilterBtn } from './phoiStyles'
import {
  NEGATIVE_STOCK_TEXT, canLoadSummary, isNegativeStock, parseReportQty, stepsOf, summaryLine, workshopParam,
  buildReportBody, buildSubmitBody, type TonChungRecipe,
} from './tonChungModel'

const PICK_KEY = 'tonChung.workshopId'

export default function TonChungBlock({ readOnly, recipeById, onChanged }: {
  readOnly: boolean
  recipeById: ReadonlyMap<string, TonChungRecipe>
  onChanged?: () => void
}) {
  const { user } = useAuth()
  const [picked, setPicked] = useState('')
  // Nhớ xưởng đã chọn (tài khoản không gắn xưởng) - đọc sau khi mount để không lệch SSR.
  useEffect(() => {
    try { setPicked(window.localStorage.getItem(PICK_KEY) ?? '') } catch { /* trình duyệt chặn localStorage: bỏ qua */ }
  }, [])
  const pick = (id: string) => {
    setPicked(id)
    try { window.localStorage.setItem(PICK_KEY, id) } catch { /* bỏ qua */ }
  }
  const workshopId = workshopParam(user?.workshopId, picked)
  const ready = canLoadSummary(user?.workshopId, picked)
  // Chưa biết xưởng thì KHÔNG gọi BE (BE trả 400 "Chọn xưởng để xem tồn chung").
  const { data, error, refetch } = useFetch(
    () => (ready ? getSharedPoolSummary(workshopId) : Promise.resolve<BeSharedPoolSummaryRow[]>([])),
    [workshopId, ready],
  )
  const { data: workshops } = useFetch(getWorkshops, [])
  useRealtimeRefetch(['qc-reviews', 'production-batches', 'material-yield-recipes', 'stock'], () => { void refetch() })

  const needPick = !user?.workshopId && (workshops?.length ?? 0) > 0
  const rows = data ?? []
  if (!needPick && !error && rows.length === 0) return null

  return (
    <div style={{ marginBottom: 20 }}>
      <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 6 }}>Chốt, pat — tồn chung</div>
      <div style={{ fontSize: 12, color: 'var(--text3)', marginBottom: 10 }}>
        Báo cắt theo xưởng, không chọn lệnh. Hàn báo mảnh xong thì phần mềm tự trừ tồn — không cần lấy phiếu chốt, pat.
      </div>
      {needPick && (
        <label style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 10, fontSize: 13 }}>
          Xưởng
          <select value={picked} onChange={e => pick(e.target.value)} aria-label="Chọn xưởng" style={{ ...inp, width: 'auto', minWidth: 160, textAlign: 'left' }}>
            <option value="">Chọn xưởng…</option>
            {(workshops ?? []).map(w => <option key={w.id} value={w.id}>{w.name}</option>)}
          </select>
        </label>
      )}
      {needPick && !ready && <div style={{ fontSize: 12, color: 'var(--text3)' }}>Chọn xưởng để xem tồn chung.</div>}
      {error && <div role="alert" style={{ fontSize: 12, color: RED }}>{error}</div>}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {rows.map(row => (
          <TonChungCard
            key={`${row.workshopId}:${row.recipeId}`} row={row} recipe={recipeById.get(row.recipeId) ?? null}
            readOnly={readOnly} workshopId={workshopId}
            onChanged={() => { void refetch(); onChanged?.() }}
          />
        ))}
      </div>
    </div>
  )
}

function TonChungCard({ row, recipe, readOnly, workshopId, onChanged }: {
  row: BeSharedPoolSummaryRow; recipe: TonChungRecipe | null; readOnly: boolean; workshopId?: string; onChanged: () => void
}) {
  const steps = stepsOf(row, recipe)
  const [step, setStep] = useState<ProcessStep | ''>(steps[0]?.step ?? '')
  const [qty, setQty] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const cur = steps.find(s => s.step === step) ?? null
  const negative = isNegativeStock(row)

  const submit = async () => {
    if (busy || !step) return
    const q = parseReportQty(qty)
    if (q == null) { setErr('Nhập số lượng đã làm (số nguyên từ 1)'); return }
    setBusy(true); setErr('')
    try {
      await recordSharedPoolStepBatch(buildReportBody(row.recipeId, step, q, workshopId))
      setQty('')
      await submitSharedPoolStep(buildSubmitBody(row.recipeId, step, workshopId))
      onChanged()
    } catch (e) { setErr(errMsg(e, 'Không lưu được đợt - kiểm lại số liệu')) }
    finally { setBusy(false) }
  }

  return (
    <div style={{ ...card, borderColor: negative ? RED : undefined, padding: '12px 16px' }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
        <span style={{ fontWeight: 700, fontSize: 14, overflowWrap: 'anywhere' }}>{row.outputMaterialName}</span>
        <span style={{ fontSize: 12, color: 'var(--text3)' }}>{row.outputMaterialCode} · {row.workshopName}</span>
      </div>
      <div style={{ fontSize: 13, marginTop: 4, color: negative ? RED : 'var(--text2)', fontWeight: negative ? 700 : 400, overflowWrap: 'anywhere' }}>
        {summaryLine(row)}
      </div>
      {negative && <div style={{ fontSize: 12, color: RED, fontWeight: 700, marginTop: 2 }}>{NEGATIVE_STOCK_TEXT}</div>}

      {steps.length === 0 ? (
        <div style={{ fontSize: 12, color: 'var(--text3)', marginTop: 8 }}>Định mức này chưa khai công đoạn nào - báo Admin bổ sung.</div>
      ) : (
        <>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, margin: '10px 0' }}>
            {steps.map(s => (
              <button key={s.step} onClick={() => { setStep(s.step); setErr('') }} style={subFilterBtn(step === s.step)}>
                {PROCESS_STEP_LABELS[s.step]}
              </button>
            ))}
          </div>
          {cur && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, fontSize: 13, marginBottom: 8 }}>
              <div><span style={{ color: 'var(--text3)' }}>Đã báo</span> <b>{cur.reported}</b></div>
              <div><span style={{ color: 'var(--text3)' }}>Chờ KCS duyệt</span> <b style={{ color: AMBER }}>{cur.pendingKcs}</b></div>
              <div><span style={{ color: 'var(--text3)' }}>Đã duyệt</span> <b style={{ color: GREEN }}>{cur.passed}</b></div>
            </div>
          )}
          {!readOnly && (
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <input type="number" min={1} step={1} placeholder="Số lượng" aria-label="Số lượng đã làm" value={qty}
                onChange={e => setQty(e.target.value)} style={{ ...inp, width: 100 }} />
              <span style={{ fontSize: 12, color: 'var(--text3)' }}>{row.unit}</span>
              <button onClick={() => void submit()} disabled={busy}
                style={{ ...smallBtn, background: ACCENT, display: 'inline-flex', alignItems: 'center', gap: 5, cursor: busy ? 'not-allowed' : 'pointer' }}>
                <Send size={13} /> {busy ? '...' : 'Báo & gửi KCS'}
              </button>
            </div>
          )}
          {err && <div role="alert" style={{ marginTop: 8, fontSize: 12, color: RED }}>{err}</div>}
        </>
      )}
    </div>
  )
}
