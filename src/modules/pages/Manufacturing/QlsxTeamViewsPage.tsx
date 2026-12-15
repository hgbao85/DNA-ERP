'use client'

/** QLSX xem các màn của tổ Phôi / Hàn / Sơn (chỉ đọc): Hướng dẫn cắt, Kho phôi, Khung hàn, Mảnh chờ đan. */

import { useState } from 'react'
import HuongDanCatPage from '../Phoi/HuongDanCatPage'
import KhoPhoiPage from '../Phoi/KhoPhoiPage'
import KhungHanPage from '../Han/KhungHanPage'
import ManhChoDanPage from '../Son/ManhChoDanPage'
import { BossPageHeader, UnderlineTabs } from '../Boss/bossUi'

export type TeamViewTab = 'huong-dan-cat' | 'kho-phoi' | 'khung-han' | 'manh-cho-dan'

export const TEAM_VIEW_TABS: { id: TeamViewTab; label: string }[] = [
  { id: 'huong-dan-cat', label: 'Hướng dẫn cắt' },
  { id: 'kho-phoi', label: 'Kho phôi' },
  { id: 'khung-han', label: 'Khung hàn' },
  { id: 'manh-cho-dan', label: 'Mảnh chờ đan' },
]

export default function QlsxTeamViewsPage({ initialSub = 'huong-dan-cat' }: { initialSub?: TeamViewTab }) {
  const [sub, setSub] = useState<TeamViewTab>(initialSub)
  return (
    <div>
      <BossPageHeader title="Xem các tổ" subtitle="Chỉ xem màn của tổ Phôi / Hàn / Sơn" />
      <UnderlineTabs ariaLabel="Xem các tổ" items={TEAM_VIEW_TABS.map(t => ({ key: t.id, label: t.label }))} value={sub} onChange={setSub} />
      {/* Chỉ xem: KhoPhoiPage không bật kiểm kê (canStocktake mặc định false). */}
      {sub === 'huong-dan-cat' && <HuongDanCatPage embedded />}
      {sub === 'kho-phoi' && <KhoPhoiPage embedded />}
      {sub === 'khung-han' && <KhungHanPage embedded />}
      {sub === 'manh-cho-dan' && <ManhChoDanPage embedded />}
    </div>
  )
}
