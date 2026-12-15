'use client'

/**
 * "Sản lượng xưởng" - màn chung của QLSX cho QR tại máy. Công nhân Phôi/Hàn/Sơn quét mã tại máy và tự báo số, KCS tự chấm.
 * 23/11/2026 bỏ hàng đợi xưởng: QLSX không xếp lệnh cho tổ nữa (Hàn / Sơn tự chọn lệnh trên màn quét), sản lượng theo lệnh
 * xem ở "Xem các tổ" (Hướng dẫn cắt, Khung hàn, Mảnh chờ đan). Màn còn: (1) chia máy cắt, (2) báo cáo số đạt / lỗi KCS đã
 * chốt theo ngày / tháng / năm, (3) máy + tem QR, (4) tài khoản công nhân.
 * 24/11/2026: thêm tab "Giao nhận giữa tổ" - chỉ hiện khi BE bật công tắc (GET /stage-handover/board trả enabled).
 */

import { useState } from 'react'
import { useUrlState } from '../../../hooks/useUrlState'
import { BossPageHeader, LinkButton, Segmented, UnderlineTabs } from '../Boss/bossUi'
import QlsxCutAllocation from './QlsxCutAllocation'
import QlsxSetup from './QlsxSetup'
import QlsxStats from './QlsxStats'
import QlsxCutMachineStats from './QlsxCutMachineStats'
import QlsxKcsPhoiStats from './QlsxKcsPhoiStats'
import QlsxHandoverBoard from './QlsxHandoverBoard'
import { HANDOVER_TAB_LABEL } from './handoverBoardModel'
import { useFetch } from '../../../hooks/useFetch'
import { getHandoverBoard } from '../../../services/stage-handover-api'

type Tab = 'cut' | 'stats' | 'machines' | 'workers' | 'handover'

export const FLOOR_TABS: { id: Tab; label: string }[] = [
  { id: 'cut', label: 'Chia máy cắt' },
  { id: 'stats', label: 'Báo cáo' },
  { id: 'machines', label: 'Máy & tem QR' },
  { id: 'workers', label: 'Công nhân' },
]

/** Câu mô tả đầu màn (không còn "hủy lần báo sai" / "xếp lệnh"). */
export const FLOOR_PAGE_NOTE =
  'Người thống kê nhập sản lượng ở mục Nhập sản lượng, KCS chấm theo đợt cả tổ. Bạn chia sắt cho máy cắt, xem báo cáo, quản lý máy và công nhân; sản lượng theo lệnh xem ở Xem các tổ.'
/** Phần chữ của câu mô tả trước chữ "Xem các tổ" (chữ này là liên kết mở trang xem-cac-to). */
export const FLOOR_PAGE_NOTE_HEAD = FLOOR_PAGE_NOTE.slice(0, FLOOR_PAGE_NOTE.indexOf('Xem các tổ'))

type ReportKey = 'kcs' | 'cut' | 'loi'
const REPORT_ITEMS: { key: ReportKey; label: string }[] = [
  { key: 'kcs', label: 'Sản lượng KCS' },
  { key: 'cut', label: 'Năng suất máy cắt' },
  { key: 'loi', label: 'Lỗi KCS Phôi' },
]

/** `initialTab`: link thông báo mở thẳng tab (vd ?p=giao-nhan-giua-to -> 'handover'). */
export default function QlsxFloorPage({ initialTab }: { initialTab?: 'handover' } = {}) {
  const [tab, setTab] = useState<Tab>(initialTab ?? 'cut')
  const [report, setReport] = useState<ReportKey>('kcs')
  const [, setUrlTab] = useUrlState('p')
  // Giao nhận giữa tổ: tắt công tắc / lỗi thì không có tab mới, màn như cũ.
  const { data: handoverBoard, refetch: refetchHandover } = useFetch(() => getHandoverBoard().catch(() => null), [])
  const handoverOn = !!handoverBoard?.enabled
  const tabs: { id: Tab; label: string }[] = handoverOn ? [...FLOOR_TABS, { id: 'handover', label: HANDOVER_TAB_LABEL }] : FLOOR_TABS
  const shownTab: Tab = tab === 'handover' && !handoverOn ? 'cut' : tab
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <BossPageHeader title="Sản lượng xưởng" subtitle={<LinkButton onClick={() => setUrlTab('xem-cac-to')}>Xem các tổ</LinkButton>} />
      {/* Đoạn giải thích dài gập lại (giữ nguyên chữ), khỏi chiếm đầu mọi tab. */}
      <details style={{ marginTop: -8, fontSize: 13, color: 'var(--text2)' }}>
        <summary style={{ cursor: 'pointer', fontWeight: 600 }}>Cách làm</summary>
        <div style={{ paddingTop: 4, lineHeight: 1.5 }}>
          {FLOOR_PAGE_NOTE_HEAD}
        </div>
      </details>

      <UnderlineTabs ariaLabel="Sản lượng xưởng" items={tabs.map((t) => ({ key: t.id, label: t.label, shortLabel: t.id === 'handover' ? 'Giao nhận' : t.id === 'machines' ? 'Máy & tem' : undefined }))} value={shownTab} onChange={setTab} />

      {shownTab === 'cut' && <QlsxCutAllocation />}
      {shownTab === 'stats' && (
        <>
          {/* Mỗi lần xem 1 báo cáo (mỗi báo cáo có bộ lọc kỳ riêng, xếp liền 3 khối dễ nhầm là cùng một kỳ). */}
          <div style={{ marginBottom: 16 }}><Segmented ariaLabel="Chọn báo cáo" items={REPORT_ITEMS} value={report} onChange={setReport} /></div>
          {report === 'kcs' && <QlsxStats />}
          {report === 'cut' && <QlsxCutMachineStats />}
          {report === 'loi' && <QlsxKcsPhoiStats />}
        </>
      )}
      {shownTab === 'machines' && <QlsxSetup section="machines" />}
      {shownTab === 'workers' && <QlsxSetup section="workers" />}
      {shownTab === 'handover' && handoverBoard && <QlsxHandoverBoard list={handoverBoard} refetchList={refetchHandover} />}
    </div>
  )
}
