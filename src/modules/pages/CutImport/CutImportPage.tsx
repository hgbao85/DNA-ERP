'use client'

/**
 * Màn "Nhập bảng cắt" (26/12/2026): thống kê Phôi tải file LENH_CAT… của tool cắt lên, ERP đọc, kiểm với định mức rồi chuyển KHSX tạo lệnh.
 * 3 tab: Nhập mới, Cần nhập lại, Đã nhập. Bảng đang nhập dở: đổi tab / mục menu thì hỏi lại, đóng tab trình duyệt thì trình duyệt hỏi.
 */
import { useEffect, useState } from 'react'
import ConfirmModal from '../../../components/ConfirmModal'
import LoadingState from '../../../components/LoadingState'
import LoadErrorState from '../../../components/LoadErrorState'
import { NOTIFICATION_NAVIGATE_EVENT } from '../../../hooks/useCloseNavOnNotification'
import { useIsCompact } from '../../../hooks/useMediaQuery'
import { useUrlParamValue } from '../../../hooks/useUrlState'
import { useBackGuard } from '../../../hooks/useBackGuard'
import { getCutImportOptions } from '../../../services/cut-import-api'
import { setLeaveGuard } from '../../../utils/leaveGuard'
import { BossPageHeader, UnderlineTabs } from '../Boss/bossUi'
import { useEntryLoad } from '../StatsEntry/useEntryLoad'
import HistoryTab from './HistoryTab'
import NewImportTab from './NewImportTab'
import ReimportTab from './ReimportTab'
import { useCutImportDraft } from './useCutImportDraft'
import { tabFromUrl } from './cutImportModel'

type Tab = 'new' | 'reimport' | 'history'

/** onOpenStock: mở màn tồn kho Phôi của phân hệ đang đứng; tài khoản không có màn đó thì bỏ trống. */
export default function CutImportPage({ onOpenStock }: { onOpenStock?: () => void }) {
  // Tin báo dẫn tới kèm ?tab=can-nhap-lai / da-nhap.
  const urlTab = useUrlParamValue('tab')
  const [tab, setTab] = useState<Tab>(() => tabFromUrl(urlTab) ?? 'new')
  // undefined = đọc lại ?tab= dù đường dẫn không đổi.
  const [seenUrlTab, setSeenUrlTab] = useState<string | null | undefined>(urlTab)
  const options = useEntryLoad('cut-import-options', () => getCutImportOptions())
  const draft = useCutImportDraft(options.data)
  const [leave, setLeave] = useState<(() => void) | null>(null)
  const { dirty, saved } = draft
  const isCompact = useIsCompact()

  // Bấm tin báo khi đang đứng sẵn ở màn này. Đang nhập dở thì hỏi trước, không tự bỏ bảng.
  if (urlTab !== seenUrlTab) {
    setSeenUrlTab(urlTab)
    const next = tabFromUrl(urlTab)
    if (next && next !== tab) {
      if (tab === 'new' && dirty) setLeave(() => () => setTab(next))
      else setTab(next)
    }
  }

  // Tin báo trùng đường dẫn đang mở thì ?tab= không đổi: chờ chuyển trang xong rồi đọc lại.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const reread = () => { clearTimeout(timer); timer = setTimeout(() => setSeenUrlTab(undefined), 300) }
    window.addEventListener(NOTIFICATION_NAVIGATE_EVENT, reread)
    return () => { clearTimeout(timer); window.removeEventListener(NOTIFICATION_NAVIGATE_EVENT, reread) }
  }, [])

  const leaveScreen = useBackGuard(dirty, (goBack) => setLeave(() => goBack))
  useEffect(() => {
    if (!dirty) return
    setLeaveGuard((go) => setLeave(() => () => leaveScreen(go)))
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = '' }
    window.addEventListener('beforeunload', warn)
    return () => { setLeaveGuard(null); window.removeEventListener('beforeunload', warn) }
  }, [dirty, leaveScreen])

  // Lưu xong: mã hàng đã dùng, lệnh cần nhập lại đổi.
  const { reload } = options
  useEffect(() => { if (saved) void reload() }, [saved, reload])
  useEffect(() => { if (urlTab) void reload() }, [urlTab, reload])

  const openTab = (next: Tab) => {
    setTab(next)
    if (next !== 'history') void reload()
  }
  const changeTab = (next: Tab) => {
    if (next === tab) return
    if (tab === 'new' && dirty) { setLeave(() => () => openTab(next)); return }
    // Đã lưu xong thì lần sau vào "Nhập mới" là bảng trống; chưa có file thì giữ mã hàng đang chọn.
    if (tab === 'new' && saved) draft.reset()
    openTab(next)
  }

  const reimports = options.data?.reimports ?? []
  // Không còn xưởng nào nhập từ tool mà vào được đây là để xem / xoá bảng cũ. Đang nhập dở hoặc vừa lưu thì chưa đổi màn.
  const historyOnly = options.data?.workshops.length === 0 && reimports.length === 0 && !dirty && !saved
  const shown: Tab = historyOnly ? 'history' : tab
  return (
    // Cao bằng vùng nội dung để thanh Lưu nằm sát đáy cả khi bảng ngắn. Máy tính: trừ thanh trên (52) và lề của AppShell (24 + 48),
    // không dùng được 100% vì màn Kho bọc thêm 1 khung không có chiều cao.
    <div style={{ maxWidth: 1300, margin: '0 auto', display: 'flex', flexDirection: 'column', minHeight: isCompact ? '100%' : 'calc(100vh - 124px)' }}>
      <BossPageHeader title="Nhập bảng cắt"
        subtitle={historyOnly ? 'Xưởng đang để ERP tự tính cắt nên không nhập bảng mới. Bảng đã nhập trước đó xem và xoá ở đây.'
          : isCompact && draft.files.length > 0 ? undefined : 'Tải file lệnh cắt của tool lên, ERP so với định mức rồi chuyển KHSX tạo lệnh.'} />
      <UnderlineTabs<Tab>
        items={[
          ...(historyOnly ? [] : [
            { key: 'new' as const, label: 'Nhập mới' },
            { key: 'reimport' as const, label: 'Cần nhập lại', ...(reimports.length ? { badge: reimports.length } : null) },
          ]),
          { key: 'history', label: 'Đã nhập' },
        ]}
        value={shown}
        onChange={changeTab}
      />

      {shown === 'history' ? <HistoryTab />
        : options.error ? <LoadErrorState error={options.error} onRetry={() => void options.reload()} />
          : !options.data ? <LoadingState />
            : tab === 'reimport' ? <ReimportTab rows={reimports} onPick={(row) => { draft.reset(row); setTab('new') }} />
              : <NewImportTab draft={draft} options={options.data} onOpenStock={onOpenStock} onHistory={() => changeTab('history')}
                  onStopReimport={() => {
                    const stop = () => { draft.reset(); openTab('reimport') }
                    if (dirty) setLeave(() => stop)
                    else stop()
                  }} />}

      <ConfirmModal open={!!leave} danger title="Bỏ bảng đang nhập?" confirmLabel="Bỏ và rời đi" cancelLabel="Ở lại nhập tiếp"
        message="Bảng cắt này chưa lưu. Rời đi thì file và các số đã sửa sẽ mất."
        onConfirm={() => { const go = leave; setLeave(null); draft.reset(); go?.() }}
        onCancel={() => setLeave(null)} />
    </div>
  )
}
