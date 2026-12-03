/**
 * Tồn của 1 vật tư khi xem "Tổng hợp vật tư" KHÔNG theo kho (Giám đốc, KHSX, QLSX) - hàm thuần, 02/12/2026.
 *
 * Trước 02/12 màn này chỉ tra tồn ở kho NHÀ của vật tư (Material.warehouseId): phần đã chuyển sang kho khác
 * (sắt sang kho Phôi xưởng làm lệnh từ Đợt 7, hàng chuyển sang Kho thành phẩm…) không được cộng, nên có thể
 * thấy 0 trong khi hàng vẫn còn. Nay cộng MỌI kho thật, bỏ kho ảo (Nhà cung cấp / Đang sản xuất / Phế /
 * Đối ứng tồn đầu kỳ - luôn âm vì là vế đối ứng của bút toán kép).
 */

export interface QuantAcc {
  qty: number
  availableQty: number
}

export interface TonNhieuKho extends QuantAcc {
  /** Phần tồn nằm ngoài kho nhà, khác 0, sắp xếp theo số lượng giảm dần. */
  khoKhac: { warehouseId: string; qty: number }[]
}

/** Gom bảng tồn đã cộng dồn theo khoá "vậtTư:kho" thành vậtTư → (kho → tồn), chỉ giữ kho thật. */
export function nhomTonTheoVatTu(
  quantByKey: Map<string, QuantAcc>,
  khoThat: Set<string>,
): Map<string, Map<string, QuantAcc>> {
  const out = new Map<string, Map<string, QuantAcc>>()
  for (const [key, acc] of quantByKey) {
    const i = key.lastIndexOf(':')
    const materialId = key.slice(0, i)
    const warehouseId = key.slice(i + 1)
    if (materialId === 'null' || !khoThat.has(warehouseId)) continue
    let m = out.get(materialId)
    if (!m) out.set(materialId, (m = new Map()))
    m.set(warehouseId, acc)
  }
  return out
}

/** Ghi chú phần tồn ngoài kho nhà. text: dưới số tồn ("gồm 5 ở Kho Phôi Phước An" / "gồm 12 ở 2 kho khác");
 *  textKho: dưới tên kho nhà ở bảng ("+ Kho Phôi Phước An: 5" / "+ 2 kho khác: 12"); title liệt kê đủ từng kho. null = không có. */
export function ghiChuKhoKhac(
  khoKhac: { name: string; qty: number }[] | undefined,
): { text: string; textKho: string; title: string } | null {
  if (!khoKhac || khoKhac.length === 0) return null
  const so = (n: number) => n.toLocaleString('vi-VN')
  const title = khoKhac.map(k => `${k.name}: ${so(k.qty)}`).join(' · ')
  if (khoKhac.length === 1) {
    const k = khoKhac[0]
    return { text: `gồm ${so(k.qty)} ở ${k.name}`, textKho: `+ ${k.name}: ${so(k.qty)}`, title }
  }
  const tong = Math.round(khoKhac.reduce((s, k) => s + k.qty, 0) * 1000) / 1000
  return { text: `gồm ${so(tong)} ở ${khoKhac.length} kho khác`, textKho: `+ ${khoKhac.length} kho khác: ${so(tong)}`, title }
}

/** Tồn cộng mọi kho thật của 1 vật tư. undefined = chưa từng có dòng tồn ở kho thật nào (hiện "—" / 0 như cũ). */
export function tonMoiKhoThat(
  theoKho: Map<string, QuantAcc> | undefined,
  khoNhaId: string | null | undefined,
): TonNhieuKho | undefined {
  if (!theoKho || theoKho.size === 0) return undefined
  let qty = 0
  let availableQty = 0
  const khoKhac: TonNhieuKho['khoKhac'] = []
  for (const [warehouseId, acc] of theoKho) {
    qty += acc.qty
    availableQty += acc.availableQty
    if (warehouseId !== khoNhaId && Math.round(acc.qty * 1000) !== 0) khoKhac.push({ warehouseId, qty: acc.qty })
  }
  khoKhac.sort((a, b) => b.qty - a.qty)
  return { qty: Math.round(qty * 1000) / 1000, availableQty: Math.round(availableQty * 1000) / 1000, khoKhac }
}
