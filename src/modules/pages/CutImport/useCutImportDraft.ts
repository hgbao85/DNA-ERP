'use client'

/**
 * Bảng cắt đang nhập: file, mã hàng, chỗ sửa, bản xem trước và lần lưu. Sống ở trang, không ở tab.
 * Mỗi đổi nội dung gọi lại `previewCutImport`; trả lời về sai thứ tự thì bỏ (đếm lượt).
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  CUT_IMPORT_MAX_FILES, CUT_IMPORT_MAX_SHEETS, matchCutImport, previewCutImport, saveCutImport,
  type CutFileSummary, type CutImportEdits, type CutImportFileInput, type CutImportHistoryStatus, type CutImportMatch, type CutImportOptions, type CutImportPreview,
  type CutImportPreviewInput, type CutImportReimport,
} from '../../../services/cut-import-api'
import { ApiError } from '../../../services/core/apiError'
import { newUuid } from '../../../services/core/uuid'
import { useRetrySafeKey } from '../../../hooks/useRetrySafeKey'
import { errMsg } from '../../../utils/errors'
import { fmtNum } from '../../../utils/numberFormat'
import { readCutWorkbook } from './cutFileReader'
import { buildPreviewInput, dropFileEdits, groupSelection, resolveSteel, selectionText, splitIssues, steelEntries } from './cutImportModel'
import { CUT_IMPORT_CHANGED } from './useCutImportStatus'

/** Cách chọn mã: ERP tự tìm (theo số đoạn / tên) hay người nhập tick. */
export type PickedBy = 'SEGMENTS' | 'NAME' | 'USER' | null

export interface SavedCut {
  title: string
  bars: number
  wastePct: number
  reimportCode: string | null
  status: CutImportHistoryStatus
}

export function useCutImportDraft(options: CutImportOptions | null) {
  const [files, setFiles] = useState<CutImportFileInput[]>([])
  const [fileErrors, setFileErrors] = useState<string[]>([])
  const [reading, setReading] = useState(false)
  const [picked, setPicked] = useState<{ items: Record<string, number>; by: PickedBy }>({ items: {}, by: null })
  const [match, setMatch] = useState<CutImportMatch | null>(null)
  const [matching, setMatching] = useState(false)
  const [workshopPick, setWorkshopPick] = useState<string | null>(null)
  const [reimport, setReimport] = useState<CutImportReimport | null>(null)
  const [edits, setEdits] = useState<CutImportEdits>({})
  const [steel, setSteel] = useState<string | null>(null)
  const [preview, setPreview] = useState<{ input: CutImportPreviewInput; data: CutImportPreview } | null>(null)
  const [previewError, setPreviewError] = useState<{ input: CutImportPreviewInput; message: string } | null>(null)
  const [tick, setTick] = useState(0)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<{ input: CutImportPreviewInput; message: string } | null>(null)
  const [saved, setSaved] = useState<SavedCut | null>(null)

  const filesRef = useRef<CutImportFileInput[]>([])
  const pickedRef = useRef(picked)
  useEffect(() => { pickedRef.current = picked })
  const optionsRef = useRef(options)
  useEffect(() => { optionsRef.current = options })
  const hadPreview = useRef(false)
  const previewSeq = useRef(0)
  const matchSeq = useRef(0)
  // Đổi số mỗi lần làm mới: việc đọc file còn dở của bản trước thì bỏ.
  const generation = useRef(0)
  const retry = useRetrySafeKey()

  const workshops = options?.workshops ?? []
  const workshopId = reimport?.workshopId ?? workshopPick ?? (workshops.length === 1 ? workshops[0].id : null)

  const input = useMemo(
    () => buildPreviewInput({ selected: picked.items, reimport, workshopId, files, edits }),
    [picked.items, reimport, workshopId, files, edits],
  )

  useEffect(() => {
    const seq = ++previewSeq.current
    if (!input) return
    const timer = setTimeout(() => {
      previewCutImport(input).then(
        (data) => {
          if (seq !== previewSeq.current) return
          hadPreview.current = true
          setPreview({ input, data })
          setPreviewError(null)
          setSteel((cur) => resolveSteel(steelEntries(data, splitIssues(data)), cur))
        },
        (e: unknown) => { if (seq === previewSeq.current) setPreviewError({ input, message: errMsg(e, 'Không kiểm được bảng cắt') }) },
      )
    }, hadPreview.current ? 400 : 0)
    return () => clearTimeout(timer)
  }, [input, tick])

  const data = input && preview ? preview.data : null
  const error = input && previewError?.input === input ? previewError.message : null
  const fresh = !!input && preview?.input === input && !error
  const pending = !!input && !fresh && !error

  /** Số đoạn cắt tay khai cho mã đang chọn: đổi mã thì khai lại, đổi số bộ thì giữ (thiếu thêm vẫn báo đỏ). */
  const dropHandCuts = (items: Record<string, number>) => {
    const ids = (m: Record<string, number>) => Object.keys(m).sort().join()
    if (ids(items) !== ids(pickedRef.current.items)) setEdits((e) => (e.manualCut ? { ...e, manualCut: undefined } : e))
  }

  const retryPreview = () => { setPreviewError(null); setTick((t) => t + 1) }

  /** ERP tìm mã theo file; mã người nhập đã tự chọn thì giữ. */
  const runMatch = (next: CutImportFileInput[]) => {
    const seq = ++matchSeq.current
    if (!next.length || reimport) {
      setMatch(null)
      setMatching(false)
      setPicked((cur) => (cur.by === 'USER' || reimport ? cur : { items: {}, by: null }))
      return
    }
    setMatching(true)
    matchCutImport(next).then(
      (result) => {
        if (seq !== matchSeq.current) return
        setMatch(result)
        setMatching(false)
        if (pickedRef.current.by === 'USER') return
        const group = result.autoPick === null ? null : result.groups[result.autoPick]
        const items = group ? groupSelection(group, optionsRef.current?.items ?? []) : null
        dropHandCuts(items ?? {})
        setPicked((cur) => (cur.by === 'USER' ? cur : items ? { items, by: group!.by } : { items: {}, by: null }))
      },
      // Tìm lỗi thì người nhập tự chọn, không chặn.
      () => { if (seq === matchSeq.current) { setMatch(null); setMatching(false) } },
    )
  }

  const changeFiles = (next: CutImportFileInput[]) => {
    filesRef.current = next
    setFiles(next)
    runMatch(next)
  }

  const addFiles = async (list: File[]) => {
    if (!list.length) return
    const gen = generation.current
    setReading(true)
    const errors: string[] = []
    const read: CutImportFileInput[] = []
    let XLSX: typeof import('xlsx') | null = null
    try { XLSX = await import('xlsx') } catch { errors.push('Không tải được bộ đọc file Excel. Kiểm tra mạng rồi chọn file lại.') }
    for (const file of XLSX ? list : []) {
      if (!/\.xlsx?$/i.test(file.name)) { errors.push(`${file.name}: chỉ nhận file Excel (.xlsx, .xls).`); continue }
      try {
        const sheets = readCutWorkbook(XLSX!, await file.arrayBuffer(), file.name)
        read.push({ key: newUuid(), fileName: file.name, sheets })
      } catch (e) {
        errors.push(errMsg(e, `${file.name}: không mở được file.`))
      }
    }
    if (gen !== generation.current) return
    // Đếm sau khi đọc xong: trong lúc đọc người nhập có thể đã thêm / bỏ file khác.
    const next = [...filesRef.current]
    let sheetCount = next.reduce((t, f) => t + f.sheets.length, 0)
    for (const f of read) {
      if (next.length >= CUT_IMPORT_MAX_FILES) errors.push(`${f.fileName}: mỗi lần tối đa ${CUT_IMPORT_MAX_FILES} file.`)
      else if (sheetCount + f.sheets.length > CUT_IMPORT_MAX_SHEETS) errors.push(`${f.fileName}: tổng số sheet vượt ${CUT_IMPORT_MAX_SHEETS}.`)
      else { next.push(f); sheetCount += f.sheets.length }
    }
    setReading(false)
    setFileErrors(errors)
    if (next.length !== filesRef.current.length) changeFiles(next)
  }

  const removeFile = (key: string) => {
    setFileErrors([])
    setEdits((e) => dropFileEdits(e, key))
    changeFiles(filesRef.current.filter((f) => f.key !== key))
  }

  /** Người nhập tự tick / đổi số bộ. Bỏ tick hết thì ERP được tìm lại ở lần đổi file sau. */
  const pickItems = (items: Record<string, number>) => {
    dropHandCuts(items)
    setPicked({ items, by: Object.keys(items).length ? 'USER' : null })
  }

  const reset = (nextReimport: CutImportReimport | null = null) => {
    generation.current++
    matchSeq.current++
    previewSeq.current++
    hadPreview.current = false
    filesRef.current = []
    retry.settle()
    setFiles([]); setFileErrors([]); setReading(false); setPicked({ items: {}, by: null }); setMatch(null); setMatching(false)
    setWorkshopPick(null); setReimport(nextReimport); setEdits({}); setSteel(null); setPreview(null); setPreviewError(null)
    setSaving(false); setSaveError(null); setSaved(null)
  }

  const save = async () => {
    if (!input || !fresh || !preview?.data.canSave || saving) return
    const body = { ...input, checkHash: preview.data.checkHash }
    const key = retry.take(body)
    setSaving(true)
    setSaveError(null)
    try {
      const res = await saveCutImport(body, key)
      retry.settle()
      const shop = workshops.find((w) => w.id === workshopId)?.name ?? reimport?.workshopName ?? ''
      const what = reimport
        ? reimport.items.map((i) => `${i.skuName ?? i.skuCode} ${fmtNum(i.quantity)} bộ`).join(' + ')
        : selectionText(picked.items, options?.items ?? [])
      const s = preview.data.summary
      setSaved({ title: `${shop} · ${what}`, bars: s.bars, wastePct: s.wastePct, reimportCode: reimport?.code ?? null, status: res.status })
      window.dispatchEvent(new Event(CUT_IMPORT_CHANGED))
    } catch (e) {
      retry.settle(e)
      setSaveError({ input, message: errMsg(e, 'Không lưu được bảng cắt') })
      // 409: định mức / tồn kho vừa đổi - xem trước lại, giữ nguyên chỗ đã sửa.
      if (e instanceof ApiError && e.statusCode === 409) {
        // Đánh dấu bản đang hiện là cũ (mờ đi, khoá nút Lưu) tới khi bản mới về.
        setPreview((p) => p && { ...p, input: { ...p.input } })
        setTick((t) => t + 1)
        // Lệnh vừa xuất sắt thì hết phải nhập lại: tải lại số đỏ.
        if (reimport) window.dispatchEvent(new Event(CUT_IMPORT_CHANGED))
      }
    } finally {
      setSaving(false)
    }
  }

  const summaries: CutFileSummary[] = data?.files ?? match?.files ?? []

  return {
    files, fileErrors, reading, summaries, addFiles, removeFile,
    items: picked.items, pickedBy: picked.by, pickItems,
    autoSelect: (items: Record<string, number>, by: PickedBy) => { dropHandCuts(items); setPicked({ items, by }) },
    match, matching,
    workshopId, setWorkshopPick, reimport,
    edits, setEdits, steel, setSteel,
    input, data, error, fresh, pending, retryPreview,
    saving, saveError: input && saveError?.input === input ? saveError.message : null, save,
    saved, reset,
    dirty: files.length > 0 && !saved,
  }
}

export type CutImportDraft = ReturnType<typeof useCutImportDraft>
