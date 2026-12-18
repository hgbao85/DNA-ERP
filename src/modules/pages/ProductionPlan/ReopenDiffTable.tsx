import { useFetch } from '../../../hooks/useFetch'
import { getSku } from '../../../services/sku-api'
import LoadErrorState from '../../../components/LoadErrorState'
import { DIFF_KIND_LABEL, diffEmptyText, diffKind, diffSections, fmtDiffQty, type DiffBranch, type DiffKind } from './reopenDiffModel'

const KIND_STYLE: Record<DiffKind, { color: string; bg: string }> = {
  add: { color: 'var(--fg-2e7d32)', bg: 'var(--bg-e8f5e9)' },
  remove: { color: 'var(--fg-c62828)', bg: 'var(--bg-ffebee)' },
  change: { color: 'var(--fg-3949ab)', bg: 'var(--bg-eef2ff)' },
}

const th: React.CSSProperties = { padding: '8px 10px', textAlign: 'left', fontWeight: 600, color: 'var(--text2)', whiteSpace: 'nowrap', background: 'var(--surface2)' }
const td: React.CSSProperties = { padding: '8px 10px', borderTop: '1px solid var(--border)', verticalAlign: 'top' }

/** Khối "Thay đổi so với bản đang dùng" của SKU sửa lại. Chỉ tải chi tiết SKU (có reopenDiff) khi `reopened`;
 *  `refreshKey` đổi (vd status SKU) thì tải lại. `branch` = chỉ hiện 1 nhánh (màn định mức mảnh / chi tiết). */
export function ReopenDiffTable({ skuId, reopened, branch, refreshKey }: {
  skuId: string
  reopened: boolean | undefined
  branch?: DiffBranch
  refreshKey?: string
}) {
  if (!reopened) return null
  return <ReopenDiffLoader skuId={skuId} branch={branch} refreshKey={refreshKey} />
}

function ReopenDiffLoader({ skuId, branch, refreshKey }: { skuId: string; branch?: DiffBranch; refreshKey?: string }) {
  const { data, isLoading, error, refetch } = useFetch(() => getSku(skuId), [skuId, refreshKey])
  const diff = data?.reopenDiff ?? null
  const sections = diff ? diffSections(diff.lines, branch) : []

  return (
    <div style={{ marginBottom: 20, padding: '12px 16px', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8, minWidth: 0, maxWidth: '100%' }}>
      <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text)', marginBottom: 8 }}>Thay đổi so với bản đang dùng</div>
      {error ? (
        <LoadErrorState error={error} onRetry={refetch} />
      ) : isLoading && !data ? (
        <div style={{ fontSize: 13, color: 'var(--text2)' }}>Đang tải thay đổi…</div>
      ) : !diff ? (
        <div style={{ fontSize: 13, color: 'var(--text2)' }}>Chưa có thông tin thay đổi cho bản sửa này.</div>
      ) : sections.length === 0 ? (
        <div style={{ fontSize: 13, color: 'var(--text2)' }}>{diffEmptyText(branch)}</div>
      ) : (
        sections.map(s => (
          <div key={s.branch} style={{ marginTop: 8 }}>
            {!branch && <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text)', marginBottom: 6 }}>{s.title}</div>}
            <div style={{ overflowX: 'auto', maxWidth: '100%', border: '1px solid var(--border)', borderRadius: 8 }}>
              <table style={{ width: '100%', minWidth: 460, borderCollapse: 'collapse', fontSize: 13 }}>
                <thead>
                  <tr>
                    <th style={th}>Nhóm</th>
                    <th style={th}>Vật tư</th>
                    <th style={{ ...th, textAlign: 'right' }}>Đang dùng</th>
                    <th style={{ ...th, textAlign: 'right' }}>Bản sửa</th>
                  </tr>
                </thead>
                <tbody>
                  {s.lines.map((l, i) => {
                    const kind = diffKind(l)
                    const ks = KIND_STYLE[kind]
                    return (
                      <tr key={i}>
                        <td style={{ ...td, color: 'var(--text2)' }}>{l.group}</td>
                        <td style={{ ...td, color: 'var(--text)', wordBreak: 'break-word' }}>{l.item}</td>
                        <td style={{ ...td, textAlign: 'right', whiteSpace: 'nowrap' }}>
                          {kind === 'add' && <span style={{ marginRight: 6, padding: '1px 8px', borderRadius: 20, fontSize: 11, fontWeight: 600, background: ks.bg, color: ks.color }}>{DIFF_KIND_LABEL.add}</span>}
                          {fmtDiffQty(l.oldQty, l.unit)}
                        </td>
                        <td style={{ ...td, textAlign: 'right', whiteSpace: 'nowrap', fontWeight: 600 }}>
                          {kind === 'remove' && <span style={{ marginRight: 6, padding: '1px 8px', borderRadius: 20, fontSize: 11, fontWeight: 600, background: ks.bg, color: ks.color }}>{DIFF_KIND_LABEL.remove}</span>}
                          {fmtDiffQty(l.newQty, l.unit)}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>
        ))
      )}
    </div>
  )
}
