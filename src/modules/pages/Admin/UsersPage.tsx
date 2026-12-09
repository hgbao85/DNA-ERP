'use client'
import { useEffect, useRef, useState } from 'react'
import { Users, KeyRound, Lock, LockOpen, ArrowRightLeft, ClipboardList } from 'lucide-react'
import { useAuth } from '../../../context/AuthContext'
import { useFetch } from '../../../hooks/useFetch'
import { getUsers, createUser, updateUser, deleteUser, resetUserPassword, setUserActive, getWarehouses, getBuyerMaterials, transferBuyerMaterials, type BuyerMaterials } from '../../../services/api'
import type { SystemUser } from '../../../types/admin'
import AdminEntityPage, { type AdminEntityConfig } from './shared/AdminEntityPage'
import Modal from '../../../components/Modal'
import LoadingState from '../../../components/LoadingState'
import { btnSecondary } from '../../../styles/buttons'
import { isFamilyScope } from '../../../utils/warehouseFamily'
import { fixedWarehouseName } from '../../../utils/warehouseKinds'
import { getWorkshops, type WorkshopWithStats } from '../../../services/workshops-api'
import { setWarehouseStatsEntry, type BeWarehouse } from '../../../services/warehouses-api'
import { setUserStatsAccess, type StatsStage } from '../../../services/users-api'
import type { Workshop } from '../../../types/workshop'

const ROLE_LABEL: Record<SystemUser['role'], string> = {
  ADMIN: 'Quản trị viên',
  BOSS: 'Giám đốc',
  WAREHOUSE_STAFF: 'Nhân viên',
}

const ROLE_BADGE_COLOR: Record<SystemUser['role'], { bg: string; text: string }> = {
  ADMIN: { bg: 'var(--amber-bg)', text: 'var(--amber)' },
  BOSS: { bg: 'var(--blue-bg)', text: 'var(--blue-text)' },
  WAREHOUSE_STAFF: { bg: 'var(--green-bg)', text: 'var(--green)' },
}

// Nhãn hiển thị cho mfgRole — kể cả giá trị legacy SPEC_PACKAGING (không còn cho chọn mới)
// để bản ghi cũ (nếu có) vẫn hiện tên thay vì mã enum thô ở cột "Chức năng".
const MFG_ROLE_LABEL: Record<string, string> = {
  PRODUCTION_MANAGER: 'Quản lý SX',
  PHOI: 'Bộ phận Phôi',
  CHUYEN_KIEM: 'Chuyền kiểm',
  DONG_GOI: 'Đóng gói',
  KCS_CHUYEN_KIEM: 'KCS chuyền kiểm',
  HAN: 'Bộ phận Hàn',
  SON: 'Bộ phận Sơn',
  KCS: 'KCS — Kiểm tra chất lượng',
  SPEC_STEEL: 'NV Định mức mảnh',
  SPEC_ACCESSORY: 'NV Định mức chi tiết',
  SPEC_PACKAGING: 'NV Định mức — Đóng gói (không còn dùng)',
}

// Công đoạn sản xuất (nhóm "Nhân viên sản xuất") và vị trí định mức (nhóm "Nhân viên định
// mức") đều lưu chung vào mfgRole — 2 tập hợp con này quyết định option nào hiện ở đâu.
const MFG_FLOOR_VALUES: NonNullable<SystemUser['mfgRole']>[] = ['PHOI', 'HAN', 'SON', 'KCS']
const SPEC_VALUES: NonNullable<SystemUser['mfgRole']>[] = ['SPEC_STEEL', 'SPEC_ACCESSORY']

const SPEC_HINT: Record<string, string> = {
  SPEC_STEEL: 'Nhập định mức mảnh: Sắt, Dây, Đinh, Tán rút, Nút nhựa.',
  SPEC_ACCESSORY: 'Nhập định mức chi tiết: Sơn, Phụ kiện, Bao bì đóng gói.',
}

// Nhãn dự phòng cho cột "Chức năng" khi chưa tải kịp danh sách kho thật (hoặc kho đã bị xoá) -
// chỉ 3 kho gốc, KHÔNG dùng để build dropdown chọn kho nữa (xem EmployeeTypeField, đã đổi sang
// getWarehouses() thật 2026-09-03 - trước đó là dict tĩnh, phải sửa tay source mỗi lần Admin tạo
// thêm kho phụ như "thanh-pham-2" mới hiện được trong form).
const WAREHOUSE_SCOPE_LABEL: Record<string, string> = {
  'phoi-son-han': 'Phôi Phú An',
  'vat-tu-tp': 'Phụ kiện',
  'thanh-pham': 'Thành phẩm',
}

/** `whName`: tên kho thật theo mã (GET /warehouses) - để kho phụ như "thanh-pham-17924…" hiện đúng tên, không hiện mã. */
function chucNangOf(u: SystemUser, whName?: (code: string) => string | undefined): string {
  const tags: string[] = []
  if (u.mfgRole) tags.push(MFG_ROLE_LABEL[u.mfgRole] ?? u.mfgRole)
  if (u.isPurchaser) tags.push('Mua hàng')
  if (u.isProductPlanner) tags.push('KH Sản xuất')
  if (u.isSale) tags.push('Sales')
  if (u.isMaterialsManager) tags.push('Quản lý vật tư')
  if (u.isWeavingCoordinator) tags.push('Điều phối đan')
  if (u.mfgRole === 'PRODUCTION_MANAGER' || u.mfgRole === 'KCS') tags.push(u.workshopName ?? 'Tất cả xưởng') // tên xưởng đã có chữ "Xưởng"
  else if (u.isFloorWorker && (u.mfgRole === 'CHUYEN_KIEM' || u.mfgRole === 'DONG_GOI')) {
    // Công nhân kho thành phẩm: gắn theo kho, không theo xưởng.
    tags.push(u.warehouseScope ? (whName?.(u.warehouseScope) ?? fixedWarehouseName(u.warehouseScope) ?? `Kho ${WAREHOUSE_SCOPE_LABEL[u.warehouseScope] ?? u.warehouseScope}`) : 'Chưa gắn kho thành phẩm')
  } else if (u.isFloorWorker) tags.push(u.workshopName ?? 'Chưa gắn xưởng')
  if (u.statsStages && u.statsStages.length > 0) tags.push(`Nhập thay: ${statsStagesText(u.statsStages)}`)
  if (!u.mfgRole && u.warehouseScope) tags.push(whName?.(u.warehouseScope) ?? fixedWarehouseName(u.warehouseScope) ?? `Kho ${WAREHOUSE_SCOPE_LABEL[u.warehouseScope] ?? u.warehouseScope}`)
  return tags.length > 0 ? tags.join(', ') : '—'
}

// ─── Khối "Loại nhân viên" ─────────────────────────────────────────────────
// 4 loại song song: Văn phòng / Kho / Định mức / Sản xuất — mỗi loại dẫn tới đúng 1 field
// dữ liệu thật (mfgRole hoặc warehouseScope/cờ boolean có sẵn), không phát sinh cột DB mới.

type StaffCategory = 'office' | 'warehouse' | 'spec' | 'mfg'
type OfficeFn = 'SALE' | 'PLANNER' | 'PROD_MGR' | 'PURCHASE' | 'MATERIALS_MGR' | 'WEAVING'

const STAFF_CATEGORIES: { value: StaffCategory; label: string }[] = [
  { value: 'office', label: 'Văn phòng' },
  { value: 'warehouse', label: 'Kho' },
  { value: 'spec', label: 'Định mức' },
  { value: 'mfg', label: 'Sản xuất' },
]

const OFFICE_FUNCTIONS: { value: OfficeFn; label: string }[] = [
  { value: 'SALE', label: 'Sales' },
  { value: 'PLANNER', label: 'KH Sản xuất (KHSX)' },
  { value: 'PROD_MGR', label: 'Quản lý sản xuất (QLSX)' },
  { value: 'PURCHASE', label: 'Mua hàng' },
  { value: 'MATERIALS_MGR', label: 'Quản lý vật tư' },
  { value: 'WEAVING', label: 'Điều phối đan' },
]

function deriveStaffCategory(v: Partial<SystemUser>): StaffCategory | undefined {
  if (v.mfgRole && MFG_FLOOR_VALUES.includes(v.mfgRole)) return 'mfg'
  if (v.mfgRole && SPEC_VALUES.includes(v.mfgRole)) return 'spec'
  if (v.mfgRole === 'PRODUCTION_MANAGER') return 'office'
  if (v.isSale || v.isProductPlanner || v.isPurchaser || v.isMaterialsManager || v.isWeavingCoordinator) return 'office'
  // '' (chuỗi rỗng) = đã bấm tab "Kho" nhưng CHƯA chọn kho cụ thể - khác undefined/null (chưa bấm
  // tab nào cả). Không dùng `if (v.warehouseScope)` (truthy) vì '' cũng falsy, sẽ không phân biệt
  // được 2 ca này - "Kho phụ trách" giờ không bắt buộc chọn ngay lúc tạo tài khoản (gán sau cũng
  // được, kể cả từ form "Tạo kho mới" - xem CreateWarehouseModal).
  if (typeof v.warehouseScope === 'string') return 'warehouse'
  return undefined
}

function deriveOfficeFn(v: Partial<SystemUser>): OfficeFn | undefined {
  if (v.mfgRole === 'PRODUCTION_MANAGER') return 'PROD_MGR'
  if (v.isPurchaser) return 'PURCHASE'
  if (v.isProductPlanner) return 'PLANNER'
  if (v.isSale) return 'SALE'
  if (v.isMaterialsManager) return 'MATERIALS_MGR'
  if (v.isWeavingCoordinator) return 'WEAVING'
  return undefined
}

const fieldLabel: React.CSSProperties = { display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text2)', marginBottom: 4 }
const fieldSelect: React.CSSProperties = { width: '100%', padding: '7px 10px', fontSize: 13, border: '1px solid var(--border)', borderRadius: 8, background: 'var(--surface)', color: 'var(--text)' }
const rowIconBtn: React.CSSProperties = { width: 26, height: 26, padding: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', border: '1px solid var(--border)', borderRadius: 6, background: 'var(--surface)', cursor: 'pointer' }

function EmployeeTypeField({ values, setField }: { value: unknown; values: Partial<SystemUser>; setField: (name: string, value: unknown) => void }) {
  // Suy ra nhánh ban đầu từ dữ liệu đã lưu (sửa user có sẵn) — nhưng sau đó phải tự nhớ nhánh
  // đang chọn bằng state riêng, vì bấm sang 1 nhánh mới sẽ xoá sạch field của nhánh cũ (xem
  // selectCategory dưới), lúc đó suy luận lại từ values sẽ ra "chưa chọn gì".
  const [category, setCategory] = useState<StaffCategory | undefined>(() => deriveStaffCategory(values))

  // Danh sách kho THẬT (2026-09-03) - trước đây dropdown "Kho phụ trách" là dict tĩnh hard-code
  // trong source, phải sửa tay mỗi khi Admin tạo thêm kho phụ (kể cả "thanh-pham-2/3" cũ). Giờ
  // đọc thẳng GET /warehouses, tự động thấy mọi kho phụ mới tạo ở bất kỳ gia đình nào (kể cả
  // phoi-son-han-*/vat-tu-tp-* vừa được mở đa-instance). Loại kho ảo (SUPPLIER/PRODUCTION/
  // SCRAP/OPENING_BALANCE) - không phải nơi ai "phụ trách" được.
  const { data: warehouses } = useFetch<{ code: string; name: string; isVirtual: boolean; isActive: boolean }[]>(getWarehouses)
  const realWarehouses = (warehouses ?? []).filter(w => !w.isVirtual && w.isActive)
  const phoiSonHanWarehouses = realWarehouses.filter(w => isFamilyScope(w.code, 'phoi-son-han'))
  // Xưởng cơ khí cho ô "Xưởng phụ trách" của QLSX / KCS - lỗi tải thì chỉ còn lựa chọn "Tất cả xưởng".
  const { data: workshops } = useFetch<Workshop[]>(() => getWorkshops().catch(() => [] as Workshop[]))

  const selectCategory = (next: StaffCategory) => {
    if (next === category) return
    setCategory(next)
    // Đổi loại nhân viên → dọn sạch field của loại cũ trước khi áp loại mới, tránh lẫn dữ liệu.
    setField('mfgRole', undefined)
    setField('workshopId', undefined)
    // '' (không phải undefined) khi chuyển sang "Kho" - đánh dấu "đã chọn nhóm Kho, chưa chọn kho
    // cụ thể" để deriveStaffCategory() nhận đúng nhóm dù chưa chọn kho (xem comment ở đó) - không
    // bắt buộc phải chọn kho ngay lúc tạo tài khoản, gán sau cũng được.
    setField('warehouseScope', next === 'warehouse' ? '' : undefined)
    // Đổi loại nhân viên thì bỏ luôn các kho giữ thêm của loại cũ.
    setField('warehouseScopes', [])
    setField('isPurchaser', false)
    setField('isProductPlanner', false)
    setField('isSale', false)
    setField('isMaterialsManager', false)
    setField('isWeavingCoordinator', false)
  }

  const officeFn = deriveOfficeFn(values)
  const onOfficeFnChange = (fn: OfficeFn) => {
    setField('isSale', fn === 'SALE')
    setField('isProductPlanner', fn === 'PLANNER')
    setField('isPurchaser', fn === 'PURCHASE')
    setField('isMaterialsManager', fn === 'MATERIALS_MGR')
    setField('isWeavingCoordinator', fn === 'WEAVING')
    setField('mfgRole', fn === 'PROD_MGR' ? 'PRODUCTION_MANAGER' : undefined)
    // Xưởng phụ trách chỉ có nghĩa với QLSX - đổi sang chức năng khác thì bỏ để BE không báo lỗi.
    if (fn !== 'PROD_MGR') setField('workshopId', undefined)
    // Không có chức năng Văn phòng nào cần warehouseScope nữa - Mua hàng giờ được gán theo
    // từng vật tư (Material.buyerId, xem Admin > Vật tư), không còn gán theo cả kho.
    setField('warehouseScope', undefined)
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div>
        <label style={fieldLabel}>Loại nhân viên</label>
        <div style={{ display: 'flex', border: '1px solid var(--border)', borderRadius: 8, overflow: 'hidden' }}>
          {STAFF_CATEGORIES.map((c, i) => (
            <button
              key={c.value}
              type="button"
              onClick={() => selectCategory(c.value)}
              style={{
                flex: 1, padding: '8px 6px', fontSize: 12, fontWeight: 600, border: 'none',
                borderRight: i < STAFF_CATEGORIES.length - 1 ? '1px solid var(--border)' : 'none',
                background: category === c.value ? 'var(--bg-3949ab)' : 'var(--surface)',
                color: category === c.value ? '#fff' : 'var(--text2)',
                cursor: 'pointer',
              }}
            >
              {c.label}
            </button>
          ))}
        </div>
      </div>

      {category === 'office' && (
        <div>
          <label style={fieldLabel}>Chức năng</label>
          <select value={officeFn ?? ''} onChange={e => onOfficeFnChange(e.target.value as OfficeFn)} style={fieldSelect}>
            <option value="">— Chọn chức năng —</option>
            {OFFICE_FUNCTIONS.map(f => <option key={f.value} value={f.value}>{f.label}</option>)}
          </select>
          {officeFn === 'PROD_MGR' && (
            <div style={{ marginTop: 8 }}>
              <label style={fieldLabel}>Xưởng phụ trách</label>
              <select value={String(values.workshopId ?? '')} onChange={e => setField('workshopId', e.target.value || null)} style={fieldSelect}>
                <option value="">Tất cả xưởng (không giới hạn)</option>
                {(workshops ?? []).map(w => <option key={w.id} value={String(w.id)}>{w.name}</option>)}
              </select>
              <span style={{ display: 'block', fontSize: 11, color: 'var(--text3)', marginTop: 4 }}>
                Gắn xưởng thì QLSX này chỉ thao tác lệnh, kho của xưởng đó (xưởng sơn nhờ chỉ được xem).
              </span>
            </div>
          )}
          {officeFn === 'PURCHASE' && (
            <span style={{ display: 'block', fontSize: 11, color: 'var(--text3)', marginTop: 4 }}>
              Vật tư nào giao cho người này mua được gán ở Admin &gt; Vật tư (cột &quot;Nhân viên mua hàng&quot;), không còn gán theo kho.
            </span>
          )}
        </div>
      )}

      {category === 'warehouse' && (
        <div>
          <label style={fieldLabel}>Kho phụ trách</label>
          <select value={String(values.warehouseScope ?? '')} onChange={e => setField('warehouseScope', e.target.value || undefined)} style={fieldSelect}>
            <option value="">— Chọn kho —</option>
            {realWarehouses.map(w => <option key={w.code} value={w.code}>{w.name}</option>)}
          </select>
          {/* Đợt 7 (9 kho): 1 người giữ nhiều kho (vd kho Phôi + kho Hàn) - tick thêm, người đó tự đổi "Kho đang làm" ở màn kho. */}
          {values.warehouseScope && (
            <div style={{ marginTop: 8 }}>
              <label style={fieldLabel}>Giữ thêm kho (đổi qua lại không cần đăng xuất)</label>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 14px' }}>
                {realWarehouses.filter(w => w.code !== values.warehouseScope).map(w => {
                  const extra = (values.warehouseScopes ?? []).filter(c => c !== values.warehouseScope)
                  const checked = extra.includes(w.code)
                  return (
                    <label key={w.code} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12, cursor: 'pointer' }}>
                      <input type="checkbox" checked={checked}
                        onChange={() => setField('warehouseScopes', checked ? extra.filter(c => c !== w.code) : [...extra, w.code])} />
                      {w.name}
                    </label>
                  )
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {category === 'spec' && (
        <div>
          <label style={fieldLabel}>Vị trí định mức</label>
          <select value={String(values.mfgRole ?? '')} onChange={e => setField('mfgRole', e.target.value || undefined)} style={fieldSelect}>
            <option value="">— Chọn vị trí —</option>
            {SPEC_VALUES.map(v => <option key={v} value={v}>{MFG_ROLE_LABEL[v]}</option>)}
          </select>
          {values.mfgRole && SPEC_HINT[values.mfgRole] && (
            <span style={{ display: 'block', fontSize: 11, color: 'var(--text3)', marginTop: 4 }}>{SPEC_HINT[values.mfgRole]}</span>
          )}
        </div>
      )}

      {category === 'mfg' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div>
            <label style={fieldLabel}>Công đoạn sản xuất</label>
            <select value={String(values.mfgRole ?? '')} onChange={e => { setField('mfgRole', e.target.value || undefined); if (e.target.value !== 'KCS') setField('workshopId', undefined) }} style={fieldSelect}>
              <option value="">— Chọn công đoạn —</option>
              {MFG_FLOOR_VALUES.map(v => <option key={v} value={v}>{MFG_ROLE_LABEL[v]}</option>)}
            </select>
          </div>
          {/* Câu 10 (chốt 25/11/2026): KCS Hàn / Sơn mỗi xưởng 1 người, chỉ thấy đợt xưởng mình. */}
          {values.mfgRole === 'KCS' && (
            <div>
              <label style={fieldLabel}>Xưởng phụ trách</label>
              <select value={String(values.workshopId ?? '')} onChange={e => setField('workshopId', e.target.value || null)} style={fieldSelect}>
                <option value="">Tất cả xưởng (không giới hạn)</option>
                {(workshops ?? []).map(w => <option key={w.id} value={String(w.id)}>{w.name}</option>)}
              </select>
              <span style={{ display: 'block', fontSize: 11, color: 'var(--text3)', marginTop: 4 }}>
                Gắn xưởng thì KCS này chỉ thấy và chấm đợt của xưởng đó (Sơn: cả lệnh xưởng khác nhờ sơn ở đây).
              </span>
            </div>
          )}
          {/* 2026-09-03: trước đây BE luôn ép cứng kho của công đoạn chuyền về đúng kho gốc
              'phoi-son-han', ô này không tồn tại (field ẩn, không ai chọn được gì). Nay kho gốc
              có thể có thêm kho phụ (phoi-son-han-2...) - để trống vẫn về đúng kho gốc như cũ. */}
          <div>
            <label style={fieldLabel}>Kho phụ trách</label>
            <select value={String(values.warehouseScope ?? '')} onChange={e => setField('warehouseScope', e.target.value || undefined)} style={fieldSelect}>
              <option value="">— Kho gốc (Phôi Phú An) —</option>
              {phoiSonHanWarehouses.map(w => <option key={w.code} value={w.code}>{w.name}</option>)}
            </select>
          </div>
        </div>
      )}
    </div>
  )
}

// ─── Gói 2 (08/12/2026): thống kê nhập sản lượng thay công nhân ───────────────────────────────────────────────

const STATS_STAGE_OPTIONS: { value: StatsStage; label: string }[] = [
  { value: 'PHOI', label: 'Phôi' },
  { value: 'HAN', label: 'Hàn' },
  { value: 'SON', label: 'Sơn' },
]

function statsStagesText(stages: readonly string[]): string {
  return STATS_STAGE_OPTIONS.filter(o => stages.includes(o.value)).map(o => o.label).join(', ')
}

const confirmBtn: React.CSSProperties = { padding: '8px 18px', border: 'none', borderRadius: 8, fontSize: 13, fontWeight: 600, color: '#fff', background: 'var(--bg-3949ab)' }

/** Gán "Tổ được nhập thay" cho 1 tài khoản (màn "Nhập sản lượng" chỉ hiện với tài khoản có ít nhất 1 tổ) và xưởng cho tài khoản công nhân. */
function StatsAccessModal({ user, onClose, onDone }: { user: SystemUser | null; onClose: () => void; onDone: () => void }) {
  const [stages, setStages] = useState<StatsStage[]>((user?.statsStages ?? []) as StatsStage[])
  const [workshopId, setWorkshopId] = useState(user?.workshopId ? String(user.workshopId) : '')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const { data: workshops } = useFetch<WorkshopWithStats[]>(() => getWorkshops().catch(() => [] as WorkshopWithStats[]))

  const toggle = (v: StatsStage) => setStages(cur => (cur.includes(v) ? cur.filter(x => x !== v) : [...cur, v]))
  const close = () => { if (!saving) onClose() }

  const handleSubmit = async () => {
    if (!user) return
    setSaving(true)
    setError(null)
    try {
      await setUserStatsAccess(user.id, {
        // Công nhân xưởng chỉ gán xưởng; tổ nhập thay chỉ cho tài khoản thống kê.
        ...(user.isFloorWorker ? {} : { statsStages: STATS_STAGE_OPTIONS.map(o => o.value).filter(v => stages.includes(v)) }),
        // Chỉ công nhân xưởng mới có xưởng ở đây; QLSX / KCS gắn xưởng ở form sửa tài khoản.
        ...(user.isFloorWorker ? { workshopId: workshopId || null } : {}),
      })
      onDone()
      onClose()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không lưu được')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal open={!!user} onClose={close} maxWidth={440}>
      <h3 style={{ margin: '0 0 4px', fontSize: 16, fontWeight: 700 }}>Nhập sản lượng thay công nhân</h3>
      {user && (
        <p style={{ margin: '0 0 14px', fontSize: 13, color: 'var(--text2)' }}>
          Tài khoản <strong>{user.name}</strong> ({user.username ?? user.email})
        </p>
      )}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {/* Công nhân xưởng không có tổ nhập thay (chỉ tài khoản thống kê có) - hộp này chỉ chọn xưởng. */}
        {!user?.isFloorWorker && (
          <div>
            <label style={fieldLabel}>Tổ được nhập thay</label>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 18px' }}>
              {STATS_STAGE_OPTIONS.map(o => (
                <label key={o.value} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, cursor: 'pointer' }}>
                  <input type="checkbox" checked={stages.includes(o.value)} onChange={() => toggle(o.value)} />
                  {o.label}
                </label>
              ))}
            </div>
            <span style={{ display: 'block', fontSize: 11, color: 'var(--text3)', marginTop: 4 }}>
              Tài khoản có ít nhất 1 tổ sẽ thấy màn &quot;Nhập sản lượng&quot; và nhập số thay công nhân của tổ đó.
              Bỏ hết tổ = không còn nhập thay.
            </span>
          </div>
        )}
        {user?.isFloorWorker && (
          <div>
            <label style={fieldLabel}>Xưởng của công nhân</label>
            <select value={workshopId} onChange={e => setWorkshopId(e.target.value)} style={fieldSelect}>
              <option value="">Chưa gắn xưởng</option>
              {(workshops ?? []).map(w => <option key={w.id} value={String(w.id)}>{w.name}</option>)}
            </select>
            <span style={{ display: 'block', fontSize: 11, color: 'var(--text3)', marginTop: 4 }}>
              Công nhân chưa gắn xưởng thì không hiện trong danh sách chọn khi nhập thay. Công nhân chỉ xem số của mình.
            </span>
          </div>
        )}
      </div>

      {error && <div style={{ color: 'var(--fg-c62828)', fontSize: 12, marginTop: 12 }}>{error}</div>}

      <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 20 }}>
        <button onClick={close} disabled={saving} style={btnSecondary}>Hủy</button>
        <button onClick={handleSubmit} disabled={saving} style={{ ...confirmBtn, cursor: saving ? 'not-allowed' : 'pointer', opacity: saving ? 0.7 : 1 }}>
          {saving ? 'Đang lưu...' : 'Lưu'}
        </button>
      </div>
    </Modal>
  )
}

/**
 * Công tắc "Nhập thay công nhân chuyền kiểm / đóng gói" của từng kho thành phẩm (09/12/2026). Bật thì thủ kho kho đó phải chọn công nhân
 * mỗi lần nhập chuyền kiểm / đóng gói. Các xưởng Phôi / Hàn / Sơn đã bật hết, không còn nút. Có hộp xác nhận nói rõ hệ quả.
 */
function StatsEntryWarehouses() {
  const { data, error, refetch } = useFetch<BeWarehouse[]>(getWarehouses)
  const [target, setTarget] = useState<BeWarehouse | null>(null)
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const list = (data ?? []).filter(w => w.kind === 'THANH_PHAM' && w.isActive && !w.isVirtual)
  const turnOn = !target?.statsEntryEnabled
  const close = () => { if (!saving) { setTarget(null); setErr(null) } }
  const confirm = async () => {
    if (!target || saving) return
    setSaving(true)
    setErr(null)
    try {
      await setWarehouseStatsEntry(target.id, turnOn)
      setTarget(null)
      refetch()
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Không đổi được')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section aria-label="Nhập thay công nhân chuyền kiểm / đóng gói theo kho thành phẩm" style={{ marginBottom: 'var(--space-5)', border: '1px solid var(--border)', borderRadius: 10, background: 'var(--surface)', padding: '12px 14px' }}>
      <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text)' }}>Nhập thay công nhân chuyền kiểm / đóng gói theo kho thành phẩm</div>
      <div style={{ fontSize: 12, color: 'var(--text3)', margin: '2px 0 10px' }}>
        Kho bật: thủ kho phải chọn công nhân đã làm mỗi lần nhập chuyền kiểm / đóng gói. Chỉ bật khi quản lý sản xuất đã tạo đủ tài khoản công nhân cho kho đó.
        Các xưởng Phôi, Hàn, Sơn đã bật nhập thay cho tất cả, không cần chỉnh ở đây (cấp quyền ở nút &quot;Nhập thay&quot; ở cột Chức năng của mỗi tài khoản).
      </div>
      {error && <div role="alert" style={{ fontSize: 12, color: 'var(--red)' }}>{error}</div>}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {list.map(w => (
          <div key={w.id} style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <span style={{ flex: '1 1 160px', minWidth: 0, fontSize: 13, fontWeight: 600, overflowWrap: 'anywhere' }}>{w.name}</span>
            <span style={{
              fontSize: 11, fontWeight: 700, padding: '2px 8px', borderRadius: 20,
              background: w.statsEntryEnabled ? 'var(--green-bg)' : 'var(--surface2)', color: w.statsEntryEnabled ? 'var(--green)' : 'var(--text2)',
            }}>
              {w.statsEntryEnabled ? 'Đang bật' : 'Đang tắt'}
            </span>
            <button type="button" onClick={() => { setErr(null); setTarget(w) }} style={{ ...btnSecondary, padding: '6px 12px', fontSize: 12 }}>
              {w.statsEntryEnabled ? 'Tắt' : 'Bật'}
            </button>
          </div>
        ))}
        {data && list.length === 0 && <div style={{ fontSize: 12, color: 'var(--text3)' }}>Chưa có kho thành phẩm nào đang dùng.</div>}
      </div>

      <Modal open={!!target} onClose={close} maxWidth={460}>
        <h3 style={{ margin: '0 0 8px', fontSize: 16, fontWeight: 700 }}>
          {turnOn ? 'Bật' : 'Tắt'} nhập thay công nhân — {target?.name}
        </h3>
        {turnOn ? (
          <p style={{ margin: 0, fontSize: 13, color: 'var(--text2)', lineHeight: 1.5 }}>
            Từ lúc bật, thủ kho kho này <b>phải chọn công nhân đã làm</b> mỗi lần nhập chuyền kiểm / đóng gói, không chọn thì không lưu được.
            Chỉ bật khi quản lý sản xuất đã tạo đủ tài khoản công nhân chuyền kiểm / đóng gói cho kho này.
          </p>
        ) : (
          <p style={{ margin: 0, fontSize: 13, color: 'var(--text2)', lineHeight: 1.5 }}>
            Tắt thì thủ kho kho này <b>nhập như trước, không cần ghi tên công nhân</b>. Số đã nhập kèm tên công nhân vẫn giữ nguyên.
          </p>
        )}
        {err && <div style={{ color: 'var(--fg-c62828)', fontSize: 12, marginTop: 12 }}>{err}</div>}
        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 20 }}>
          <button onClick={close} disabled={saving} style={btnSecondary}>Hủy</button>
          <button onClick={() => void confirm()} disabled={saving} style={{ ...confirmBtn, cursor: saving ? 'not-allowed' : 'pointer', opacity: saving ? 0.7 : 1 }}>
            {saving ? 'Đang lưu...' : turnOn ? 'Bật' : 'Tắt'}
          </button>
        </div>
      </Modal>
    </section>
  )
}

function ResetPasswordModal({ user, onClose }: { user: SystemUser | null; onClose: () => void }) {
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const close = () => {
    if (saving) return
    setNewPassword('')
    setConfirmPassword('')
    setError(null)
    onClose()
  }

  const handleSubmit = async () => {
    if (newPassword.length < 8) { setError('Tối thiểu 8 ký tự'); return }
    if (newPassword !== confirmPassword) { setError('Mật khẩu xác nhận không khớp'); return }
    if (!user) return
    setSaving(true)
    setError(null)
    try {
      await resetUserPassword(user.id, newPassword)
      close()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không thể đặt lại mật khẩu')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal open={!!user} onClose={close} maxWidth={400}>
      <h3 style={{ margin: '0 0 4px', fontSize: 16, fontWeight: 700 }}>Đặt lại mật khẩu</h3>
      {user && (
        <p style={{ margin: '0 0 16px', fontSize: 13, color: 'var(--text2)' }}>
          Cho tài khoản <strong>{user.name}</strong> ({user.email})
        </p>
      )}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div>
          <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text2)', marginBottom: 4 }}>Mật khẩu mới</label>
          <input
            type="password" autoFocus value={newPassword} placeholder="Tối thiểu 8 ký tự"
            onChange={e => setNewPassword(e.target.value)}
            style={{ width: '100%', padding: '7px 10px', fontSize: 13, border: '1px solid var(--border)', borderRadius: 8, background: 'var(--surface)', color: 'var(--text)' }}
          />
        </div>
        <div>
          <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text2)', marginBottom: 4 }}>Xác nhận mật khẩu</label>
          <input
            type="password" value={confirmPassword} placeholder="Nhập lại mật khẩu mới"
            onChange={e => setConfirmPassword(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') handleSubmit() }}
            style={{ width: '100%', padding: '7px 10px', fontSize: 13, border: '1px solid var(--border)', borderRadius: 8, background: 'var(--surface)', color: 'var(--text)' }}
          />
        </div>
      </div>

      {error && <div style={{ color: 'var(--fg-c62828)', fontSize: 12, marginTop: 12 }}>{error}</div>}

      <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 20 }}>
        <button onClick={close} disabled={saving} style={btnSecondary}>Hủy</button>
        <button
          onClick={handleSubmit}
          disabled={saving}
          style={{ padding: '8px 18px', border: 'none', borderRadius: 8, fontSize: 13, fontWeight: 600, color: '#fff', background: 'var(--bg-3949ab)', cursor: saving ? 'not-allowed' : 'pointer', opacity: saving ? 0.7 : 1 }}
        >
          {saving ? 'Đang lưu...' : 'Đặt lại mật khẩu'}
        </button>
      </div>
    </Modal>
  )
}

// Chuyển giao TOÀN BỘ vật tư (Material.buyerId) của 1 nhân viên mua hàng sang người khác - dùng khi
// người cũ nghỉ việc/đổi vị trí. Không tái dùng tài khoản cũ cho người mới: lịch sử duyệt mua lưu
// theo tài khoản, đổi tên sẽ ghi việc người cũ đã làm sang tên người mới. BE chặn khoá/bỏ Mua
// hàng/xoá tài khoản khi người đó còn vật tư, nên luồng đúng là: chuyển giao ở đây trước, rồi khoá.
function TransferMaterialsModal({ user, onClose, onDone }: { user: SystemUser | null; onClose: () => void; onDone: (from: SystemUser, to: SystemUser, count: number) => void }) {
  const [data, setData] = useState<BuyerMaterials | null>(null)
  const [candidates, setCandidates] = useState<SystemUser[]>([])
  const [toUserId, setToUserId] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    // State tự reset nhờ key={user.id} ở nơi render - không cần set lại ở đây.
    if (!user) return
    let cancelled = false
    Promise.all([getBuyerMaterials(user.id), getUsers()])
      .then(([materials, users]) => {
        if (cancelled) return
        setData(materials)
        setCandidates(users.filter(u => u.isPurchaser && u.isActive && u.id !== user.id))
      })
      .catch(e => { if (!cancelled) setError(e instanceof Error ? e.message : 'Không tải được dữ liệu') })
    return () => { cancelled = true }
  }, [user])

  const close = () => { if (!saving) onClose() }

  const handleSubmit = async () => {
    if (!user) return
    const target = candidates.find(u => String(u.id) === toUserId)
    if (!target) { setError('Chọn người nhận'); return }
    setSaving(true)
    setError(null)
    try {
      const { count } = await transferBuyerMaterials(user.id, target.id)
      onDone(user, target, count)
      onClose()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không thể chuyển giao vật tư')
    } finally {
      setSaving(false)
    }
  }

  const empty = data?.count === 0

  return (
    <Modal open={!!user} onClose={close} maxWidth={480}>
      <h3 style={{ margin: '0 0 4px', fontSize: 16, fontWeight: 700 }}>Chuyển giao vật tư mua hàng</h3>
      {user && (
        <p style={{ margin: '0 0 16px', fontSize: 13, color: 'var(--text2)' }}>
          Từ <strong>{user.name}</strong> ({user.username}) sang nhân viên mua hàng khác. Lịch sử cũ vẫn giữ tên {user.name}.
        </p>
      )}

      {!data && !error && <LoadingState />}

      {data && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div>
            <label style={fieldLabel}>Vật tư đang phụ trách ({data.count})</label>
            {empty ? (
              <div style={{ fontSize: 13, color: 'var(--text3)' }}>Không còn vật tư nào — có thể khoá tài khoản này.</div>
            ) : (
              <div style={{ maxHeight: 180, overflowY: 'auto', border: '1px solid var(--border)', borderRadius: 8, padding: '6px 10px', fontSize: 12 }}>
                {data.materials.map(m => (
                  <div key={m.id} style={{ padding: '2px 0' }}>
                    <span style={{ color: 'var(--text3)', marginRight: 8 }}>{m.code}</span>{m.name}
                  </div>
                ))}
              </div>
            )}
          </div>
          {!empty && (
            <div>
              <label style={fieldLabel}>Chuyển cho</label>
              <select value={toUserId} onChange={e => setToUserId(e.target.value)} style={fieldSelect}>
                <option value="">— Chọn nhân viên mua hàng —</option>
                {candidates.map(u => <option key={u.id} value={String(u.id)}>{u.name} ({u.username})</option>)}
              </select>
              {candidates.length === 0 && (
                <span style={{ display: 'block', fontSize: 11, color: 'var(--text3)', marginTop: 4 }}>
                  Chưa có nhân viên mua hàng nào khác đang hoạt động — tạo tài khoản mới với Chức năng &quot;Mua hàng&quot; trước.
                </span>
              )}
            </div>
          )}
        </div>
      )}

      {error && <div style={{ color: 'var(--fg-c62828)', fontSize: 12, marginTop: 12 }}>{error}</div>}

      <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 20 }}>
        <button onClick={close} disabled={saving} style={btnSecondary}>{empty ? 'Đóng' : 'Hủy'}</button>
        {!empty && (
          <button
            onClick={handleSubmit}
            disabled={saving || !data || !toUserId}
            style={{ padding: '8px 18px', border: 'none', borderRadius: 8, fontSize: 13, fontWeight: 600, color: '#fff', background: 'var(--bg-3949ab)', cursor: saving || !toUserId ? 'not-allowed' : 'pointer', opacity: saving || !toUserId ? 0.7 : 1 }}
          >
            {saving ? 'Đang chuyển...' : `Chuyển ${data?.count ?? ''} vật tư`}
          </button>
        )}
      </div>
    </Modal>
  )
}

export default function UsersPage() {
  const { user: currentUser } = useAuth()
  const [pwUser, setPwUser] = useState<SystemUser | null>(null)
  const [transferUser, setTransferUser] = useState<{ user: SystemUser; refetch: () => void } | null>(null)
  const refetchRef = useRef<() => void>(() => undefined)
  const [statsUser, setStatsUser] = useState<{ user: SystemUser; refetch: () => void } | null>(null)
  // Tên kho thật cho cột "Chức năng" (kho phụ có mã dài, vd thanh-pham-17924…); lỗi tải thì dùng nhãn dự phòng như cũ.
  const { data: whList } = useFetch<{ code: string; name: string }[]>(() => getWarehouses().catch(() => []))
  const whName = (code: string) => whList?.find((w) => w.code === code)?.name

  const config: AdminEntityConfig<SystemUser> = {
    title: 'Người dùng',
    icon: <Users size={18} color="var(--fg-3949ab)" />,
    searchFields: ['name', 'email'],
    searchPlaceholder: 'Tìm theo tên hoặc email...',
    emptyMessage: 'Chưa có tài khoản nào',
    addLabel: 'Thêm tài khoản',
    pageSize: 10,
    columns: [
      {
        key: 'name', label: 'Tên', render: (u) => (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <div style={{ width: 24, height: 24, borderRadius: '50%', background: 'var(--bg-e8eaf6)', color: 'var(--fg-3949ab)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 10, fontWeight: 700, flexShrink: 0 }}>
              {u.name.split(' ').pop()?.substring(0, 2).toUpperCase()}
            </div>
            <span style={{ fontWeight: 600 }}>{u.name}</span>
          </div>
        ),
      },
      { key: 'username', label: 'Tên đăng nhập', render: (u) => u.username ?? '—' },
      { key: 'email', label: 'Email' },
      {
        key: 'role', label: 'Vai trò', render: (u) => (
          <span style={{
            fontSize: 11, fontWeight: 700, padding: '2px 8px', borderRadius: 20,
            background: ROLE_BADGE_COLOR[u.role].bg,
            color: ROLE_BADGE_COLOR[u.role].text,
          }}>
            {ROLE_LABEL[u.role]}
          </span>
        ),
      },
      {
        // Nút gán tổ nhập thay nằm ở đây (không thêm icon vào cột "Thao tác" - cột đó đã chật ở khổ 1366).
        key: 'chucNang', label: 'Chức năng', render: (u) => (
          // Chặn cú bấm lan lên dòng (bấm dòng = mở hộp "Sửa người dùng"): mỗi nút chỉ mở đúng hộp của nó.
          <div onClick={e => e.stopPropagation()} style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 4 }}>
            <span>{chucNangOf(u, whName)}</span>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
            <button
              type="button"
              onClick={() => setStatsUser({ user: u, refetch: () => refetchRef.current() })}
              title="Nhập sản lượng thay công nhân"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '2px 8px', fontSize: 11, fontWeight: 600, border: '1px solid var(--border)', borderRadius: 6, background: 'var(--surface)', color: u.statsStages && u.statsStages.length > 0 ? 'var(--fg-3949ab)' : 'var(--text2)', cursor: 'pointer' }}
            >
              <ClipboardList size={12} strokeWidth={2.25} /> Nhập thay
            </button>
            <button
              type="button"
              onClick={() => setPwUser(u)}
              title="Đặt lại mật khẩu"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '2px 8px', fontSize: 11, fontWeight: 600, border: '1px solid var(--border)', borderRadius: 6, background: 'var(--surface)', color: 'var(--text2)', cursor: 'pointer' }}
            >
              <KeyRound size={12} strokeWidth={2.25} /> Đặt lại mật khẩu
            </button>
            {/* Chuyển giao vật tư mua hàng cũng ở đây: cột "Thao tác" chỉ còn khóa / sửa / xóa (khổ 1366 không bị cắt nút Xóa). */}
            {u.isPurchaser && (
              <button
                type="button"
                onClick={() => setTransferUser({ user: u, refetch: () => refetchRef.current() })}
                title="Chuyển giao vật tư mua hàng"
                style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '2px 8px', fontSize: 11, fontWeight: 600, border: '1px solid var(--border)', borderRadius: 6, background: 'var(--surface)', color: 'var(--text2)', cursor: 'pointer' }}
              >
                <ArrowRightLeft size={12} strokeWidth={2.25} /> Chuyển vật tư
              </button>
            )}
            </div>
          </div>
        ),
      },
      {
        key: 'isActive', label: 'Trạng thái', align: 'center', render: (u) => (
          <span style={{
            fontSize: 11, fontWeight: 700, padding: '2px 8px', borderRadius: 20,
            background: u.isActive ? 'var(--green-bg)' : 'var(--red-bg)',
            color: u.isActive ? 'var(--green)' : 'var(--red)',
          }}>
            {u.isActive ? 'Hoạt động' : 'Đã khóa'}
          </span>
        ),
      },
      { key: 'createdAt', label: 'Ngày tạo', render: (u) => new Date(u.createdAt).toLocaleDateString('vi-VN') },
    ],
    filters: [
      { key: 'admin', label: 'Quản trị viên', predicate: (u) => u.role === 'ADMIN' },
      { key: 'boss', label: 'Giám đốc', predicate: (u) => u.role === 'BOSS' },
      { key: 'office', label: 'Văn phòng', predicate: (u) => deriveStaffCategory(u) === 'office' },
      { key: 'warehouse', label: 'Kho', predicate: (u) => deriveStaffCategory(u) === 'warehouse' },
      { key: 'spec', label: 'Định mức', predicate: (u) => deriveStaffCategory(u) === 'spec' },
      { key: 'mfg', label: 'Sản xuất', predicate: (u) => deriveStaffCategory(u) === 'mfg' },
    ],
    formFields: [
      { name: 'name', label: 'Họ tên', type: 'text', required: true },
      {
        // Dùng để đăng nhập (BE thật). Không sửa được sau khi tạo — updateUser() không gửi
        // username, nên khi sửa chỉ hiển thị (trước 28/09 ô vẫn gõ được, lưu "thành công" mà không đổi gì).
        name: 'username', label: 'Tên đăng nhập', type: 'text', placeholder: 'chỉ chữ/số . _ -', disabledOnEdit: true,
        validate: (v, all) =>
          (!all.id && !v) ? 'Bắt buộc khi tạo mới'
          : (v && !/^[a-zA-Z0-9._-]{3,}$/.test(String(v))) ? 'Tối thiểu 3 ký tự, chỉ chữ/số . _ -'
          : undefined,
      },
      {
        // Như Tên đăng nhập: chỉ nhập lúc tạo, khi sửa chỉ hiển thị (BE update() không ghi email).
        name: 'email', label: 'Email', type: 'email', required: true, disabledOnEdit: true,
        validate: (v) => (!v || !/^\S+@\S+\.\S+$/.test(String(v))) ? 'Email không hợp lệ' : undefined,
      },
      {
        // Chỉ hiện khi TẠO MỚI — đổi mật khẩu cho user có sẵn dùng nút "Đặt lại mật khẩu" riêng
        // (rowActions bên dưới), tách khỏi form sửa thông tin để tránh gộp 2 thao tác khác bản
        // chất (sửa hồ sơ vs cấp lại mật khẩu) vào chung 1 form, dễ đổi nhầm/quên đổi.
        name: 'password', label: 'Mật khẩu', type: 'password', placeholder: 'Tối thiểu 8 ký tự', required: true,
        showIf: (v) => !v.id,
        validate: (v) => (v && String(v).length < 8) ? 'Tối thiểu 8 ký tự' : undefined,
      },
      {
        name: 'role', label: 'Vai trò', type: 'select', required: true,
        options: [
          { value: 'ADMIN', label: 'Quản trị viên' },
          { value: 'BOSS', label: 'Giám đốc' },
          { value: 'WAREHOUSE_STAFF', label: 'Nhân viên' },
        ],
      },
      {
        name: 'employeeType', label: 'Loại nhân viên', type: 'custom',
        showIf: (v) => v.role === 'WAREHOUSE_STAFF' && !v.isFloorWorker,
        excludeFromPayload: true,
        Render: EmployeeTypeField,
        validate: (_v, all) => {
          const cat = deriveStaffCategory(all)
          if (!cat) return 'Chọn loại nhân viên'
          if (cat === 'office') {
            const fn = deriveOfficeFn(all)
            if (!fn) return 'Chọn chức năng'
          }
          // "Kho phụ trách" KHÔNG bắt buộc (2026-09-03) - có thể tạo tài khoản Kho trước, gán kho
          // sau (ở đây hoặc lúc "Tạo kho mới" chọn thủ kho có sẵn) - warehouseScope='' là hợp lệ,
          // deriveStaffCategory() đã nhận đúng nhóm 'warehouse' cho ca này.
          if ((cat === 'spec' || cat === 'mfg') && !all.mfgRole) return 'Chọn vị trí'
          return undefined
        },
      },
      // Tài khoản công nhân: form chung chỉ sửa thông tin thường (xem updateUser) - ghi chú thay cho khối "Loại nhân viên".
      {
        name: 'floorWorkerNote', label: 'Tài khoản công nhân', type: 'custom', showIf: (v) => !!v.isFloorWorker, excludeFromPayload: true,
        Render: () => (
          <div style={{ fontSize: 12, color: 'var(--text2)', background: 'var(--amber-bg)', borderRadius: 8, padding: '8px 12px' }}>
            Tài khoản công nhân: đổi tổ ở Sản lượng xưởng › Công nhân; tổ nhập thay và xưởng dùng nút &quot;Nhập thay&quot; trong cột Chức năng.
          </div>
        ),
      },
      // Cờ công nhân đi kèm form để updateUser biết không gửi vai trò / thuộc tính sản xuất.
      { name: 'isFloorWorker', label: 'Công nhân xưởng', type: 'hidden' },
      // 6 field dưới đây là dữ liệu thật (được khối "Loại nhân viên" ở trên set) — không tự vẽ
      // dòng riêng (type 'hidden'), nhưng vẫn theo showIf/payload như field bình thường.
      { name: 'mfgRole', label: 'Bộ phận / Vị trí', type: 'hidden', showIf: (v) => v.role === 'WAREHOUSE_STAFF' },
      { name: 'warehouseScope', label: 'Kho phụ trách', type: 'hidden', showIf: (v) => v.role === 'WAREHOUSE_STAFF' },
      // Phải khai ở đây thì ô "Giữ thêm kho" mới được gửi lên khi Lưu (payload chỉ lấy field có trong formFields).
      { name: 'warehouseScopes', label: 'Giữ thêm kho', type: 'hidden', showIf: (v) => v.role === 'WAREHOUSE_STAFF' },
      { name: 'workshopId', label: 'Xưởng phụ trách', type: 'hidden', showIf: (v) => v.role === 'WAREHOUSE_STAFF' },
      { name: 'isPurchaser', label: 'Mua hàng', type: 'hidden', showIf: (v) => v.role === 'WAREHOUSE_STAFF' },
      { name: 'isProductPlanner', label: 'KH Sản xuất', type: 'hidden', showIf: (v) => v.role === 'WAREHOUSE_STAFF' },
      { name: 'isSale', label: 'Sales', type: 'hidden', showIf: (v) => v.role === 'WAREHOUSE_STAFF' },
      { name: 'isMaterialsManager', label: 'Quản lý vật tư', type: 'hidden', showIf: (v) => v.role === 'WAREHOUSE_STAFF' },
      { name: 'isWeavingCoordinator', label: 'Điều phối đan', type: 'hidden', showIf: (v) => v.role === 'WAREHOUSE_STAFF' },
      // KHÔNG có field "Trạng thái" trong form: khóa/mở tài khoản làm bằng nút ổ khóa ở dòng (qua
      // setUserActive). Tạo mới: BE luôn tạo active. Sửa: form không đụng isActive để tránh 2 nơi
      // cùng điều khiển 1 giá trị (checkbox form vs nút ổ khóa) gây rối/ghi đè nhau.
    ],
    deleteConfirm: (u) => ({
      title: 'Xóa tài khoản',
      message: `Xóa tài khoản "${u.name}" (${u.email})? Người dùng sẽ không thể đăng nhập nữa. Hành động này không thể hoàn tác.`,
    }),
    rowActions: (u, { refetch, ask }) => {
      refetchRef.current = refetch
      return (
      <>
        {/* Khóa/mở khóa — ẩn ở dòng chính mình (BE cũng chặn tự-khóa). Khóa = chặn đăng nhập nên
            hỏi xác nhận; mở khóa = khôi phục truy cập nên làm ngay. */}
        {u.id !== currentUser?.id && (
          <button
            key="toggle-active"
            onClick={() => {
              const doToggle = async () => {
                await setUserActive(u.id, !u.isActive)
                refetch()
              }
              if (u.isActive) {
                ask(
                  { title: 'Khóa tài khoản', message: `Khóa tài khoản "${u.name}" (${u.email})? Người dùng sẽ không đăng nhập được cho tới khi được mở khóa.`, danger: true, confirmLabel: 'Khóa' },
                  doToggle,
                )
              } else {
                doToggle().catch(e => alert(e instanceof Error ? e.message : 'Không thể mở khóa tài khoản'))
              }
            }}
            title={u.isActive ? 'Khóa tài khoản' : 'Mở khóa tài khoản'}
            style={{ ...rowIconBtn, color: u.isActive ? 'var(--text2)' : 'var(--fg-e65100)' }}
          >
            {u.isActive ? <Lock size={14} strokeWidth={2.25} /> : <LockOpen size={14} strokeWidth={2.25} />}
          </button>
        )}
      </>
      )
    },
    guardDelete: (u) => (u.id === currentUser?.id ? 'Không thể xóa chính tài khoản đang đăng nhập' : undefined),
    guardSave: (values, isNew) =>
      (!isNew && values.id === currentUser?.id && values.role !== currentUser?.role)
        ? 'Không thể tự đổi vai trò tài khoản đang đăng nhập'
        : undefined,
    api: { list: getUsers, create: createUser, update: updateUser, remove: deleteUser },
  }

  return (
    <>
      <StatsEntryWarehouses />
      <AdminEntityPage config={config} />
      <ResetPasswordModal
        user={pwUser}
        onClose={() => setPwUser(null)}
      />
      <StatsAccessModal
        key={statsUser ? String(statsUser.user.id) : 'stats-none'}
        user={statsUser?.user ?? null}
        onClose={() => setStatsUser(null)}
        onDone={() => statsUser?.refetch()}
      />
      <TransferMaterialsModal
        key={transferUser ? String(transferUser.user.id) : 'transfer-none'}
        user={transferUser?.user ?? null}
        onClose={() => setTransferUser(null)}
        onDone={() => {
          transferUser?.refetch()
        }}
      />
    </>
  )
}
