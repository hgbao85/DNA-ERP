'use client'

/**
 * Tab "Nhập tay" của màn Nhập sản lượng (chỉ tổ Phôi): pat / mảnh vật tư thành phẩm theo lệnh, chân nhôm, chốt - pat tồn chung.
 * Dùng lại nguyên 3 màn của tổ Phôi (VatTuTpDetail, ChanNhomDetail, TonChungBlock) ở chế độ nhập thay `entryMode`: trong chế độ
 * này các màn đó có ô chọn công nhân và gọi họ route nhập thay. Màn này chỉ lo phần chọn lệnh + mảnh / chân nhôm.
 */

import { useMemo, useState } from 'react'
import LenhCode from '../../../components/LenhCode'
import { useRealtimeRefetch } from '../../../realtime/hooks'
import * as api from '../../../services/api'
import { Banner } from '../Floor/scan/ScanParts'
import { chipRow, column, hint, hintFaint, label, loadingText, pickChip } from '../Floor/scan/scanUi'
import ChanNhomDetail from '../Phoi/ChanNhomDetail'
import TonChungBlock from '../Phoi/TonChungBlock'
import type { TonChungRecipe } from '../Phoi/tonChungModel'
import VatTuTpDetail from '../Phoi/VatTuTpDetail'
import { buildManualPiRows, chanNhomLine, vatTuTpKey, vatTuTpLine } from './manualEntryModel'
import { useEntryLoad } from './useEntryLoad'

const NO_RECIPES: ReadonlyMap<string, TonChungRecipe> = new Map()

export default function ManualEntryTab({ workshopId }: {
  /** Xưởng Phôi đã chọn (lựa chọn dùng chung của màn) - chân nhôm, chốt, pat tồn chung nhập cho xưởng này. */
  workshopId: string | null
}) {
  const { data, error, loading, reload } = useEntryLoad('manual', async () => {
    const [orders, recipes] = await Promise.all([api.listProductionOrdersForStage(), api.getMaterialYieldRecipes()])
    const piIds = [...new Set(orders.map((o) => o.productionInvoiceId))]
    const [plans, demands] = await Promise.all([
      orders.length ? api.getProductionBatchPlanBatch(orders.map((o) => o.id), 'PHOI') : Promise.resolve({}),
      Promise.all(piIds.map(async (id) => [id, await api.getMaterialYieldRecipeDemand(id).catch(() => [])] as const)),
    ])
    const recipeById = new Map(recipes.map((r) => [String(r.id), r]))
    return { recipeById, rows: buildManualPiRows(orders, plans, new Map(demands), recipeById) }
  })
  const [piId, setPiId] = useState<string | null>(null)
  const [vatKey, setVatKey] = useState<string | null>(null)
  const [chanId, setChanId] = useState<string | null>(null)

  const rows = useMemo(() => data?.rows ?? [], [data])
  const pi = rows.find((r) => r.productionInvoiceId === piId) ?? null
  const vat = pi && vatKey ? pi.vatTuTp.find((v) => vatTuTpKey(v) === vatKey) ?? null : null
  const chan = pi && chanId ? pi.chanNhom.find((c) => c.recipeId === chanId) ?? null : null
  const refetch = () => { void reload() }
  // KCS chấm chân nhôm của lệnh đang mở thì số "Cần sản xuất thêm" ở đầu trang đổi theo (26/12/2026).
  useRealtimeRefetch(['qc-reviews'], refetch, { filter: payload => chanId !== null && payload.parentId === piId })

  if (vat) {
    return <VatTuTpDetail key={vatKey} item={vat} readOnly={false} entryMode onBack={() => setVatKey(null)} onRefetch={refetch} />
  }
  if (chan) {
    return <ChanNhomDetail key={chanId} item={chan} readOnly={false} entryMode onBack={() => setChanId(null)} onRefetch={refetch} />
  }

  return (
    <div style={column(16)}>
      <div style={hint}>
        Pat, mảnh vật tư thành phẩm, chân nhôm và chốt - pat dùng chung. Chọn lệnh rồi chọn mục cần nhập; lúc lưu nhớ chọn công nhân đã làm.
      </div>

      {workshopId
        ? <TonChungBlock key={workshopId} readOnly={false} entryMode workshopId={workshopId} recipeById={data?.recipeById ?? NO_RECIPES} onChanged={refetch} />
        : <div style={hintFaint}>Chọn xưởng ở trên để nhập pat, chân nhôm, chốt tồn chung.</div>}

      {error && <Banner tone="err">{error}</Banner>}
      {loading && <div style={loadingText}>Đang tải…</div>}
      {data && rows.length === 0 && <Banner tone="info">Chưa có lệnh nào có pat hoặc chân nhôm cần nhập.</Banner>}
      {rows.length > 0 && (
        <div>
          <div style={label}>Lệnh sản xuất</div>
          <div style={chipRow}>
            {rows.map((r) => (
              <button key={r.productionInvoiceId} type="button" aria-pressed={piId === r.productionInvoiceId} style={pickChip(piId === r.productionInvoiceId)}
                onClick={() => { setPiId(r.productionInvoiceId); setVatKey(null); setChanId(null) }}>
                <LenhCode piCode={r.piCode} />
              </button>
            ))}
          </div>
        </div>
      )}

      {pi && pi.vatTuTp.length > 0 && (
        <div>
          <div style={label}>Pat, mảnh vật tư thành phẩm</div>
          <div style={column(8)}>
            {pi.vatTuTp.map((v) => (
              <button key={vatTuTpKey(v)} type="button" style={{ ...pickChip(false), width: '100%', justifyContent: 'flex-start' }}
                onClick={() => setVatKey(vatTuTpKey(v))}>
                {vatTuTpLine(v)}
              </button>
            ))}
          </div>
        </div>
      )}

      {pi && pi.chanNhom.length > 0 && (
        <div>
          <div style={label}>Chân nhôm</div>
          <div style={column(8)}>
            {pi.chanNhom.map((c) => (
              <button key={c.recipeId} type="button" style={{ ...pickChip(false), width: '100%', justifyContent: 'flex-start' }}
                onClick={() => setChanId(c.recipeId)}>
                {chanNhomLine(c)}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
