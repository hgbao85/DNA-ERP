'use client'

/** Tab "Nhập mới" (mẫu B): thả file -> ERP tìm mã hàng -> dải đầu, loại sắt bên trái, bảng số bên phải, chân màn dính đáy. */
import { useEffect, useState } from 'react'
import { CheckCircle2 } from 'lucide-react'
import Button from '../../../components/ui/Button'
import ConfirmModal from '../../../components/ConfirmModal'
import LoadingState from '../../../components/LoadingState'
import { useIsCompact, useIsMobile } from '../../../hooks/useMediaQuery'
import { fmtNum } from '../../../utils/numberFormat'
import type { CutImportOptions, CutImportPreview } from '../../../services/cut-import-api'
import {
  choosable, dayText, extraConfirmText, extraSegments, handCutTotal, groupSelection, MACHINE_NAME, nextErrorPlace, nothingReadable, onlyMachine, pct, resolveSteel, savedLines, selectionText, setMaterialChoice, specKey, splitIssues, steelEntries, stockOnlySteels, warningTitle, wrongItem,
  type SplitIssues,
} from './cutImportModel'
import { DropZone, FileList } from './DropZone'
import ItemPicker from './ItemPicker'
import SteelList from './SteelList'
import StockSteelPanel from './StockSteelPanel'
import CutTable from './CutTable'
import type { CutImportDraft } from './useCutImportDraft'
import { linkBtn, Messages, num, openBorder, panel } from './ui'

const TOP_ID = 'cut-import-errors'
const DETAIL_ID = 'cut-import-detail'
const PICKER_ID = 'cut-import-picker'
const FILES_ID = 'cut-import-files'
const SUGGEST_ID = 'cut-import-suggest'
const scrollTo = (id: string) => { setTimeout(() => document.getElementById(id)?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 0) }

export default function NewImportTab({ draft, options, onStopReimport, onHistory, onOpenStock }: {
  draft: CutImportDraft
  options: CutImportOptions
  onStopReimport: () => void
  onHistory: () => void
  onOpenStock?: () => void
}) {
  const isMobile = useIsMobile()
  const isCompact = useIsCompact()
  const [pickerWanted, setPickerWanted] = useState(false)
  const [filesWanted, setFilesWanted] = useState(false)
  const [askExtra, setAskExtra] = useState(false)

  // Thả hụt ra ngoài ô thì trình duyệt mở file, mất cả bảng đang nhập.
  useEffect(() => {
    const stop = (e: DragEvent) => e.preventDefault()
    window.addEventListener('dragover', stop)
    window.addEventListener('drop', stop)
    return () => { window.removeEventListener('dragover', stop); window.removeEventListener('drop', stop) }
  }, [])

  const { reimport, files, items, data, saved } = draft

  if (saved) {
    return (
      <div role="status" style={{ ...panel, padding: '28px 20px', display: 'flex', flexDirection: 'column', gap: 12, alignItems: 'flex-start' }}>
        <h2 style={{ margin: 0, fontSize: 18, display: 'flex', gap: 10, alignItems: 'center' }}>
          <CheckCircle2 size={24} style={{ color: 'var(--green)', flexShrink: 0 }} />Đã lưu bảng cắt
        </h2>
        <div style={{ overflowWrap: 'anywhere' }}>{saved.title}</div>
        <Messages items={savedLines(saved)} />
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 4 }}>
          <Button variant="primary" size="lg" onClick={() => { setPickerWanted(false); setFilesWanted(false); draft.reset() }}>Nhập bảng khác</Button>
          <Button size="lg" onClick={onHistory}>Xem bảng đã nhập</Button>
        </div>
      </div>
    )
  }

  const hasItems = !!reimport || Object.keys(items).length > 0
  const hasFiles = files.length > 0
  const shop = options.workshops.find((w) => w.id === draft.workshopId)?.name ?? reimport?.workshopName ?? null
  // Nhiều nhóm khớp (cùng mã ở 2 đơn...): cho bấm chọn 1 nhóm.
  const suggestions = !reimport && !hasItems && draft.match
    ? draft.match.groups.map((g) => ({ by: g.by, items: groupSelection(g, options.items) })).filter((g) => g.items)
    : []
  // Chọn nhầm file: chỉ hiện khối file, chưa hỏi mã hàng.
  const nothing = !hasItems && !draft.matching && nothingReadable(draft.summaries)
  const pickerOpen = !reimport && (pickerWanted
    || (!draft.matching && hasFiles && !nothing && !suggestions.length && (!hasItems || !draft.workshopId)))
  const fileProblem = draft.summaries.some((s) => s.unreadable || s.sheets.some((x) => x.status === 'SHEET_BAD' || x.status === 'WELD_JOIN'))
  const filesForced = fileProblem && !data
  const filesOpen = hasFiles && (filesWanted || filesForced)

  const split: SplitIssues | null = data ? splitIssues(data) : null
  const entries = data && split ? steelEntries(data, split) : []
  const selected = resolveSteel(entries, draft.steel)
  const itemText = reimport
    ? reimport.items.map((i) => `${i.skuName ?? i.skuCode} ${fmtNum(i.quantity)} bộ`).join(' + ')
    : selectionText(items, options.items)

  // Nhầm mã hàng mà ERP đã tìm ra mã khớp với file: cho đổi luôn.
  const foundGroup = !reimport && draft.match && draft.match.autoPick !== null ? draft.match.groups[draft.match.autoPick] : null
  const foundItems = foundGroup ? groupSelection(foundGroup, options.items) : null

  // Quên file của máy kia là chỗ hay sót nhất: đang thiếu đoạn mà mới có file 1 loại máy thì nhắc.
  const single = onlyMachine(draft.summaries)
  const askOtherFile = !!data && !filesOpen && single !== null && data.segments.some((s) => s.status === 'SHORT' && !s.canCutByHand)

  const openPicker = () => { setPickerWanted(true); scrollTo(PICKER_ID) }
  const goToPick = () => (suggestions.length && !pickerOpen ? scrollTo(SUGGEST_ID) : openPicker())
  const addFiles = (list: File[]) => { setPickerWanted(false); setFilesWanted(false); void draft.addFiles(list) }
  const openFiles = () => { setFilesWanted(true); scrollTo(FILES_ID) }
  const rechooseItems = () => { draft.pickItems({}); openPicker() }

  // Thừa đoạn vẫn lưu được, nhưng thường là gõ nhầm số cây: hỏi lại 1 lần.
  const save = () => { if (data && extraSegments(data) > 0) setAskExtra(true); else void draft.save() }

  const goToError = () => {
    if (!split) return
    const place = nextErrorPlace(entries, split, selected)
    if (place) { draft.setSteel(place); scrollTo(DETAIL_ID) }
    else scrollTo(TOP_ID)
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14, flex: 1 }}>
      {(hasFiles || hasItems) && (
        <Header draft={draft} data={data} isCompact={isCompact} isMobile={isMobile}
          itemLabel={reimport ? `Nhập lại cho lệnh ${reimport.code}` : 'Hàng cần cắt'}
          itemText={itemText || (draft.matching ? 'Đang tìm…' : 'Chưa chọn')}
          shop={shop}
          itemAction={reimport ? { label: 'Thôi nhập lại', run: onStopReimport }
            : hasItems ? { label: pickerOpen ? 'Xong' : 'Đổi', run: () => setPickerWanted(!pickerOpen) } : null}
          fileAction={hasFiles && !filesForced ? { label: filesOpen ? 'Xong' : 'Đổi', run: () => setFilesWanted(!filesOpen) } : null}
        />
      )}

      {draft.fileErrors.length > 0 && (
        <div role="alert" style={{ padding: '10px 14px', borderRadius: 10, background: 'var(--red-bg)', color: 'var(--red)', fontSize: 13, border: '1px solid var(--red)' }}>
          <Messages items={draft.fileErrors} />
        </div>
      )}

      {suggestions.length > 0 && (
        <div id={SUGGEST_ID} style={{ ...panel, padding: 14 }}>
          <div style={{ fontWeight: 650, fontSize: 14, marginBottom: 8 }}>
            {suggestions.length > 1 ? `Có ${suggestions.length} hàng đang chờ khớp với file, chọn 1` : 'File khớp với mã hàng này'}
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px 16px' }}>
            {suggestions.map((g, i) => (
              <Button key={i} size="lg" style={{ whiteSpace: 'normal', textAlign: 'left', height: 'auto', padding: '8px 14px' }}
                onClick={() => { draft.autoSelect(g.items!, g.by); setPickerWanted(false) }}>
                <span>
                  <span style={{ display: 'block', fontWeight: 600 }}>{selectionText(g.items!, options.items)}</span>
                  <span style={{ display: 'block', fontSize: 12, fontWeight: 400, color: 'var(--text2)' }}>{orderText(g.items!, options)}</span>
                </span>
              </Button>
            ))}
            {!pickerOpen && <button type="button" style={linkBtn} onClick={openPicker}>Chọn mã khác</button>}
          </div>
        </div>
      )}

      {(pickerOpen || filesOpen) && (
        <>
          {pickerOpen && (
            <section id={PICKER_ID} style={{ ...panel, padding: 14 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 10 }}>
                <div>
                  <h2 style={{ margin: 0, fontSize: 15 }}>Hàng cần cắt</h2>
                  {hasFiles && !hasItems && !draft.matching && suggestions.length === 0 && (
                    <div style={{ fontSize: 13, color: 'var(--text2)' }}>
                      ERP chưa tìm ra mã hàng khớp với file. Chọn mã hàng ở dưới{single ? ', hoặc thêm file của máy kia' : ''}.
                    </div>
                  )}
                </div>
                {hasItems && draft.workshopId && <Button onClick={() => setPickerWanted(false)}>Xong</Button>}
              </div>
              <ItemPicker options={options} selected={items} onChange={(next) => { setPickerWanted(true); draft.pickItems(next) }}
                workshopId={draft.workshopId} onWorkshop={(id) => { setPickerWanted(true); draft.setWorkshopPick(id) }} />
            </section>
          )}
          {filesOpen && (
            <section id={FILES_ID} style={{ ...panel, padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
              <h2 style={{ margin: 0, fontSize: 15 }}>File lệnh cắt</h2>
              <FileList files={files} summaries={draft.summaries} onRemove={draft.removeFile} />
              <DropZone compact reading={draft.reading} onFiles={addFiles} />
            </section>
          )}
        </>
      )}

      {!hasFiles && (
        <>
          <section style={{ ...panel, padding: 16 }}>
            <DropZone reading={draft.reading} onFiles={addFiles}
              hint={`MC Laser và MC Tự động là 2 file riêng, tải cả hai.${hasItems ? '' : ' ERP đếm đoạn trong file rồi tự tìm mã hàng.'}`} />
          </section>
          {!hasItems && !pickerOpen && (
            <div style={{ textAlign: 'center' }}><button type="button" style={linkBtn} onClick={openPicker}>Chọn mã hàng trước</button></div>
          )}
          <p style={{ margin: 0, textAlign: 'center', fontSize: 13, color: 'var(--text2)' }}>
            Đoạn dư, cây lẻ còn trong kho Phôi thì trừ trước khi chạy tool.
            {onOpenStock && <> <button type="button" style={linkBtn} onClick={onOpenStock}>Xem kho Phôi</button></>}
          </p>
        </>
      )}

      {hasFiles && draft.matching && !hasItems && <LoadingState label="Đang tìm mã hàng khớp với file…" />}

      {draft.error && (
        <div role="alert" style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', padding: '10px 14px', borderRadius: 10, background: 'var(--red-bg)', color: 'var(--red)', fontSize: 13, border: '1px solid var(--red)' }}>
          <span style={{ flex: '1 1 240px', minWidth: 0, overflowWrap: 'anywhere' }}>{draft.error}</span>
          <Button onClick={draft.retryPreview}>Thử lại</Button>
        </div>
      )}

      {draft.pending && !data && <LoadingState label="Đang kiểm bảng cắt…" />}

      {data && split && (
        <div aria-busy={draft.pending} style={{ display: 'flex', flexDirection: 'column', gap: 14, opacity: draft.fresh ? 1 : 0.55, transition: 'opacity .15s' }}>
          {split.general.length > 0 && (
            <div id={TOP_ID} style={{ ...panel, overflow: 'hidden', borderColor: 'var(--red)' }}>
              <div style={{ padding: '9px 14px', fontWeight: 650, fontSize: 13, background: 'var(--red-bg)', color: 'var(--red)' }}>Xử lý xong mới lưu được</div>
              {split.general.map((b, i) => (
                <div key={i} style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '8px 14px', padding: '10px 14px', borderTop: '1px solid var(--border)', fontSize: 13 }}>
                  <span style={{ flex: '1 1 260px', minWidth: 0, overflowWrap: 'anywhere' }}>{b.message}</span>
                  {b.code === 'WRONG_ITEM' && foundItems && (
                    <Button size="lg" style={{ whiteSpace: 'normal' }} onClick={() => { draft.autoSelect(foundItems, foundGroup!.by); setPickerWanted(false) }}>
                      Đổi sang {selectionText(foundItems, options.items)}
                    </Button>
                  )}
                  {b.code === 'WRONG_ITEM' && !reimport && <Button size="lg" onClick={rechooseItems}>Chọn lại mã hàng</Button>}
                  {b.fileKey && files.some((f) => f.key === b.fileKey) && <Button size="lg" onClick={() => draft.removeFile(b.fileKey!)}>Bỏ file này</Button>}
                </div>
              ))}
            </div>
          )}
          {split.generalWarnings.length > 0 && (
            <div style={{ ...panel, padding: '10px 14px', fontSize: 13, color: 'var(--text2)' }}>
              <b style={{ display: 'block', fontWeight: 650 }}>{warningTitle(data.canSave)}</b>
              <Messages items={split.generalWarnings.map((w) => w.message)} />
            </div>
          )}
          {askOtherFile && !wrongItem(data) && (
            <div style={{ ...panel, display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '8px 14px', padding: '10px 14px', fontSize: 13 }}>
              <span style={{ flex: '1 1 260px', minWidth: 0 }}>
                Mới có file của {MACHINE_NAME[single!]} nên đang thiếu đoạn. Đơn này còn file của máy khác thì thêm vào.
              </span>
              <Button size="lg" onClick={openFiles}>Thêm file</Button>
            </div>
          )}
          {!wrongItem(data) && entries.length > 0 && (
            <div style={{ ...panel, display: 'grid', gridTemplateColumns: isMobile ? 'minmax(0, 1fr)' : '216px minmax(0, 1fr)', overflow: 'hidden' }}>
              <SteelList entries={entries} selected={selected} onSelect={draft.setSteel} isMobile={isMobile} />
              <div id={DETAIL_ID} style={{ minWidth: 0 }}>
                <SteelDetail draft={draft} data={data} split={split} selected={selected} isMobile={isMobile} isCompact={isCompact} />
              </div>
            </div>
          )}
        </div>
      )}

      {(hasFiles || draft.saveError) && (
        <Footer draft={draft} data={data} hasItems={hasItems} nothing={nothing} isMobile={isMobile} isCompact={isCompact}
          onPick={goToPick} onGoToError={goToError} onSave={save} />
      )}
      <ConfirmModal open={askExtra && !!data} title="Bảng đang thừa đoạn, vẫn lưu?" confirmLabel="Vẫn lưu" cancelLabel="Xem lại"
        message={data ? extraConfirmText(data) : ''}
        onConfirm={() => { setAskExtra(false); void draft.save() }} onCancel={() => setAskExtra(false)} />
    </div>
  )
}

function orderText(selected: Record<string, number>, options: CutImportOptions): string {
  const items = options.items.filter((i) => selected[i.productionInvoiceItemId] !== undefined)
  const list = (values: (string | null)[]) => [...new Set(values.filter(Boolean))].join(', ')
  const orders = list(items.map((i) => i.orderCode))
  const days = list(items.map((i) => dayText(i.steelNeedDate)))
  return [orders && `Đơn ${orders}`, days && `Cần sắt ${days}`].filter(Boolean).join(' · ')
}

type HeaderAction = { label: string; run: () => void } | null

function Header({ draft, data, isCompact, isMobile, itemLabel, itemText, shop, itemAction, fileAction }: {
  draft: CutImportDraft; data: CutImportPreview | null; isCompact: boolean; isMobile: boolean
  itemLabel: string; itemText: string; shop: string | null; itemAction: HeaderAction; fileAction: HeaderAction
}) {
  const s = data && !wrongItem(data) && data.lines.length > 0 ? data.summary : null
  const unresolved = data ? choosable(data).map((u) => u.specText) : []
  const sheets = draft.summaries.reduce((t, f) => t + f.sheets.filter((x) => x.status === 'OK').length, 0)
  const found = draft.pickedBy === 'SEGMENTS' ? 'ERP tìm theo số đoạn trong file' : draft.pickedBy === 'NAME' ? 'ERP tìm theo tên trong file' : ''
  const cell: React.CSSProperties = { padding: isMobile ? '9px 10px' : '12px 16px', minWidth: 0, background: 'var(--surface)', overflowWrap: 'anywhere' }
  const small: React.CSSProperties = { display: 'block', fontSize: 12, color: 'var(--text2)', lineHeight: 1.45 }
  const big: React.CSSProperties = { ...num, display: 'block', fontSize: isMobile ? 16 : 18, lineHeight: 1.35, fontWeight: 650 }
  const action = (a: HeaderAction) => a && <button type="button" style={{ ...linkBtn, flexShrink: 0 }} onClick={a.run}>{a.label}</button>
  const head = (label: string, a: HeaderAction) => (
    <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}><span style={small}>{label}</span>{action(a)}</div>
  )
  return (
    <div style={{
      ...panel, overflow: 'hidden', display: 'grid', gap: 1, background: 'var(--border)',
      gridTemplateColumns: isMobile ? 'repeat(3, minmax(0, 1fr))' : isCompact ? 'minmax(0, 1fr) minmax(0, 1fr)' : 'minmax(0, 1.9fr) minmax(0, 1.1fr) minmax(0, .9fr) minmax(0, .9fr)',
    }}>
      <div style={{ ...cell, ...(isMobile ? { gridColumn: '1 / -1' } : null) }}>
        {head(itemLabel, itemAction)}
        <b style={big}>{itemText}</b>
        <span style={small}>{[shop ?? 'Chưa chọn xưởng', found].filter(Boolean).join(' · ')}</span>
      </div>
      <div style={cell}>
        {head(isMobile ? 'File' : 'File lệnh cắt', fileAction)}
        <b style={big}>{draft.files.length ? `${draft.files.length} file` : 'Chưa có'}</b>
        {sheets > 0 && <span style={small}>{sheets} bảng cắt</span>}
      </div>
      <div style={cell}>
        <span style={small}>{isMobile ? 'Số cây' : 'Tổng số cây'}</span>
        <b style={big}>{s ? fmtNum(s.bars) : '–'}</b>
        {s && unresolved.length > 0 && <span style={small}>Chưa tính {unresolved.join(', ')}</span>}
      </div>
      <div style={cell}>
        <span style={small}>Hao hụt</span>
        <b style={big}>{s && !s.hasBadPattern ? pct(s.wastePct) : '–'}</b>
        {s?.hasBadPattern && <span style={small}>Có kiểu không vừa cây</span>}
      </div>
    </div>
  )
}

function SteelDetail({ draft, data, split, selected, isMobile, isCompact }: {
  draft: CutImportDraft; data: CutImportPreview; split: SplitIssues; selected: string | null; isMobile: boolean; isCompact: boolean
}) {
  const unresolved = choosable(data).find((u) => specKey(u.specText) === selected)
  if (unresolved) {
    const messages = [...(split.bySteel[selected!] ?? []), ...(split.warningsBySteel[selected!] ?? [])].map((b) => b.message)
    return (
      <div style={{ padding: '24px 16px', display: 'flex', flexDirection: 'column', gap: 10 }}>
        <b style={{ fontSize: 16 }}>{unresolved.specText} trong file là loại nào?</b>
        {messages.length > 0 && <div style={{ fontSize: 13, color: 'var(--text2)' }}><Messages items={messages} /></div>}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {unresolved.candidates.map((c) => (
            <Button key={c.materialId} size="lg" style={{ whiteSpace: 'normal' }}
              onClick={() => { draft.setEdits(setMaterialChoice(draft.edits, unresolved.specText, c.materialId)); draft.setSteel(c.materialId) }}>
              {c.label}
            </Button>
          ))}
        </div>
      </div>
    )
  }
  const stockOnly = stockOnlySteels(data).find((s) => s.materialId === selected)
  if (stockOnly) return <StockSteelPanel steel={stockOnly} edits={draft.edits} onEdit={draft.setEdits} />
  const line = data.lines.find((l) => l.materialId === selected)
  if (!line) return null
  return (
    <CutTable key={line.materialId} line={line} segments={data.segments} isMobile={isMobile} notesBelow={isCompact}
      blocks={split.bySteel[line.materialId] ?? []} warnings={split.warningsBySteel[line.materialId] ?? []} canSave={data.canSave}
      edits={draft.edits} onEdit={draft.setEdits}
      onRechoose={(specText) => { draft.setEdits(setMaterialChoice(draft.edits, specText, null)); draft.setSteel(specKey(specText)) }} />
  )
}

function Footer({ draft, data, hasItems, nothing, isMobile, isCompact, onPick, onGoToError, onSave }: {
  draft: CutImportDraft; data: CutImportPreview | null; hasItems: boolean; nothing: boolean; isMobile: boolean; isCompact: boolean
  onPick: () => void; onGoToError: () => void; onSave: () => void
}) {
  // Lề của khung AppShell: thanh dính sát đáy và tràn hết bề ngang vùng nội dung.
  const [padX, padBottom] = isMobile ? [14, 32] : isCompact ? [24, 40] : [32, 48]
  const s = data?.summary
  let text: React.ReactNode = 'Đang tính…'
  let button: React.ReactNode = <Button variant="primary" size="lg" disabled>Lưu bảng cắt</Button>
  if (nothing) {
    text = 'Chưa có file lệnh cắt nào đọc được'
    button = null
  } else if (!hasItems) {
    text = 'Chưa chọn mã hàng'
    button = <Button size="lg" onClick={onPick}>Chọn mã hàng</Button>
  } else if (!draft.workshopId) {
    text = 'Chưa chọn xưởng'
    button = <Button size="lg" onClick={onPick}>Chọn xưởng</Button>
  } else if (draft.error) {
    text = 'Chưa kiểm được bảng cắt'
  } else if (draft.fresh && data && s) {
    if (data.canSave) {
      const extra = extraSegments(data)
      const byHand = handCutTotal(data.segments)
      text = <><b style={{ color: 'var(--text)' }}>{fmtNum(s.bars)} cây</b> · hao hụt <b style={{ color: 'var(--text)' }}>{pct(s.wastePct)}</b> · {extra > 0 ? <b style={{ color: 'var(--amber)' }}>thừa {fmtNum(extra)} đoạn</b> : 'đủ đoạn'}{byHand > 0 && `, cắt tay ${fmtNum(byHand)} đoạn`}</>
      button = <Button variant="primary" size="lg" disabled={draft.saving} style={draft.saving ? undefined : openBorder} onClick={onSave}>{draft.saving ? 'Đang lưu…' : 'Lưu bảng cắt'}</Button>
    } else if (data.blocks.length) {
      text = <>Còn <b style={{ color: 'var(--text)' }}>{data.blocks.length} chỗ</b> phải xử lý</>
      button = <Button variant="danger" size="lg" onClick={onGoToError}>Xem chỗ phải xử lý</Button>
    } else {
      text = 'Chưa có dòng sắt nào để lưu'
    }
  }
  return (
    <div style={{
      position: 'sticky', bottom: -padBottom, zIndex: 5, margin: `auto -${padX}px -${padBottom}px`, padding: `10px ${padX}px`,
      background: 'var(--surface)', borderTop: '1px solid var(--border)',
    }}>
      {draft.saveError && <div role="alert" style={{ color: 'var(--red)', fontSize: 13, fontWeight: 600, marginBottom: 8, overflowWrap: 'anywhere' }}>{draft.saveError}</div>}
      <div style={{ display: 'flex', gap: isMobile ? 8 : 16, justifyContent: 'space-between', ...(isMobile ? { flexDirection: 'column', alignItems: 'stretch' } : { alignItems: 'center' }) }}>
        <div style={{ ...num, fontSize: 13, color: 'var(--text2)', minWidth: 0 }}>{text}</div>
        {button}
      </div>
    </div>
  )
}
