'use client'

/**
 * Màn hình KCS — Tổ GỖ (12/12/2026). Thủ kho Gỗ báo số mảnh gỗ tổ gỗ làm xong (lô GO gửi KCS ngay), KCS chấm lấy mẫu: ghi số
 * không đạt (tổ gỗ làm bù, thủ kho báo lại ở lô mới) / thiếu. Chấm đạt thì mảnh vào kho Gỗ. Dùng chung KcsStagePage (stage GO).
 */

import { TreePine } from 'lucide-react'
import type { StageCfg } from '../../../components/sanxuat/core'
import KcsStagePage from './KcsStagePage'

const CFG: StageCfg = { label: 'Gỗ', done: 'Đã làm', verb: 'làm', itemLabel: 'Mảnh gỗ', unit: 'mảnh', Icon: TreePine }

export default function KcsGoPage() {
  return <KcsStagePage cfg={CFG} stage="GO" />
}
