'use client'
import { useEffect, useRef, useState } from 'react'
import { Building2, CheckCircle2, ClipboardList, QrCode, Scissors, ShoppingCart } from 'lucide-react'
import { useFetch } from '../../../hooks/useFetch'
import { getSystemConfig, updateSystemConfig } from '../../../services/api'
import { CUT_IMPORT_CHANGED } from '../CutImport/useCutImportStatus'
import { invalidateCutSources } from '../ProductionPlan/useCutSources'
import { getWorkshops } from '../../../services/workshops-api'
import type { Workshop } from '../../../types/workshop'
import type { SolverMachine, SystemConfig } from '../../../types/admin'
import LoadingState from '../../../components/LoadingState'
import LoadErrorState from '../../../components/LoadErrorState'
import { BossPageHeader } from '../Boss/bossUi'
// Tiền tố số LSX
import { parseLsxPrefixes } from '../../../utils/lenhCode'
import { invalidateLsxPrefixes } from '../../../hooks/useLsxPrefixes'
import { invalidatePlanningParams } from '../../../hooks/usePlanningParams'
import { countableUnitsError, invalidateCountableUnits, parseCountableUnits } from '../../../hooks/useCountableUnits'
import { FIELDS, fieldTab, type TabId } from './systemConfig/configFields'
import type { ConfigForm } from './systemConfig/fieldParts'
import IpAllowlist from './systemConfig/IpAllowlist'
import MachineTab from './systemConfig/MachineTab'
import { machineOfKey, tabOfKey, type McKey, type SpecRow } from './systemConfig/mcFields'
import { CapacityBlock, ContainerVolumeBlock, CountableUnitsBlock, LsxPrefixBlock } from './systemConfig/PlanningBlocks'
import { helpStyle, inputStyle, labelStyle } from './systemConfig/systemConfigStyles'
import { lsxPrefixError, requiredFieldError, validateConfig, type McErrors, type McText } from './systemConfig/validate'
import { buttonStyle } from '../../../components/ui/Button'
import { useHScrollActive } from '../../../hooks/useHScrollActive'
import { useIsMobile } from '../../../hooks/useMediaQuery'

const TABS: { id: TabId; label: string; icon: React.ReactNode; desc: string }[] = [
  { id: 'cong-ty', label: 'Công ty', icon: <Building2 size={15} />, desc: 'Thông tin chung của công ty, chỉ để tham khảo.' },
  {
    id: 'xuong', label: 'Xưởng & tem QR', icon: <QrCode size={15} />,
    desc: 'Địa chỉ in trên tem QR máy xưởng (màn Sản lượng xưởng đọc).',
  },
  { id: 'may-cat', label: 'Máy cắt', icon: <Scissors size={15} />, desc: 'Bảng cắt của từng xưởng lấy từ đâu và thông số máy cắt.' },
  {
    id: 'ke-hoach', label: 'Kế hoạch sản xuất', icon: <ClipboardList size={15} />,
    desc: 'Tiền tố số LSX, thể tích cont và năng lực sản xuất.',
  },
  {
    id: 'mua-kho', label: 'Mua hàng & kho', icon: <ShoppingCart size={15} />,
    desc: 'Đơn vị đếm: vật tư tính theo cái, tấm, gói... được làm tròn lên số nguyên khi mua, nhận và xuất.',
  },
]

const LSX_ERROR_SUMMARY = 'Ô “Tiền tố số LSX” chưa hợp lệ — xem thông báo màu đỏ dưới ô.'
const UNITS_ERROR_SUMMARY = 'Ô “Danh sách đơn vị đếm” chưa hợp lệ — xem thông báo màu đỏ dưới ô.'
const FIELD_ERROR_SUMMARY = 'Có ô chưa hợp lệ — xem thông báo màu đỏ dưới từng ô (tab có chấm đỏ).'

function TabBar({ tab, errTabs, onTab }: { tab: TabId; errTabs: Set<TabId>; onTab: (t: TabId) => void }) {
  const { ref, fadeStyle } = useHScrollActive<HTMLDivElement>([tab])
  return (
    // 17/12: kẻ đáy bằng bóng inset, tab không lấn -1 px (lấn làm khung cuộn dư 1 px: thanh cuộn dọc thừa) - như UnderlineTabs.
    <div ref={ref} role="tablist" aria-label="Nhóm cấu hình" style={{ ...fadeStyle, display: 'flex', gap: 4, overflowX: 'auto', boxShadow: 'inset 0 -1px 0 var(--border)', marginBottom: 'var(--space-4)', maxWidth: 720 }}>
      {TABS.map((t) => {
        const active = t.id === tab
        return (
          <button
            key={t.id}
            type="button"
            role="tab"
            id={`cfg-tab-${t.id}`}
            aria-selected={active}
            aria-controls="cfg-tabpanel"
            onClick={() => onTab(t.id)}
            style={{
              position: 'relative', display: 'inline-flex', alignItems: 'center', gap: 7, padding: '8px 14px', fontSize: 13,
              fontWeight: 600, flexShrink: 0, whiteSpace: 'nowrap', minHeight: 40,
              border: 'none', borderBottom: `2px solid ${active ? 'var(--module-accent, var(--blue))' : 'transparent'}`,
              borderRadius: 0, cursor: 'pointer', background: 'transparent',
              color: active ? 'var(--module-accent, var(--blue))' : 'var(--text2)',
            }}
          >
            {t.icon}{t.label}
            {errTabs.has(t.id) && (
              <span aria-label="có ô chưa hợp lệ" style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--fg-c62828)' }} />
            )}
          </button>
        )
      })}
    </div>
  )
}

function SaveBar({ saving, hasChanges, savedAt, onSave }: {
  saving: boolean; hasChanges: boolean; savedAt: Date | null; onSave: () => void
}) {
  const isMobile = useIsMobile()
  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', borderTop: '1px solid var(--border)', padding: 'var(--space-3) 0',
      // Khung cuộn AppShell chừa đệm đáy 48 (máy tính) / 32 (điện thoại): đặt bottom âm bằng đệm đó để thanh dính sát đáy khung.
      position: 'sticky', bottom: isMobile ? -32 : -48, zIndex: 5, background: 'var(--surface)', boxShadow: '0 -4px 8px -6px rgba(0,0,0,0.15)',
    }}>
      <button
        onClick={onSave}
        disabled={saving}
        style={{ ...buttonStyle('primary', 'md'), cursor: saving ? 'not-allowed' : 'pointer', opacity: saving ? 0.7 : 1 }}
      >
        {saving ? 'Đang lưu...' : 'Lưu thay đổi'}
      </button>
      {hasChanges ? (
        <span style={{ fontSize: 12, color: 'var(--text2)' }}>Có thay đổi chưa lưu</span>
      ) : savedAt && (
        <span role="status" style={{
          display: 'inline-flex', alignItems: 'center', gap: 6, padding: '5px 10px', borderRadius: 8, fontSize: 13, fontWeight: 600,
          color: 'var(--fg-2e7d32)', background: 'var(--bg-e8f5e9)',
        }}>
          <CheckCircle2 size={15} aria-hidden />
          Đã lưu lúc {savedAt.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}
        </span>
      )}
    </div>
  )
}

/** Các ô chữ của nhóm Công ty / Xưởng & tem QR thuộc tab đang mở. */
function CompanyFields({ form, tab }: { form: ConfigForm; tab: TabId }) {
  return (
    <>
      {FIELDS.filter((f) => fieldTab(f.name) === tab).map((f) => (
        <div key={f.name}>
          <label style={labelStyle}>
            {f.label}{f.required && <span style={{ color: 'var(--fg-c62828)' }}> *</span>}
          </label>
          <input
            value={form.values[f.name] ?? ''}
            onChange={(e) => form.patch({ [f.name]: e.target.value })}
            placeholder={f.placeholder}
            style={inputStyle}
          />
          {f.help && <div style={helpStyle}>{f.help}</div>}
        </div>
      ))}
    </>
  )
}

export default function SystemConfigPage() {
  const { data, isLoading, error: loadError, refetch } = useFetch<SystemConfig>(getSystemConfig)
  // Chỉnh sửa được giữ dưới dạng "draft" đè lên dữ liệu đã fetch, thay vì đồng bộ qua useEffect+setState (dễ gây render lồng) -
  // draft reset về rỗng sau mỗi lần lưu thành công.
  const [draft, setDraft] = useState<Partial<SystemConfig>>({})
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Giờ lưu thành công gần nhất - giữ tới khi sửa tiếp (chữ "Đã lưu" cũ tự tắt sau 2,5 giây, dễ tưởng chưa lưu).
  const [savedAt, setSavedAt] = useState<Date | null>(null)
  const [tab, setTab] = useState<TabId>('cong-ty')
  // Máy đang xem thông số ở tab Máy cắt; null = theo máy mặc định đã lưu.
  const [mcView, setMcView] = useState<SolverMachine | null>(null)
  // Chữ đang gõ của nhóm "Máy cắt" (khoá = tên field). Lỗi kiểm tra hiện NGAY dưới ô sai, không chỉ một dòng chung ở cuối form.
  const [mcText, setMcText] = useState<McText>({})
  const [mcErrors, setMcErrors] = useState<McErrors>({})
  // Danh sách xưởng cho nhóm "Theo xưởng" của tab Máy cắt. Đọc lỗi thì nhóm báo không tải được, phần còn lại vẫn dùng.
  const [workshops, setWorkshops] = useState<Workshop[]>([])
  const [workshopsError, setWorkshopsError] = useState<string | null>(null)
  // Bảng số cây/bó theo quy cách đang soạn (null = chưa sửa, hiện theo dữ liệu đã lưu) + lỗi từng dòng (khoá = key dòng).
  const [specRows, setSpecRows] = useState<SpecRow[] | null>(null)
  const [specRowErrors, setSpecRowErrors] = useState<Record<number, string>>({})
  const specKeySeq = useRef(1000)
  // Chữ đang gõ ở ô "Tiền tố số LSX" (undefined = chưa sửa).
  const [lsxText, setLsxText] = useState<string | undefined>(undefined)
  // Chữ đang gõ ở ô "Danh sách đơn vị đếm" (undefined = chưa sửa).
  const [unitsText, setUnitsText] = useState<string | undefined>(undefined)
  useEffect(() => {
    getWorkshops()
      .then(setWorkshops)
      .catch((e) => setWorkshopsError(e instanceof Error ? e.message : 'Không tải được danh sách xưởng'))
  }, [])

  const values: SystemConfig | null = data ? { ...data, ...draft } : null

  /** Lưu xong: mọi bản nháp về rỗng, nạp lại cho các màn khác dùng tiền tố LSX / thông số kế hoạch mới. */
  const resetAfterSave = () => {
    setSavedAt(new Date())
    setDraft({})
    setMcText({})
    setMcErrors({})
    setSpecRows(null)
    setSpecRowErrors({})
    setLsxText(undefined)
    setUnitsText(undefined)
    invalidateLsxPrefixes()
    invalidateCountableUnits()
    invalidatePlanningParams()
    invalidateCutSources()
    // Mục "Nhập bảng cắt" ở menu hiện / ẩn ngay theo ô "Bảng cắt lấy từ".
    window.dispatchEvent(new Event(CUT_IMPORT_CHANGED))
  }

  /** Ô sai đang ở tab đang mở thì ở lại; không thì chuyển sang tab của ô sai đầu tiên (và sang thẻ máy có ô sai). */
  const revealErrors = (errKeys: McKey[]) => {
    if (!errKeys.some((k) => tabOfKey(k) === tab)) setTab(tabOfKey(errKeys[0]))
    const viewing = mcView ?? data?.solverMachine ?? 'laser'
    const errMachines = errKeys.map(machineOfKey).filter((m): m is SolverMachine => m !== null)
    if (errMachines.length > 0 && !errMachines.includes(viewing)) setMcView(errMachines[0])
  }

  const handleSave = async () => {
    if (!values) return
    const missing = requiredFieldError(values)
    if (missing) { setTab('cong-ty'); setError(missing); return }
    // Đổi chữ đang gõ thành số, báo lỗi ngay tại ô thay vì để BE trả 400.
    const { next, errs, specRowErrors } = validateConfig({ values, mcText, specRows, workshops })
    if (specRowErrors) setSpecRowErrors(specRowErrors)
    if (lsxText !== undefined) {
      if (lsxPrefixError(lsxText)) { setTab('ke-hoach'); setError(LSX_ERROR_SUMMARY); return }
      next.lsxPrefixes = parseLsxPrefixes(lsxText)
    }
    if (unitsText !== undefined) {
      if (countableUnitsError(unitsText)) { setTab('mua-kho'); setError(UNITS_ERROR_SUMMARY); return }
      next.countableUnits = parseCountableUnits(unitsText)
    }
    setMcErrors(errs)
    const errKeys = Object.keys(errs) as McKey[]
    if (errKeys.length > 0) { revealErrors(errKeys); setError(FIELD_ERROR_SUMMARY); return }
    setError(null)
    setSaving(true)
    try {
      await updateSystemConfig(next)
      resetAfterSave()
      await refetch()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không thể lưu cấu hình')
    } finally {
      setSaving(false)
    }
  }

  if (isLoading) return <LoadingState />
  if (loadError || !values) return <LoadErrorState error={loadError ?? 'Không rõ nguyên nhân'} onRetry={refetch} />

  const form: ConfigForm = {
    values,
    text: mcText,
    errors: mcErrors,
    setText: (key, value) => {
      setMcText((t) => ({ ...t, [key]: value }))
      setMcErrors((er) => ({ ...er, [key]: undefined }))
    },
    patch: (p) => setDraft((d) => ({ ...d, ...p })),
  }
  const hasChanges = Object.keys(draft).length > 0 || Object.keys(mcText).length > 0 || specRows !== null || lsxText !== undefined || unitsText !== undefined
  // Tab đang có ô sai (chấm đỏ trên nút tab) - để thấy ngay lỗi nằm ở nhóm nào khi đang đứng ở tab khác.
  const errTabs = new Set<TabId>((Object.keys(mcErrors) as McKey[]).filter((k) => mcErrors[k]).map(tabOfKey))
  const lsxShown = lsxText ?? (values.lsxPrefixes ?? []).join(', ')
  const lsxError = lsxPrefixError(lsxShown)
  if (lsxText !== undefined && lsxError) errTabs.add('ke-hoach')
  const unitsShown = unitsText ?? (values.countableUnits ?? []).join(', ')
  const unitsError = countableUnitsError(unitsShown)
  if (unitsText !== undefined && unitsError) errTabs.add('mua-kho')
  const activeTab = TABS.find((t) => t.id === tab) ?? TABS[0]
  // Bảng quy cách đang hiện: bản đang soạn, chưa sửa thì dựng từ dữ liệu đã lưu (sắp theo mã).
  const savedSpecRows: SpecRow[] = Object.entries(values.solverBundleFactorsBySpec ?? {})
    .sort(([a], [b]) => a.localeCompare(b, 'vi', { numeric: true }))
    .map(([code, f], i) => ({ key: i + 1, code, factors: f.join(' ') }))
  const editSpecRows = (fn: (rows: SpecRow[]) => SpecRow[]) => {
    setSpecRows(fn(specRows ?? savedSpecRows))
    setMcErrors((er) => ({ ...er, solverBundleFactorsBySpec: undefined }))
  }

  return (
    <div>
      <BossPageHeader title="Cấu hình hệ thống" subtitle="Chọn nhóm cần sửa ở các nút bên dưới. Nút “Lưu thay đổi” lưu mọi nhóm cùng lúc." />

      <TabBar tab={tab} errTabs={errTabs} onTab={setTab} />

      <div
        id="cfg-tabpanel" role="tabpanel" aria-labelledby={`cfg-tab-${tab}`} className="card"
        style={{ maxWidth: 720, display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}
      >
        <div style={{ fontSize: 12, color: 'var(--text2)', lineHeight: 1.5 }}>{activeTab.desc}</div>
        <CompanyFields form={form} tab={tab} />

        {tab === 'ke-hoach' && <LsxPrefixBlock text={lsxShown} error={lsxError} onChange={setLsxText} />}
        {tab === 'xuong' && (data?.floorAllowedIps?.length ?? 0) > 0 && (
          <IpAllowlist form={form} savedCount={data?.floorAllowedIps?.length ?? 0} />
        )}
        {tab === 'may-cat' && (
          <MachineTab
            form={form} savedMachine={data?.solverMachine} view={mcView} onView={setMcView}
            workshops={workshops} workshopsError={workshopsError} specDirty={specRows !== null}
            spec={{
              rows: specRows ?? savedSpecRows, rowErrors: specRowErrors, error: mcErrors.solverBundleFactorsBySpec,
              onEdit: editSpecRows, onAdd: () => editSpecRows((rows) => [...rows, { key: ++specKeySeq.current, code: '', factors: '' }]),
            }}
          />
        )}
        {tab === 'ke-hoach' && <ContainerVolumeBlock form={form} />}
        {tab === 'ke-hoach' && <CapacityBlock form={form} />}
        {tab === 'mua-kho' && <CountableUnitsBlock text={unitsShown} error={unitsError} onChange={setUnitsText} />}

        {error && <div style={{ color: 'var(--fg-c62828)', fontSize: 12 }}>{error}</div>}
        <SaveBar saving={saving} hasChanges={hasChanges} savedAt={savedAt} onSave={handleSave} />
      </div>
    </div>
  )
}
