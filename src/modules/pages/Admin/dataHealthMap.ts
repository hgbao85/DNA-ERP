import type { DataHealthArea, DataHealthAreaStatus } from '../../../services/data-health-api'

// Logic thuần của sơ đồ trạng thái "Kiểm tra dữ liệu" (22/12/2026). BE trả sẵn trạng thái từng bước - FE chỉ chia nhóm và đặt chữ.

export type FlowArea = DataHealthArea & { no: number }

export interface GroupedAreas {
  flow: FlowArea[]
  branch: DataHealthArea[]
  support: DataHealthArea[]
}

/** Chia 3 nhóm giữ thứ tự BE trả; luồng chính đánh số từ 1. */
export function groupAreas(areas: DataHealthArea[]): GroupedAreas {
  const out: GroupedAreas = { flow: [], branch: [], support: [] }
  for (const a of areas) {
    if (a.kind === 'FLOW') out.flow.push({ ...a, no: out.flow.length + 1 })
    else if (a.kind === 'BRANCH') out.branch.push(a)
    else out.support.push(a)
  }
  return out
}

/** Số dòng của một phép kiểm: "N dòng", chạm trần thì "N+ dòng" (N = số dòng đã lưu). */
export function countText(check: { findings: unknown[]; truncated?: boolean }): string {
  return `${check.findings.length.toLocaleString('vi-VN')}${check.truncated ? '+' : ''} dòng`
}

export interface AreaStatusText {
  text: string
  badge: string | null
  sub: string | null
}

export function areaStatusText(a: DataHealthArea): AreaStatusText {
  let text: string
  if (a.status === 'RED' || a.status === 'YELLOW') {
    text = a.openCount > 0 ? `${a.openCount.toLocaleString('vi-VN')}${a.hasMore ? '+' : ''} dòng` : 'Phép kiểm bị lỗi'
  } else if (a.status === 'GREEN') {
    text = 'Không thấy lỗi'
  } else if (a.reason === 'NO_CHECK') {
    text = 'Chưa có phép kiểm'
  } else if (a.reason === 'NOT_RUN') {
    text = `${a.notRunCount}/${a.checkCount} phép kiểm chưa chạy`
  } else {
    text = 'Số liệu cũ'
  }
  return {
    text,
    badge: a.newCount > 0 ? `+${a.newCount} mới` : null,
    sub: a.checkCount > 0 ? `${a.checkCount} phép kiểm` : null,
  }
}

const STATUS_WORD: Record<DataHealthAreaStatus, string> = {
  RED: 'có lỗi mức Cao',
  YELLOW: 'có vấn đề cần xem',
  GREEN: 'không thấy lỗi',
  GRAY: 'chưa kiểm được',
}

export function areaAriaLabel(a: DataHealthArea): string {
  // Xanh: chữ trạng thái đã nói đủ ("không thấy lỗi") - không đọc lặp lại chữ trên ô.
  let s = `${a.label}: ${STATUS_WORD[a.status]}`
  if (a.status !== 'GREEN') s += `, ${areaStatusText(a).text}`
  if (a.newCount > 0) s += `, ${a.newCount} mới`
  if (a.checkCount > 0) s += `, ${a.checkCount} phép kiểm`
  return s
}

export function filterChecksByArea<T extends { area?: string }>(checks: T[], areaCode: string | null): T[] {
  return areaCode === null ? checks : checks.filter(c => c.area === areaCode)
}

export function isFilterable(a: DataHealthArea): boolean {
  return a.checkCount > 0
}
