'use client'

/**
 * Cách cắt của 1 bảng nhập từ tool, chỉ để xem (28/12/2026): chỗ người nhập đã sửa so với file + bảng từng loại sắt. `load` = đường đọc hợp
 * với quyền của người đang xem.
 */
import type { CuttingProposal } from '../../../services/cutting-proposals-api'
import LoadingState from '../../../components/LoadingState'
import LoadErrorState from '../../../components/LoadErrorState'
import { useIsMobile } from '../../../hooks/useMediaQuery'
import { useKeyedFetch } from '../../../hooks/useKeyedFetch'
import { SolveLinesTable } from './CuttingSolvePanel'
import { importChangeText } from './cutSourceRules'

export default function ImportedPlanView({ id, load }: { id: string; load: (id: string) => Promise<CuttingProposal> }) {
  const isMobile = useIsMobile()
  const { data, isLoading, error, refetch } = useKeyedFetch(id, () => load(id))
  if (isLoading) return <LoadingState />
  if (error || !data) return <LoadErrorState error={error ?? 'Không tải được bảng cắt'} onRetry={refetch} />
  const changes = data.importChanges ?? []
  return (
    <div style={{ border: '1px solid var(--border)', borderRadius: 8, overflow: 'hidden' }}>
      {changes.length > 0 && (
        <div style={{ padding: '9px 12px', borderBottom: '1px solid var(--border)', background: 'var(--surface2)', fontSize: 13, overflowWrap: 'anywhere' }}>
          <b>Đã sửa so với file</b>
          <ul style={{ margin: '4px 0 0', paddingLeft: 18 }}>
            {changes.map((c, i) => <li key={i}>{importChangeText(c)}</li>)}
          </ul>
        </div>
      )}
      <SolveLinesTable
        lines={data.lines ?? []}
        totalBarsAll={data.totalBarsAll}
        wastePercentage={data.wastePercentage}
        isMobile={isMobile}
        machineContext={data.machineContext}
        noRecompute
        imported
        importPins={data.importPins}
      />
    </div>
  )
}
