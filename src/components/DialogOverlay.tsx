'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import type { CSSProperties, KeyboardEvent as ReactKeyboardEvent, MouseEvent as ReactMouseEvent, ReactNode, SyntheticEvent } from 'react'
import { btnSecondary } from '../styles/buttons'
import { buttonStyle } from './ui/Button'
import { hasUnsaved, trapIndex, type TrackedField } from './dialogModel'

interface DialogOverlayProps {
  /** Bấm ra nền hoặc phím Esc. Bỏ trống (vd đang gửi) = không đóng được bằng 2 cách đó. */
  onClose?: () => void
  /** Thẻ bên trong đã tự có role="dialog"/"alertdialog" - lớp nền không khai báo thêm lần nữa. */
  innerDialog?: boolean
  className?: string
  style?: CSSProperties
  children: ReactNode
}

const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
/** Bấm vào các nút này = đã chọn một giá trị (ngày trong lịch, ô tick/nút bật tắt tự vẽ), dù không có ô nhập nào đổi. */
const PICK = '[aria-label="Chọn ngày"] button, [role="option"], [role="radio"], [role="switch"], [role="checkbox"], [aria-pressed]'

// Hộp thoại đang mở, cái sau nằm trên: Esc/Tab chỉ tác động hộp trên cùng.
const openStack: symbol[] = []

type Field = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
const isField = (t: EventTarget): t is Field =>
  t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || t instanceof HTMLSelectElement
const fieldValue = (f: Field) =>
  f instanceof HTMLInputElement && (f.type === 'checkbox' || f.type === 'radio') ? String(f.checked) : f.value

/** Tên hộp cho trình đọc màn hình: thẻ tiêu đề, không có thì dòng chữ đầu tiên (nhiều hộp ghi tiêu đề bằng div). */
function titleOf(root: HTMLElement): string | undefined {
  const heading = root.querySelector('h1, h2, h3')?.textContent?.trim()
  if (heading) return heading
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  while (walker.nextNode()) {
    const text = walker.currentNode.textContent?.trim()
    if (text) return text
  }
  return undefined
}

/**
 * Lớp nền dùng chung cho mọi hộp thoại. Lo 3 việc:
 * - Bấm trượt ra nền / phím Esc khi ĐANG NHẬP DỞ thì hỏi lại, không đóng mất dữ liệu. Nút X/Hủy trong hộp vẫn đóng ngay.
 * - Con trỏ bàn phím vào hộp khi mở, Tab chạy vòng trong hộp, đóng xong trả về chỗ cũ.
 * - Kéo chuột bôi đen chữ rồi thả ngoài hộp không bị tính là bấm ra nền.
 */
export default function DialogOverlay({ onClose, innerDialog = false, className, style, children }: DialogOverlayProps) {
  const rootRef = useRef<HTMLDivElement>(null)
  const keepRef = useRef<HTMLButtonElement>(null)
  const [returnTo] = useState(() => (typeof document === 'undefined' ? null : document.activeElement))
  const [label, setLabel] = useState<string>()
  const [asking, setAsking] = useState(false)
  const fields = useRef(new Map<Field, TrackedField>())
  const picked = useRef(false)
  const lastField = useRef<Field | null>(null)
  const pressedBackdrop = useRef(false)

  const requestClose = useCallback(() => {
    if (!onClose) return
    // Ô còn trên màn thì đọc giá trị hiện tại (form đã lưu và tự xoá trắng thì không còn gì để mất).
    for (const [el, f] of fields.current) if (el.isConnected) f.last = fieldValue(el)
    if (hasUnsaved(fields.current.values(), picked.current)) setAsking(true)
    else onClose()
  }, [onClose])

  const onEscRef = useRef<() => void>(() => {})
  useEffect(() => { onEscRef.current = asking ? () => setAsking(false) : requestClose }, [asking, requestClose])

  useEffect(() => {
    const id = Symbol('dialog')
    openStack.push(id)
    const root = rootRef.current
    setLabel(root ? titleOf(root) : undefined)
    const active = document.activeElement
    if (root && !root.contains(active)) root.focus({ preventScroll: true })
    else if (active && isField(active)) {
      // Ô có autoFocus nhận con trỏ ngay lúc dựng hộp, onFocusCapture không thấy - ghi giá trị ban đầu ở đây.
      lastField.current = active
      fields.current.set(active, { initial: fieldValue(active), last: fieldValue(active) })
    }
    // window = sau các ô bên trong: lịch/danh sách gợi ý đang mở tự nhận Esc trước (preventDefault) thì hộp không đóng theo.
    const onKey = (e: KeyboardEvent) => {
      // Ô đang giữ con trỏ vừa biến mất (đổi bước, xoá dòng) -> con trỏ rơi ra trang phía dưới: kéo về hộp trước khi Tab chạy.
      if (e.key === 'Tab' && document.activeElement === document.body && openStack[openStack.length - 1] === id) root?.focus({ preventScroll: true })
      if (e.key !== 'Escape' || e.defaultPrevented || e.isComposing || openStack[openStack.length - 1] !== id) return
      e.preventDefault()
      onEscRef.current()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      openStack.splice(openStack.indexOf(id), 1)
      if (returnTo instanceof HTMLElement && returnTo.isConnected) returnTo.focus({ preventScroll: true })
    }
  }, [returnTo])

  // Câu hỏi "đang nhập dở" hiện thì con trỏ sang nút của nó, bấm "Nhập tiếp" thì trả về đúng ô đang nhập.
  useEffect(() => {
    if (!asking) return
    const editing = lastField.current // không lấy activeElement: bấm ra nền đã chuyển con trỏ sang lớp nền trước khi hỏi
    const root = rootRef.current
    keepRef.current?.focus()
    return () => {
      if (editing && root?.contains(editing)) editing.focus({ preventScroll: true })
      else root?.focus({ preventScroll: true })
    }
  }, [asking])

  // Hộp con (vd hộp xác nhận) nằm trong cây của hộp này: ô của nó do nó tự lo, không tính là hộp cha nhập dở.
  const inNested = (e: SyntheticEvent) => {
    const owner = e.target instanceof Element ? e.target.closest('[data-dialog-overlay]') : null
    return owner !== null && owner !== rootRef.current
  }

  const track = (e: SyntheticEvent) => {
    if (inNested(e)) return
    if (isField(e.target)) lastField.current = e.target
    if (isField(e.target) && !fields.current.has(e.target)) {
      const v = fieldValue(e.target)
      fields.current.set(e.target, { initial: v, last: v })
    }
  }
  const onChangeCapture = (e: SyntheticEvent) => {
    if (!isField(e.target) || inNested(e)) return
    lastField.current = e.target
    const f = fields.current.get(e.target)
    if (f) f.last = fieldValue(e.target)
    // Chưa kịp ghi giá trị đầu (đổi bằng cách không đi qua focus) -> coi như đã sửa.
    else fields.current.set(e.target, { initial: '\u0000', last: fieldValue(e.target) })
  }
  const onClickCapture = (e: ReactMouseEvent) => {
    if (!inNested(e) && e.target instanceof Element && e.target.closest(PICK)) picked.current = true
  }

  const onKeyDown = (e: ReactKeyboardEvent) => {
    const root = rootRef.current
    if (e.key !== 'Tab' || !root || !(e.target instanceof Node) || !root.contains(e.target)) return
    const scope = asking ? root.querySelector('[data-dialog-ask]') ?? root : root
    const items = [...scope.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(el => el.offsetParent !== null || el.getClientRects().length > 0)
    const to = trapIndex(items.length, items.indexOf(document.activeElement as HTMLElement), e.shiftKey)
    if (to === null) return
    e.preventDefault()
    e.stopPropagation()
    items[to].focus()
  }

  return (
    <div
      ref={rootRef}
      data-dialog-overlay
      role={innerDialog ? undefined : 'dialog'}
      aria-modal={innerDialog ? undefined : true}
      aria-label={innerDialog ? undefined : label}
      tabIndex={-1}
      className={className}
      style={{ ...style, outline: 'none' }}
      onMouseDown={e => { pressedBackdrop.current = e.target === e.currentTarget }}
      onClick={e => { if (e.target === e.currentTarget && pressedBackdrop.current && !asking) requestClose() }}
      onFocusCapture={track}
      onChangeCapture={onChangeCapture}
      onClickCapture={onClickCapture}
      onKeyDown={onKeyDown}
    >
      {children}
      {asking && (
        <div
          data-dialog-ask
          style={{ position: 'fixed', inset: 0, zIndex: 10, background: 'rgba(0,0,0,.35)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}
        >
          <div role="alertdialog" aria-label="Đang nhập dở" style={{ background: 'var(--surface)', color: 'var(--text)', borderRadius: 12, width: '100%', maxWidth: 380, padding: 20, boxShadow: '0 8px 32px rgba(0,0,0,.25)' }}>
            <div style={{ fontSize: 16, fontWeight: 700, marginBottom: 6 }}>Bạn đang nhập dở</div>
            <p style={{ margin: '0 0 16px', fontSize: 13, color: 'var(--text2)' }}>Đóng bây giờ sẽ mất nội dung chưa lưu.</p>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
              <button type="button" onClick={() => { setAsking(false); onClose?.() }} style={btnSecondary}>Bỏ, đóng lại</button>
              <button type="button" ref={keepRef} onClick={() => setAsking(false)} style={buttonStyle('primary', 'md')}>Nhập tiếp</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
