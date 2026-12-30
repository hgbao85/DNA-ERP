'use client'
import { useRef, useState } from 'react'
import { Workflow } from 'lucide-react'
import { fmtNum } from '../../../../utils/numberFormat'
import { Chip } from '../../Boss/bossUi'
import { useFetch } from '../../../../hooks/useFetch'
import {
  getMaterialYieldRecipes, createMaterialYieldRecipe, updateMaterialYieldRecipe, deleteMaterialYieldRecipe,
  getMaterials, getMaterialGroups,
} from '../../../../services/api'
import { MATERIAL_GROUP_SYSTEM_KEYS } from '../../../../constants/materialGroupSystemKeys'
import { PROCESS_STEPS, PROCESS_STEP_LABELS } from '../../../../constants/processSteps'
import type { ProcessStep } from '../../../../types/sku'
import AdminEntityPage, { type AdminEntityConfig } from '../shared/AdminEntityPage'
import SearchableSelect from '../../../../components/SearchableSelect'
import Modal from '../../../../components/Modal'
import { btnSecondary } from '../../../../styles/buttons'
import MissingRecipeBanner from './MissingRecipeBanner'
import { getMissingYieldRecipes, recomputeSharedPoolPurchase } from '../../../../services/material-yield-recipes-api'
import {
  backendErrorText, formatSharedPoolSince, recomputeResultLines, sharedPoolColumnText, sharedPoolPatchValue,
  type SharedPoolRecomputeResult,
} from './materialYieldRecipesModel'

interface MaterialYieldRecipe {
  id: number
  outputMaterialId: string
  outputMaterialCode: string
  outputMaterialName: string
  inputMaterialId: string
  inputMaterialCode: string
  inputMaterialName: string
  piecesPerBar: number
  processSteps: ProcessStep[]
  isActive: boolean
  /** Giờ bật "Theo tồn chung" (ISO); null = theo lệnh. */
  sharedPoolSince?: string | null
  /** Trường ảo của form: đang bật tồn chung hay không (suy từ sharedPoolSince). */
  sharedPool?: boolean
}

/** Nút Admin "Tính mua tồn chung" (làm bù khi lượt tự động sau duyệt lỗi, hoặc ngày mới bật). Hiện kết quả từng xưởng / câu lỗi 409. */
function RecomputeSharedPoolButton({ onDone }: { onDone: () => void }) {
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState(false)
  const [lines, setLines] = useState<string[]>([])
  const [error, setError] = useState('')
  const run = async () => {
    if (busy) return
    setBusy(true); setError(''); setLines([]); setOpen(true)
    try {
      const res: SharedPoolRecomputeResult = await recomputeSharedPoolPurchase()
      setLines(recomputeResultLines(res))
      onDone()
    } catch (e) {
      setError(backendErrorText(e, 'Không tính mua tồn chung được'))
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <button
        onClick={() => void run()}
        disabled={busy}
        title="Tính lại số cần mua cho chốt, pat đang theo tồn chung của từng xưởng"
        style={{ ...btnSecondary, padding: '7px 14px', fontWeight: 600, opacity: busy ? 0.6 : 1 }}
      >
        {busy ? 'Đang tính…' : 'Tính mua tồn chung'}
      </button>
      <Modal open={open} onClose={() => { if (!busy) setOpen(false) }} maxWidth={560}>
        <div style={{ fontSize: 16, fontWeight: 700, marginBottom: 12 }}>Tính mua tồn chung</div>
        {busy && <div style={{ fontSize: 13, color: 'var(--text3)' }}>Đang tính…</div>}
        {error && <div role="alert" style={{ fontSize: 13, color: 'var(--fg-c62828)', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{error}</div>}
        {lines.length > 0 && (
          <div style={{ fontSize: 13, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', lineHeight: 1.6 }}>{lines.join('\n')}</div>
        )}
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 16 }}>
          <button onClick={() => setOpen(false)} disabled={busy} style={btnSecondary}>Đóng</button>
        </div>
      </Modal>
    </>
  )
}

/**
 * Admin > Danh mục hệ thống > Định mức vật tư thành phẩm (2026-10-01) — CRUD MaterialYieldRecipe
 * ("1 vật tư vào cắt ra N vật tư ra", vd thanh nhôm → chân nhôm). Vật tư ra PHẢI thuộc nhóm Sắt +
 * nhóm con "Vật tư thành phẩm" (steelSubGroup=FINISHED_COMPONENT, xem MaterialsPage.tsx field
 * "Nhóm con Sắt") - BE tự validate lại (MaterialYieldRecipesService.assertFinishedComponentSteel),
 * ở đây chỉ lọc picker cho đỡ chọn nhầm.
 *
 * `canManageActive` (2026-10-01, theo yêu cầu người dùng "để an toàn hơn") - cờ "Hoạt động" (ẩn/
 * hiện định mức khỏi màn tính nhu cầu bên Thủ kho/Phôi) chỉ Admin được thấy/sửa. NV Định mức mảnh
 * (SPEC_STEEL, dùng chung CHÍNH component này qua MfgApp.tsx) không thấy cột lẫn ô này trong form -
 * vẫn sửa được mọi field khác bình thường, giá trị isActive hiện có giữ nguyên khi họ lưu (xem
 * AdminEntityPage.openEdit() copy nguyên row vào values, không phụ thuộc field nào đang hiện).
 */
export default function MaterialYieldRecipesPage({ canManageActive = true }: { canManageActive?: boolean } = {}) {
  const { data: materialsData } = useFetch(() => getMaterials(), [])
  const { data: groupsData } = useFetch(() => getMaterialGroups(), [])
  const missing = useFetch(() => getMissingYieldRecipes(), [])
  const materials = materialsData ?? []
  const groups = groupsData ?? []
  const steelGroupId = groups.find(g => g.systemKey === MATERIAL_GROUP_SYSTEM_KEYS.STEEL_BAR)?.id
  const materialDisplayLabel = (m: { name: string; spec?: string | null }) => m.spec ? `${m.name} — ${m.spec}` : m.name
  const outputMaterials = materials.filter(m => m.steelSubGroup === 'FINISHED_COMPONENT')
  const inputMaterials = materials.filter(m => m.materialGroupId === steelGroupId)
  // Giờ bật tồn chung đang lưu theo id - để chỉ gửi `sharedPool` khi Admin thật sự đổi ô.
  const sinceById = useRef<Map<string, string | null>>(new Map())
  const materialLabel = (id: string, fallback?: string) => {
    const m = materials.find(m => String(m.id) === id)
    return m ? materialDisplayLabel(m) : (fallback ?? id)
  }

  const config: AdminEntityConfig<MaterialYieldRecipe> = {
    title: 'Định mức vật tư thành phẩm',
    icon: <Workflow size={18} color="var(--text2)" />,
    searchFields: ['outputMaterialCode', 'outputMaterialName', 'inputMaterialCode', 'inputMaterialName'],
    searchPlaceholder: 'Tìm theo mã hoặc tên vật tư...',
    emptyMessage: 'Chưa có định mức nào — vào đây khai "1 vật tư vào cắt ra N vật tư ra" (vd thanh nhôm → chân nhôm)',
    addLabel: 'Thêm định mức VTTP',
    pageSize: 10,
    columns: [
      { key: 'outputMaterialCode', label: 'Vật tư ra', render: m => materialLabel(m.outputMaterialId, m.outputMaterialName) },
      { key: 'inputMaterialCode', label: 'Vật tư vào', render: m => materialLabel(m.inputMaterialId, m.inputMaterialName) },
      { key: 'piecesPerBar', label: 'Số vật tư ra / 1 đơn vị vào', align: 'right', render: m => fmtNum(m.piecesPerBar) },
      {
        key: 'processSteps', label: 'Công đoạn',
        render: m => m.processSteps.length ? m.processSteps.map(s => PROCESS_STEP_LABELS[s]).join(', ') : '—',
      },
      ...(canManageActive
        ? [{ key: 'isActive' as const, label: 'Hoạt động', render: (m: MaterialYieldRecipe) => <Chip tone={m.isActive ? 'ok' : 'neutral'}>{m.isActive ? 'Có' : 'Không'}</Chip> }]
        : []),
      ...(canManageActive
        ? [{ key: 'sharedPoolSince' as const, label: 'Tồn chung', render: (m: MaterialYieldRecipe) => sharedPoolColumnText(m.sharedPoolSince) }]
        : []),
    ],
    formFields: [
      {
        name: 'outputMaterialId', label: 'Vật tư ra (phải thuộc nhóm Sắt — Vật tư thành phẩm)', type: 'custom',
        required: true,
        Render: ({ value, setField }) => {
          const selected = outputMaterials.find(m => String(m.id) === String(value ?? ''))
          return (
            <div>
              <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text2)', marginBottom: 6 }}>
                Vật tư ra (phải thuộc nhóm Sắt — Vật tư thành phẩm) <span style={{ color: 'var(--fg-c62828)' }}>*</span>
              </div>
              <SearchableSelect
                displayValue={selected ? materialDisplayLabel(selected) : ''}
                options={outputMaterials}
                getKey={m => String(m.id)}
                getSearchText={m => `${m.name} ${m.spec ?? ''}`}
                renderOption={m => <span>{materialDisplayLabel(m)}</span>}
                onSelect={m => setField('outputMaterialId', String(m.id))}
                placeholder="Nhập để tìm hoặc chọn…"
                emptyText="Không tìm thấy — vật tư phải thuộc nhóm Sắt, nhóm con Vật tư thành phẩm"
              />
            </div>
          )
        },
      },
      {
        name: 'inputMaterialId', label: 'Vật tư vào (nguyên liệu mua)', type: 'custom',
        required: true,
        Render: ({ value, setField }) => {
          const selected = inputMaterials.find(m => String(m.id) === String(value ?? ''))
          return (
            <div>
              <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text2)', marginBottom: 6 }}>
                Vật tư vào (nguyên liệu mua) <span style={{ color: 'var(--fg-c62828)' }}>*</span>
              </div>
              <SearchableSelect
                displayValue={selected ? materialDisplayLabel(selected) : ''}
                options={inputMaterials}
                getKey={m => String(m.id)}
                getSearchText={m => `${m.name} ${m.spec ?? ''}`}
                renderOption={m => <span>{materialDisplayLabel(m)}</span>}
                onSelect={m => setField('inputMaterialId', String(m.id))}
                placeholder="Nhập để tìm hoặc chọn…"
                emptyText="Không tìm thấy — vật tư phải thuộc nhóm Sắt"
              />
            </div>
          )
        },
      },
      {
        name: 'piecesPerBar', label: 'Số vật tư ra / 1 đơn vị vào', type: 'number', required: true,
        placeholder: 'VD: 12 = 1 thanh nhôm cắt được 12 chân',
      },
      {
        // Tick sẵn "Cắt" khi tạo mới (2026-10-01, theo yêu cầu người dùng) - mọi vật tư thành phẩm
        // gia công từ nguyên liệu mua đều phải qua Phôi cắt trước, đỡ phải tự bấm mỗi lần.
        name: 'processSteps', label: 'Công đoạn', type: 'custom', excludeFromPayload: false,
        defaultValue: ['CAT'],
        Render: ({ value, setField }) => {
          const steps = (value as ProcessStep[] | undefined) ?? []
          const toggle = (step: ProcessStep) => {
            setField('processSteps', steps.includes(step) ? steps.filter(s => s !== step) : [...steps, step])
          }
          return (
            <div>
              <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--text3)', marginBottom: 4, textTransform: 'uppercase' }}>Công đoạn</div>
              <div style={{ display: 'flex', gap: 10, rowGap: 6, flexWrap: 'wrap' }}>
                {PROCESS_STEPS.map(step => (
                  <label key={step} style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 13, color: 'var(--text2)', cursor: 'pointer', whiteSpace: 'nowrap' }}>
                    <input type="checkbox" checked={steps.includes(step)} onChange={() => toggle(step)} />
                    {PROCESS_STEP_LABELS[step]}
                  </label>
                ))}
              </div>
            </div>
          )
        },
      },
      ...(canManageActive
        ? [{ name: 'isActive' as const, label: 'Hoạt động', type: 'checkbox' as const, defaultValue: true }]
        : []),
      // Lỗi C (07/12/2026): chỉ Admin, chỉ khi sửa. BE từ chối (400) nếu còn dòng "đi kèm đan" hoặc (khi tắt) còn tồn / dòng mua mở
      // - câu lỗi hiện nguyên văn ở đầu form.
      ...(canManageActive
        ? [{
            name: 'sharedPool', label: 'Theo tồn chung', type: 'custom' as const,
            showIf: (v: Partial<MaterialYieldRecipe>) => v.id != null,
            Render: ({ value, values, setField }: { value: unknown; values: Partial<MaterialYieldRecipe>; setField: (name: string, value: unknown) => void }) => {
              const since = formatSharedPoolSince(values.sharedPoolSince)
              return (
                <div>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 600, color: 'var(--text2)', cursor: 'pointer', textAlign: 'left' }}>
                    <input type="checkbox" style={{ width: 'auto', flex: 'none', margin: 0 }} checked={value === true} onChange={e => setField('sharedPool', e.target.checked)} />
                    Theo tồn chung
                  </label>
                  <div style={{ fontSize: 12, color: 'var(--text3)', marginTop: 4, overflowWrap: 'anywhere' }}>
                    Bật: chốt / pat này tính theo tồn chung của xưởng, không theo lệnh
                    {since ? `. Đang bật từ ${since}.` : '. Hiện đang theo lệnh.'}
                  </div>
                </div>
              )
            },
          }]
        : []),
    ],
    toolbarExtra: canManageActive ? ({ refetch }: { refetch: () => void }) => <RecomputeSharedPoolButton onDone={refetch} /> : undefined,
    deleteConfirm: m => ({
      title: 'Xóa định mức',
      message: `Xóa định mức "${materialLabel(m.outputMaterialId, m.outputMaterialName)}" ← "${materialLabel(m.inputMaterialId, m.inputMaterialName)}"? Hành động này không thể hoàn tác.`,
    }),
    // Khai / bật / xoá công thức xong thì dải cảnh báo phải đổi theo.
    onMutate: () => { void missing.refetch() },
    guardSave: () => (materialsData == null || groupsData == null ? 'Chưa tải được danh sách Vật tư - thử lại' : undefined),
    api: {
      list: async () => {
        const rows = await getMaterialYieldRecipes()
        sinceById.current = new Map(rows.map(r => [String(r.id), r.sharedPoolSince ?? null]))
        return rows.map(r => ({ ...r, sharedPool: !!r.sharedPoolSince }))
      },
      create: (data) => createMaterialYieldRecipe(data),
      update: (id, data) => updateMaterialYieldRecipe(id, {
        ...data,
        sharedPool: sharedPoolPatchValue(data.sharedPool, sinceById.current.get(String(id))),
      }),
      remove: (id) => deleteMaterialYieldRecipe(id),
    },
  }

  return (
    <>
      <MissingRecipeBanner rows={missing.data} error={missing.error} />
      <AdminEntityPage config={config} />
    </>
  )
}
