/** Nhập khúc thừa vào kho Phôi: đọc các dòng đang gõ. BE kiểm lại mọi luật (POST /phoi-offcuts). */
import type { PhoiOffcutLine } from '../../../services/phoi-offcuts-api'
import { docSoDem } from '../InboundWarehouse/kiemKeManhModel'

/** Luật xưởng: chiều dài cây lưu theo bội 50 mm. Khúc đo lẻ thì làm tròn XUỐNG để không cắt hụt. */
const BUOC_MM = 50

export interface DongKhucThua { materialId: string; dai: string; soCay: string }

/** Dài đo được, gõ kiểu Việt: "1.237" -> 1237, "1237,5" -> 1237.5; không phải số -> null. */
export function docDai(text: string): number | null {
  const so = text.trim().replace(/[.\s](?=\d{3}(?:\D|$))/g, '').replace(',', '.')
  return /^\d+(\.\d+)?$/.test(so) ? Number(so) : null
}

export const daiSeLuu = (mm: number) => Math.floor(mm / BUOC_MM) * BUOC_MM

/** Các dòng gửi đi. Dòng chưa gõ dài lẫn số cây thì bỏ qua; dòng gõ dở hoặc sai thì báo, không gửi gì. */
export function docKhucThua(dong: DongKhucThua[]): { lines: PhoiOffcutLine[]; loi: string | null } {
  const lines: PhoiOffcutLine[] = []
  for (const [i, d] of dong.entries()) {
    if (!d.dai.trim() && !d.soCay.trim()) continue
    const dai = docDai(d.dai)
    const soCay = docSoDem(d.soCay)
    const loi = !d.materialId ? 'chọn loại sắt'
      : dai === null ? 'nhập chiều dài (mm)'
        : daiSeLuu(dai) === 0 ? `khúc dưới ${BUOC_MM} mm không lưu được`
          : !soCay ? 'nhập số cây từ 1 trở lên' : null
    if (loi) return { lines: [], loi: `Dòng ${i + 1}: ${loi}` }
    lines.push({ materialId: d.materialId, stockLengthMm: daiSeLuu(dai!), barCount: soCay! })
  }
  return { lines, loi: lines.length === 0 ? 'Nhập ít nhất 1 dòng' : null }
}
