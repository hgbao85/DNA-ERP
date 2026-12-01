'use client'
import { useState } from 'react'
import { ArrowLeftRight, Printer, Send } from 'lucide-react'
import { printTransferSlip } from './printTransferSlip'
import { DoneTransfersPanel } from './InternalTransferSections'
import { useFetch } from '../../../hooks/useFetch'
import { useRealtimeRefetch } from '../../../realtime/hooks'
import * as api from '../../../services/api'
import type { BeWarehouse } from '../../../services/warehouses-api'
import SearchableSelect from '../../../components/SearchableSelect'
import LoadErrorState from '../../../components/LoadErrorState'
import { safeArr } from '../../../utils/array'
import { warehouseFamilyOf } from '../../../utils/warehouseFamily'
import { errMsg } from '../../../utils/errors'
import { compactTh as th, compactTd as td, emptyBox } from '../../../styles/table'
import { useRetrySafeKey } from '../../../hooks/useRetrySafeKey'
import { pageTitle, pageSubtitle } from '../../../styles/typography'

const ACCENT = 'var(--fg-4527a0)'

interface MaterialOption {
  id: number
  code: string
  name: string
  unit: string
  /** Quy cách của bucket tồn (nệm có nhiều quy cách cùng 1 vật tư -> mỗi quy cách 1 lựa chọn), '' = không quy cách. */
  spec: string
  availableQty: number
}

/**
 * Chuyển kho tự do — vật tư bất kỳ, số lượng bất kỳ, kho nguồn/đích bất kỳ, KHÔNG còn ràng buộc
 * chuỗi Phôi sơn hàn → Vật tư TP → Thành phẩm (quyết định nghiệp vụ, gỡ isValidTransferRoute() ở
 * BE create()). Gọi thẳng createWarehouseTransfer() có sẵn (warehouse-transfers-api.ts) - trước
 * đây không FE nào gọi tới từ khi nhánh "ghi tự do" cũ bị xoá 09/09/2026.
 *
 * `scope` khoá kho nguồn = đúng kho của thủ kho (khớp assertWarehouseScope phía BE, tránh gửi lên
 * để BE trả 403 vô nghĩa). `scope === null` (Admin/Giám đốc) cho chọn kho nguồn bất kỳ.
 * 01/12/2026: `readOnly` (Giám đốc thuần chỉ xem) - ẩn cả form lập phiếu, chỉ giữ ô chọn kho nguồn để xem phiếu đang chờ / đã nhận.
 */
export default function ChuyenKhoTuDoPage({ scope, readOnly = false }: { scope: string | null; readOnly?: boolean }) {
  const { data: warehouses } = useFetch<BeWarehouse[]>(() => api.getWarehouses(), [])
  // Kho ảo (OPENING_BALANCE, SCRAP, PRODUCTION, SUPPLIER...) không phải điểm đến/nguồn hợp lệ cho
  // chuyển kho tự do (thủ kho thao tác tay) - chỉ hiện kho thật.
  const whList = safeArr(warehouses).filter(w => !w.isVirtual)
  const myWarehouse = scope ? whList.find(w => w.code === scope) ?? null : null

  const [fromId, setFromId] = useState('')
  const fromWarehouse = scope ? myWarehouse : whList.find(w => w.id === fromId) ?? null
  const effectiveFromId = scope ? (myWarehouse?.id ?? '') : fromId

  const [toId, setToId] = useState('')
  const toWarehouse = whList.find(w => w.id === toId) ?? null
  // Không ai được gửi tới Phôi Sơn Hàn qua tính năng này (2026-09-15, quyết định nghiệp vụ) - họ
  // chỉ nhận vật tư qua đường mua hàng/nhập kho, không nhận chuyển kho tự do từ chặng khác.
  // Đợt 7 (nghiệp vụ 07/11): ngoại lệ duy nhất - kho Phôi chuyển sang kho Hàn CÙNG XƯỞNG (đá cắt mua về kho Phôi, Hàn dùng
  // một phần). Kho Phôi chỉ được chuyển tới đó, không chuyển đi kho khác.
  const fromIsPhoi = fromWarehouse?.kind === 'PHOI'
  const toOptions = whList.filter(w => {
    if (w.id === effectiveFromId) return false
    if (fromIsPhoi) return w.kind === 'HAN' && w.workshopId != null && w.workshopId === fromWarehouse?.workshopId
    return warehouseFamilyOf(w.code) !== 'phoi-son-han'
  })

  // Hiện TOÀN BỘ vật tư của kho nguồn đã chọn (2026-09-15, trước đây lọc chỉ còn vật tư có tồn >0
  // khiến danh sách trông "thiếu" so với Tổng hợp vật tư) - join stock_quant (tồn thật) với
  // materials (tên/ĐVT), cộng dồn theo mọi bucket stockLengthMm CHỈ để hiển thị "tồn khả dụng",
  // vật tư chưa có tồn hiện 0 (BE tự chặn cứng 400 nếu vật tư có bucket ≠ 0 - chuyển kho tự do cố
  // ý length-agnostic, xem comment ở create()).
  //
  // Cộng theo `availableQty` (BE đã trừ sẵn phần đang bị giữ chỗ bởi phiếu PENDING khác/cắt sắt -
  // StockReservationsService.getAvailableQty), KHÔNG dùng `qty` thô (2026-09-15, phát hiện qua live
  // test: dùng `qty` khiến "Thực có" hiển thị CAO HƠN thực tế khi có phiếu khác đang giữ chỗ cùng
  // vật tư - người dùng nhập số trong khoảng đó rồi bị BE từ chối vì vượt khả dụng; từ 19/11 BE báo lỗi kèm số còn, không
  // lập phiếu và không còn cắt bớt).
  const { data: materialOptions, isLoading: loadingMaterials, error: materialsError, refetch: refetchStock } = useFetch<MaterialOption[]>(async () => {
    if (!effectiveFromId) return []
    const [quants, materials] = await Promise.all([
      api.getStockQuants({ warehouseId: effectiveFromId }),
      api.getMaterials(),
    ])
    // Tồn tách theo QUY CÁCH (nệm, 2026-10-23): cộng dồn availableQty theo (vật tư, quy cách) - mọi bucket chiều dài
    // của cùng quy cách vẫn gộp như cũ.
    const byMaterial = new Map<string, Map<string, number>>()
    for (const q of quants) {
      if (!q.materialId) continue
      const bySpec = byMaterial.get(q.materialId) ?? new Map<string, number>()
      bySpec.set(q.spec, (bySpec.get(q.spec) ?? 0) + q.availableQty)
      byMaterial.set(q.materialId, bySpec)
    }
    return materials.flatMap((m): MaterialOption[] => {
      const base = { id: m.id, code: m.code, name: m.name, unit: m.unit }
      const bySpec = byMaterial.get(String(m.id))
      // Vật tư có tồn ở bucket CÓ quy cách -> mỗi quy cách (kèm bucket "không quy cách" nếu còn) là 1 lựa chọn riêng;
      // còn lại giữ 1 lựa chọn như trước.
      if (bySpec && [...bySpec.keys()].some(k => k !== '')) {
        return [...bySpec.entries()]
          .filter(([spec, avail]) => spec !== '' || avail > 0)
          .sort(([a], [b]) => a.localeCompare(b, 'vi'))
          .map(([spec, avail]) => ({ ...base, spec, availableQty: avail }))
      }
      return [{ ...base, spec: '', availableQty: bySpec?.get('') ?? 0 }]
    })
  }, [effectiveFromId])

  const [material, setMaterial] = useState<MaterialOption | null>(null)
  const [qty, setQty] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [successCode, setSuccessCode] = useState('')
  const retryKey = useRetrySafeKey()
  // 19/11: BE không còn âm thầm cắt bớt - xin vượt khả dụng (vd phiếu khác vừa giữ chỗ trước) thì BE báo lỗi rõ, phiếu không lập.

  const { data: pendingData, refetch: refetchPending } = useFetch(
    () => api.getWarehouseTransfers('PENDING'), []
  )
  // Realtime: chỉ làm mới phiếu CHỜ XÁC NHẬN. Không refetch tồn kho ở đây: danh sách vật tư đang
  // là lựa chọn của form người dùng đang nhập - đổi options giữa chừng có thể làm mất lựa chọn.
  // Tồn kho được BE kiểm lại khi xác nhận phiếu.
  useRealtimeRefetch(['warehouse-transfers'], refetchPending)
  const myPending = safeArr(pendingData).filter(t => t.fromWarehouseId === effectiveFromId)

  const resetLine = () => { setMaterial(null); setQty(''); setNote('') }

  const qtyNum = Number(qty)
  const overAvail = !!material && qtyNum > material.availableQty
  const canSubmit = !!fromWarehouse && !!toWarehouse && !!material && qtyNum > 0 && !overAvail && !busy

  const submit = async () => {
    if (!canSubmit || !fromWarehouse || !toWarehouse || !material) return
    setBusy(true)
    setError('')
    setSuccessCode('')
    // 20/11: khoá chống trùng giữ qua lần mất mạng / quá giờ chờ - bấm lại thì BE trả phiếu đã lập, không ra phiếu thứ hai.
    const payload = {
      fromWarehouseId: fromWarehouse.id,
      toWarehouseId: toWarehouse.id,
      note: note.trim() || undefined,
      items: [{ materialId: material.id, materialName: material.name, unit: material.unit, quantity: qtyNum, spec: material.spec || undefined }],
    }
    try {
      const created = await api.createWarehouseTransfer(payload, retryKey.take(payload))
      retryKey.settle()
      setSuccessCode(created.code)
      resetLine()
      refetchStock()
      refetchPending()
    } catch (e) {
      retryKey.settle(e)
      setError(errMsg(e, 'Không thể tạo phiếu chuyển kho'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <h2 style={{ ...pageTitle, marginBottom: 2, display: 'flex', alignItems: 'center', gap: 8 }}>
        <ArrowLeftRight size={20} color={ACCENT} /> Chuyển kho ngoài đơn hàng
      </h2>
      {readOnly && (
        <p style={{ ...pageSubtitle, marginBottom: 'var(--space-5)' }}>
          Giám đốc chỉ xem. Xem các phiếu chuyển kho theo kho nguồn, không lập phiếu ở đây.
        </p>
      )}
      {!readOnly && <p style={{ ...pageSubtitle, marginBottom: 'var(--space-5)' }}>
        Dùng khi chuyển vật tư KHÔNG gắn với đơn hàng (PO/lệnh) cụ thể nào — chọn vật tư đang có tồn,
        nhập số lượng, chọn kho đích, không cần theo đúng thứ tự chuỗi kho. Nếu xuất cho 1 đơn hàng cụ
        thể (đóng gói, giao khách...), dùng tab &quot;Xuất theo đơn hàng&quot; để tiến độ đơn được cập
        nhật đúng. Tồn kho chỉ thay đổi sau khi kho đích xác nhận đã nhận hàng.
      </p>}

      {readOnly && !scope && (
        <div style={{ maxWidth: 320, marginBottom: 20 }}>
          <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text2)', marginBottom: 6 }}>Kho nguồn</label>
          <SearchableSelect
            displayValue={fromWarehouse ? fromWarehouse.name : ''}
            options={whList}
            getKey={w => w.id}
            getSearchText={w => `${w.code} ${w.name}`}
            renderOption={w => <span>{w.name}</span>}
            onSelect={w => setFromId(w.id)}
            placeholder="Chọn kho nguồn…"
          />
        </div>
      )}
      {!readOnly && <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, padding: 18, marginBottom: 24, maxWidth: 640 }}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, marginBottom: 14 }}>
          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text2)', marginBottom: 6 }}>Kho nguồn</label>
            {scope ? (
              <div style={{ padding: '8px 10px', border: '1px solid var(--border)', borderRadius: 6, fontSize: 13, background: 'var(--surface2)' }}>
                {myWarehouse?.name ?? 'Đang tải…'}
              </div>
            ) : (
              <SearchableSelect
                displayValue={fromWarehouse ? fromWarehouse.name : ''}
                options={whList}
                getKey={w => w.id}
                getSearchText={w => `${w.code} ${w.name}`}
                renderOption={w => <span>{w.name}</span>}
                onSelect={w => { setFromId(w.id); if (w.id === toId) setToId(''); setMaterial(null) }}
                placeholder="Chọn kho nguồn…"
              />
            )}
          </div>
          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text2)', marginBottom: 6 }}>Kho đích</label>
            <SearchableSelect
              displayValue={toWarehouse ? toWarehouse.name : ''}
              options={toOptions}
              getKey={w => w.id}
              getSearchText={w => `${w.code} ${w.name}`}
              renderOption={w => <span>{w.name}</span>}
              onSelect={w => setToId(w.id)}
              placeholder={effectiveFromId ? 'Chọn kho đích…' : 'Chọn kho nguồn trước'}
            />
          </div>
        </div>

        {/* 26/11/2026: tải danh sách vật tư / tồn kho lỗi (vd 429 "Thao tác quá nhanh") phải báo. Báo cả khi còn danh sách cũ:
            đổi kho nguồn mà tải lỗi thì useFetch giữ danh sách của kho trước - không báo thì người dùng tưởng đó là tồn kho mới. */}
        {materialsError && (
          <div style={{ marginBottom: 14 }}><LoadErrorState error={materialsError} onRetry={refetchStock} /></div>
        )}

        <div style={{ marginBottom: 14 }}>
          <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text2)', marginBottom: 6 }}>Vật tư</label>
          <SearchableSelect
            displayValue={material ? `${material.name}${material.spec ? ` · ${material.spec}` : ''}` : ''}
            options={safeArr(materialOptions)}
            getKey={m => `${m.id}|${m.spec}`}
            getSearchText={m => `${m.code} ${m.name} ${m.spec}`}
            renderOption={m => (
              <span>
                <span>{m.name}{m.spec ? <span style={{ color: 'var(--text2)' }}> · {m.spec}</span> : null} <span style={{ color: 'var(--text3)' }}>({m.unit})</span></span>
                <span style={{ float: 'right', color: m.availableQty > 0 ? 'var(--fg-2563eb)' : 'var(--text3)', fontWeight: 600 }}>{m.availableQty.toLocaleString('vi-VN')}</span>
              </span>
            )}
            onSelect={m => setMaterial(m)}
            placeholder={!effectiveFromId ? 'Chọn kho nguồn trước' : loadingMaterials ? 'Đang tải tồn kho…' : 'Chọn vật tư…'}
            emptyText={effectiveFromId ? 'Kho này không có vật tư nào' : 'Chọn kho nguồn trước'}
          />
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: 14, marginBottom: 16 }}>
          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text2)', marginBottom: 6 }}>
              Số lượng {material && <span style={{ fontWeight: 400, color: 'var(--text3)' }}>(tối đa {material.availableQty.toLocaleString('vi-VN')} {material.unit})</span>}
            </label>
            <input
              type="number" min={0} value={qty}
              onChange={e => setQty(e.target.value)}
              disabled={!material}
              style={{ width: '100%', padding: '8px 10px', border: `1px solid ${overAvail ? 'var(--fg-dc2626)' : 'var(--border)'}`, borderRadius: 6, fontSize: 13, background: 'var(--surface)', color: 'var(--text)' }}
            />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text2)', marginBottom: 6 }}>Ghi chú (tuỳ chọn)</label>
            <input
              value={note} onChange={e => setNote(e.target.value)}
              style={{ width: '100%', padding: '8px 10px', border: '1px solid var(--border)', borderRadius: 6, fontSize: 13, background: 'var(--surface)', color: 'var(--text)' }}
            />
          </div>
        </div>

        {error && <div style={{ marginBottom: 12, fontSize: 12, color: 'var(--fg-dc2626)', whiteSpace: 'pre-line' }}>{error}</div>}
        {successCode && (
          <div style={{ marginBottom: 12, fontSize: 12, color: 'var(--fg-16a34a)' }}>Đã tạo phiếu {successCode}, chờ kho đích xác nhận.</div>
        )}

        <button
          onClick={submit}
          disabled={!canSubmit}
          style={{
            display: 'inline-flex', alignItems: 'center', gap: 6, padding: '9px 20px', fontSize: 13, fontWeight: 600,
            border: 'none', borderRadius: 8, background: canSubmit ? ACCENT : 'var(--surface2)',
            color: canSubmit ? '#fff' : 'var(--text3)', cursor: canSubmit ? 'pointer' : 'not-allowed',
          }}
        >
          <Send size={14} /> {busy ? 'Đang gửi…' : 'Tạo phiếu chuyển kho'}
        </button>
      </div>}

      <h3 style={{ fontSize: 14, fontWeight: 700, marginBottom: 10 }}>Phiếu đang chờ kho đích xác nhận</h3>
      {myPending.length === 0 ? (
        <div style={emptyBox}>Chưa có phiếu nào đang chờ</div>
      ) : (
        <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, overflowX: 'auto' }}>
          <table style={{ width: '100%', minWidth: 560, borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ background: 'var(--surface2)', textAlign: 'left' }}>
                <th style={th}>Mã phiếu</th>
                <th style={th}>Kho đích</th>
                <th style={th}>Vật tư</th>
                <th style={th}>Ngày tạo</th>
                <th style={th} />
              </tr>
            </thead>
            <tbody>
              {myPending.map(t => (
                <tr key={t.id} style={{ borderTop: '1px solid var(--border)' }}>
                  <td style={{ ...td, fontWeight: 700, fontFamily: 'monospace' }}>{t.code}</td>
                  <td style={td}>{t.toWarehouseName}</td>
                  <td style={{ ...td, color: 'var(--text3)' }}>{t.items.map(it => `${it.materialName} (${it.quantity} ${it.unit})`).join(', ')}</td>
                  <td style={{ ...td, color: 'var(--text3)' }}>{new Date(t.createdAt).toLocaleDateString('vi-VN')}</td>
                  <td style={td}>
                    {/* 09/11/2026 (v8 4.1/4.2): in phiếu CK để người nhận ký; kho nhận chụp tải lên khi xác nhận. */}
                    <button onClick={() => printTransferSlip(t)} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '5px 10px', fontSize: 12, fontWeight: 600, border: '1px solid var(--border)', borderRadius: 8, background: 'var(--surface)', color: 'var(--text2)', cursor: 'pointer', whiteSpace: 'nowrap' }}>
                      <Printer size={13} /> In phiếu
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {/* 13/11/2026: phiếu đã nhận - in lại được. */}
      <DoneTransfersPanel warehouseId={effectiveFromId || null} />
    </div>
  )
}
