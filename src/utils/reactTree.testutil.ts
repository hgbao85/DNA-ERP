// Dùng cho test môi trường node (không DOM): gọi thẳng component rồi soi cây phần tử trả về (26/12/2026).
/* eslint-disable @typescript-eslint/no-explicit-any */

export function findAll(node: unknown, pred: (n: any) => boolean, out: any[] = []): any[] {
  if (Array.isArray(node)) for (const n of node) findAll(n, pred, out)
  else if (node && typeof node === 'object') {
    if (pred(node)) out.push(node)
    for (const [k, v] of Object.entries(node)) if (!k.startsWith('_')) findAll(v, pred, out)
  }
  return out
}

/** Chữ hiển thị của một nhánh (chỉ đi theo children). */
export function textOf(node: unknown): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(textOf).join('')
  if (node && typeof node === 'object') return textOf((node as any).props?.children)
  return ''
}

export const byName = (name: string) => (n: any) => typeof n.type === 'function' && n.type.name === name

/** Gọi component của một phần tử, trả cây con. */
export const renderEl = (el: any): any => el.type(el.props)
