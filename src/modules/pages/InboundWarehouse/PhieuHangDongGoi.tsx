'use client'
// Phiếu chuyển hàng đã đóng gói giữa 2 kho thành phẩm (22/12/2026): KHSX chuyển hàng của SKU đã huỷ sang lệnh ở kho thành phẩm khác thì
// phần mềm lập phiếu CK. Kho giao in phiếu + xuất hàng; kho nhận đếm, tải ảnh phiếu ký rồi bấm "Nhận" - lúc đó mới tính cho lệnh nhận.
// Phần không nhận về lại kho giao. Không có phiếu chờ thì không hiện gì.
import { useRef, useState } from 'react'
import { Paperclip, Printer, Truck } from 'lucide-react'
import { useFetch } from '../../../hooks/useFetch'
import { useRealtimeRefetch } from '../../../realtime/hooks'
import { uploadDocument } from '../../../services/uploads-api'
import { getPackedTransfersPending, receivePackedTransfer, type PackedTransfer } from '../../../services/order-cancellations-api'
import LenhCode from '../../../components/LenhCode'
import { buttonStyle } from '../../../components/ui/Button'
import { compactTd as td, compactTh as th, tableWrap } from '../../../styles/table'
import { errMsg } from '../../../utils/errors'
import { packedReceiveError } from './packedReceiveModel'
import { printPackedSlip } from './printPackedSlip'

const input: React.CSSProperties = { padding: '3px 6px', border: '1px solid var(--border)', borderRadius: 6, fontSize: 13 }

export default function PhieuHangDongGoi({ warehouseCode }: { warehouseCode: string }) {
  const { data, error: loadError, refetch } = useFetch(() => getPackedTransfersPending(), [])
  useRealtimeRefetch(['production-orders'], refetch)
  const [files, setFiles] = useState<Record<string, File[]>>({})
  const [counts, setCounts] = useState<Record<string, string>>({})
  const [reasons, setReasons] = useState<Record<string, string>>({})
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState<{ id: string; msg: string } | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const uploaded = useRef(new WeakMap<File, string>())

  const incoming = (data ?? []).filter(r => r.toWarehouseCode === warehouseCode)
  const outgoing = (data ?? []).filter(r => r.fromWarehouseCode === warehouseCode)
  if (loadError && !data) {
    return <div style={{ marginBottom: 12, fontSize: 13, color: 'var(--fg-c62828)' }}>Không tải được phiếu chuyển hàng đã đóng gói: {errMsg(loadError)}</div>
  }
  if (incoming.length === 0 && outgoing.length === 0 && !notice) return null

  const countOf = (r: PackedTransfer) => counts[r.id] ?? String(r.sentQty)

  const receive = async (r: PackedTransfer) => {
    const mine = files[r.id] ?? []
    const reason = reasons[r.id] ?? ''
    const bad = packedReceiveError({ raw: countOf(r), sentQty: r.sentQty, photoCount: mine.length, reason })
    if (bad) { setError({ id: r.id, msg: bad }); return }
    const got = Number(countOf(r))
    setBusyId(r.id)
    setError(null)
    try {
      const urls: string[] = []
      for (const f of got > 0 ? mine : []) {
        let u = uploaded.current.get(f)
        if (!u) {
          u = await uploadDocument(f)
          uploaded.current.set(f, u)
        }
        urls.push(u)
      }
      await receivePackedTransfer(r.id, { signedSlipUrls: urls, receivedQty: got, reason: got < r.sentQty ? reason.trim() : undefined })
      const back = r.sentQty - got
      setNotice(
        (got > 0 ? `Phiếu ${r.slipCode}: đã nhận ${got} bộ ${r.factoryCode} cho lệnh ${r.targetLenhCode}.` : `Phiếu ${r.slipCode}: không nhận bộ nào, phiếu đã huỷ.`) +
        (back > 0 ? ` ${back} bộ tính về lại ${r.fromWarehouseName}.` : ''),
      )
      refetch()
    } catch (e) {
      setError({ id: r.id, msg: errMsg(e) })
    } finally {
      setBusyId(null)
    }
  }

  const goods = (r: PackedTransfer) => (
    <>
      <b>{r.factoryCode}</b>
      <div style={{ fontSize: 12, color: 'var(--text2)' }}>{[r.productName !== r.factoryCode && r.productName, r.wireName, r.cushionName].filter(Boolean).join(' · ')}</div>
    </>
  )
  const printBtn = (r: PackedTransfer) => (
    <button onClick={() => printPackedSlip(r)} style={buttonStyle('secondary', 'sm')}><Printer size={13} /> In phiếu</button>
  )

  return (
    <div className="card" style={{ padding: 14, marginBottom: 'var(--space-5)', borderLeft: '4px solid var(--module-accent, var(--blue))' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
        <Truck size={18} />
        <strong>Hàng đã đóng gói chuyển giữa 2 kho thành phẩm</strong>
      </div>
      {notice && (
        <div style={{ margin: '0 0 10px', padding: '8px 12px', borderRadius: 6, background: 'var(--bg-e8f5e9)', color: 'var(--fg-2e7d32)', fontSize: 12.5 }}>{notice}</div>
      )}
      {incoming.length > 0 && (
        <>
          <p style={{ margin: '0 0 8px', fontSize: 12.5, color: 'var(--text2)' }}>
            Chờ nhận ({incoming.length}): đếm số bộ thực nhận, tải ảnh phiếu đã ký rồi bấm Nhận. Bộ không nhận tính về lại kho giao.
          </p>
          <div style={tableWrap}>
            <table style={{ width: '100%', minWidth: 720, borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr>
                  <th style={th}>Số phiếu</th>
                  <th style={th}>Hàng</th>
                  <th style={th}>Từ kho</th>
                  <th style={th}>Cho lệnh</th>
                  <th style={{ ...th, textAlign: 'right' }}>Số gửi (bộ)</th>
                  <th style={{ ...th, textAlign: 'right' }}>Thực nhận</th>
                  <th style={th}>Ảnh phiếu ký</th>
                  <th style={th}></th>
                </tr>
              </thead>
              <tbody>
                {incoming.map(r => (
                  <tr key={r.id} style={{ verticalAlign: 'top' }}>
                    <td style={{ ...td, fontWeight: 600, whiteSpace: 'nowrap' }}>{r.slipCode}</td>
                    <td style={td}>{goods(r)}</td>
                    <td style={td}>{r.fromWarehouseName}</td>
                    <td style={td}>
                      <LenhCode piCode={r.targetLenhCode} />
                      {r.targetCancelled && <div style={{ marginTop: 2, fontSize: 11.5, color: 'var(--fg-c62828)' }}>Lệnh đã huỷ - hàng nhận thành hàng của SKU đã huỷ ở kho này</div>}
                    </td>
                    <td style={{ ...td, textAlign: 'right' }}>{r.sentQty}</td>
                    <td style={{ ...td, textAlign: 'right' }}>
                      <input
                        type="number"
                        inputMode="numeric"
                        min={0}
                        max={r.sentQty}
                        value={countOf(r)}
                        onChange={e => setCounts(c => ({ ...c, [r.id]: e.target.value }))}
                        aria-label={`Số bộ thực nhận phiếu ${r.slipCode}`}
                        style={{ ...input, width: 72, textAlign: 'right' }}
                      />
                      {countOf(r).trim() !== '' && Number(countOf(r)) < r.sentQty && (
                        <input
                          value={reasons[r.id] ?? ''}
                          onChange={e => setReasons(c => ({ ...c, [r.id]: e.target.value }))}
                          maxLength={500}
                          placeholder="Lý do nhận thiếu"
                          aria-label={`Lý do nhận thiếu phiếu ${r.slipCode}`}
                          style={{ ...input, display: 'block', width: 160, marginTop: 6, marginLeft: 'auto' }}
                        />
                      )}
                    </td>
                    <td style={td}>
                      <label style={{ display: 'inline-flex', alignItems: 'center', gap: 4, cursor: 'pointer', fontSize: 12 }}>
                        <Paperclip size={14} />
                        {(files[r.id]?.length ?? 0) > 0 ? `${files[r.id]!.length} ảnh` : 'Chọn ảnh'}
                        <input
                          type="file"
                          accept="image/*,application/pdf"
                          multiple
                          style={{ display: 'none' }}
                          onChange={e => {
                            const list = Array.from(e.target.files ?? [])
                            setFiles(f => ({ ...f, [r.id]: list }))
                          }}
                        />
                      </label>
                    </td>
                    <td style={td}>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        <button disabled={busyId === r.id} onClick={() => void receive(r)} style={{ ...buttonStyle('primary', 'sm'), opacity: busyId === r.id ? 0.6 : 1 }}>
                          {busyId === r.id ? 'Đang lưu...' : 'Nhận'}
                        </button>
                        {printBtn(r)}
                      </div>
                      {error?.id === r.id && <div style={{ color: 'var(--fg-c62828)', fontSize: 12, marginTop: 4 }}>{error.msg}</div>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      {outgoing.length > 0 && (
        <>
          <p style={{ margin: `${incoming.length > 0 ? 12 : 0}px 0 8px`, fontSize: 12.5, color: 'var(--text2)' }}>
            Kho này phải giao ({outgoing.length}): in phiếu, xuất hàng kèm phiếu cho người nhận ký. Phiếu tự hết khi kho nhận xác nhận.
          </p>
          <div style={tableWrap}>
            <table style={{ width: '100%', minWidth: 600, borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr>
                  <th style={th}>Số phiếu</th>
                  <th style={th}>Hàng</th>
                  <th style={th}>Sang kho</th>
                  <th style={th}>Cho lệnh</th>
                  <th style={{ ...th, textAlign: 'right' }}>Số bộ</th>
                  <th style={th}>Người lập</th>
                  <th style={th}></th>
                </tr>
              </thead>
              <tbody>
                {outgoing.map(r => (
                  <tr key={r.id}>
                    <td style={{ ...td, fontWeight: 600, whiteSpace: 'nowrap' }}>{r.slipCode}</td>
                    <td style={td}>{goods(r)}</td>
                    <td style={td}>{r.toWarehouseName}</td>
                    <td style={td}><LenhCode piCode={r.targetLenhCode} /></td>
                    <td style={{ ...td, textAlign: 'right' }}>{r.sentQty}</td>
                    <td style={td}>{r.createdByName}</td>
                    <td style={td}>{printBtn(r)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  )
}
