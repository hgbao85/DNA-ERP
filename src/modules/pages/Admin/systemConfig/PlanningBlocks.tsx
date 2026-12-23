'use client'

/** Tab "Kế hoạch sản xuất": tiền tố số LSX, thể tích cont 40HC (mẫu số của load cont) và năng lực sản xuất (chỉ cảnh báo). */

import { parseCountableUnits } from '../../../../hooks/useCountableUnits'
import { NumField, type ConfigForm } from './fieldParts'
import { CAPACITY_DEFAULTS, CAPACITY_FIELDS, CONTAINER_VOLUME_FIELD } from './mcFields'
import { errBorder, errorStyle, helpStyle, inputStyle, labelStyle, sectionDivider } from './systemConfigStyles'

/** Nhóm "Lệnh sản xuất": tiền tố số LSX nhà máy (MY-313, GP-176). `error` = lỗi kiểm tra chữ đang gõ (null = hợp lệ). */
export function LsxPrefixBlock({ text, error, onChange }: { text: string; error: string | null; onChange: (v: string) => void }) {
  return (
    <div>
      <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text)', marginBottom: 8 }}>Lệnh sản xuất</div>
      <label htmlFor="lsx-prefixes" style={labelStyle}>Tiền tố số LSX</label>
      <input
        id="lsx-prefixes"
        value={text}
        onChange={(e) => onChange(e.target.value)}
        placeholder="MY, GP"
        spellCheck={false}
        aria-invalid={!!error}
        aria-describedby="lsx-prefixes-help"
        style={{ ...inputStyle, ...errBorder(error ?? undefined) }}
      />
      {error && <div role="alert" style={errorStyle}>{error}</div>}
      <div id="lsx-prefixes-help" style={helpStyle}>
        Nhập nhiều tiền tố, cách nhau dấu phẩy (vd MY, GP). Để trống = chấp nhận mọi tiền tố.
        Số LSX có dạng TIỀN TỐ-SỐ, vd MY-313.
      </div>
    </div>
  )
}

/** Tab "Mua hàng & kho": danh sách đơn vị đếm (cái, tấm, gói...). `error` = lỗi kiểm tra chữ đang gõ (null = hợp lệ). */
export function CountableUnitsBlock({ text, error, onChange }: { text: string; error: string | null; onChange: (v: string) => void }) {
  const empty = parseCountableUnits(text).length === 0
  return (
    <div>
      <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text)', marginBottom: 8 }}>Đơn vị đếm</div>
      <label htmlFor="countable-units" style={labelStyle}>Danh sách đơn vị đếm</label>
      <textarea
        id="countable-units"
        value={text}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Cái, Con, Tấm, Gói"
        rows={3}
        spellCheck={false}
        aria-invalid={!!error}
        aria-describedby="countable-units-help"
        style={{ ...inputStyle, ...errBorder(error ?? undefined), resize: 'vertical', fontFamily: 'inherit' }}
      />
      {error && <div role="alert" style={errorStyle}>{error}</div>}
      {!error && empty && (
        <div role="status" style={{ ...errorStyle, color: 'var(--fg-e65100)' }}>
          Danh sách đang trống: không vật tư nào tự làm tròn lên theo đơn vị. Chỉ vật tư có ô “Làm tròn khi mua” chọn “Ép làm tròn LÊN số nguyên” mới làm tròn.
        </div>
      )}
      <div id="countable-units-help" style={helpStyle}>
        Nhập nhiều đơn vị, cách nhau dấu phẩy (vd Cái, Tấm, Gói).
        <ul style={{ margin: '4px 0 0', paddingLeft: 18 }}>
          <li>Vật tư có đơn vị nằm trong danh sách được làm tròn lên số nguyên khi mua, nhận và xuất.</li>
          <li>Kg, lít, mét, mm không có trong danh sách nên giữ số lẻ.</li>
          <li>Ô “Làm tròn khi mua” của từng vật tư (màn Vật tư) được ưu tiên hơn danh sách này.</li>
          <li>Sắt cây không thuộc danh sách này, giữ cách tính riêng.</li>
          <li>Đổi danh sách có hiệu lực sau chừng nửa phút.</li>
        </ul>
      </div>
    </div>
  )
}

/** Thể tích cont 40HC: mẫu số của load cont mọi SKU. */
export function ContainerVolumeBlock({ form }: { form: ConfigForm }) {
  return (
    <div style={sectionDivider}>
      <NumField f={CONTAINER_VOLUME_FIELD} form={form} fallback={68} style={{ maxWidth: 120 }} />
    </div>
  )
}

/** Năng lực sản xuất: chỉ để CẢNH BÁO, không khoá việc nào. */
export function CapacityBlock({ form }: { form: ConfigForm }) {
  return (
    <div style={sectionDivider}>
      <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text2)', marginBottom: 6 }}>Năng lực sản xuất (chỉ cảnh báo)</div>
      <div style={{
        display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: 'var(--space-3)', alignItems: 'start',
      }}>
        {CAPACITY_FIELDS.map((f) => <NumField key={f.name} f={f} form={form} fallback={CAPACITY_DEFAULTS[f.name]} />)}
      </div>
    </div>
  )
}
