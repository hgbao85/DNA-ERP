'use client'

/**
 * Khung "Cài đặt đợt tính": MỘT hàng ô (xuống dòng khi hẹp) + các dòng trạng thái ngắn đang cần. Câu giải thích dài vào dấu "?"
 * (rê chuột) và nút "Giải thích" (chạm). Số ước tính trên bảng và chip CHƯA áp luật xưởng.
 */

import type { ReactNode, RefObject } from 'react'
import { HelpCircle, Settings } from 'lucide-react'
import type { MachineMode, SolverMachine } from '../../../../types/admin'
import type { Workshop } from '../../../../types/workshop'
import { LASER_TU_DONG_NOTE, MACHINE_LABEL, MACHINE_MODE_LABEL } from '../../../../utils/cutMachine'
import { CUT_MODES } from '../gomDotCatUi'
import { NoteList, splitSentences } from '../../Boss/bossUi'
import { mutedBox, panelBox, statusLine, textBtn } from './gomDotCatStyles'
import { HELP_LENGTH, HELP_MACHINE, HELP_WASTE, TU_DONG_NOTE } from './settingsHelp'
import {
  LengthField, MachineField, ModeField, WasteField,
  type LengthFieldProps, type MachineFieldProps, type ModeFieldProps,
} from './SettingsFields'
import StockLengthEditor, { LengthChangedLine, type StockLengthProps } from './StockLengthEditor'

export interface SettingsPanelProps {
  panelRef: RefObject<HTMLDivElement>
  isMobile: boolean
  workshops: Workshop[]
  workshopId: string
  /** Luồng mới 08/12/2026: QLSX không chọn xưởng. MC Laser = tên Xưởng Phú An (tự gắn); null = MC Tự động, KHSX chọn xưởng sau. */
  laserWorkshopName: string | null
  /** Tên xưởng có máy laze khi xưởng đó nhập bảng cắt từ tool (CutSources.laserImport): khoá MC Laser, kèm 1 dòng lý do. */
  laserImport: string | null
  selectedWorkshop: Workshop | null
  /** Luật số cỡ đoạn/cây của xưởng đang chọn (nếu có). */
  workshopMaxSizes: number | undefined
  selectedCount: number
  /** Máy hiệu lực (xưởng bắt buộc thì theo xưởng, không thì máy KHSX chọn); null = theo mặc định. */
  usedMachine: MachineMode | null
  /** Máy bắt buộc theo xưởng (ô máy khoá); 'laser_tu_dong' = xưởng đủ 2 máy. */
  forcedMachine: MachineMode | null
  defaultMachine: SolverMachine | undefined
  onMachine: (m: SolverMachine | null) => void
  maxWastePct: number | undefined
  modeText: string
  modeOpen: boolean
  onToggleMode: () => void
  overrideNeeded: boolean
  helpOpen: boolean
  onToggleHelp: () => void
  lengthOpen: boolean
  onToggleLength: () => void
  length: StockLengthProps
  machineParamsButton: ReactNode
  machineParamsBody: ReactNode
  cutModeDetail: ReactNode
}

type Props = Omit<SettingsPanelProps, 'panelRef'>

function Header({ p }: { p: Props }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '2px 14px', marginBottom: 8 }}>
      <b style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13.5, color: 'var(--text)' }}>
        <Settings size={14} /> Cài đặt đợt tính
      </b>
      <span style={{ marginLeft: 'auto', display: 'inline-flex', alignItems: 'center', flexWrap: 'wrap', gap: '0 14px' }}>
        {p.machineParamsButton}
        <button type="button" aria-expanded={p.helpOpen} onClick={p.onToggleHelp} style={textBtn(p.isMobile)}>
          <HelpCircle size={14} /> {p.helpOpen ? 'Ẩn giải thích' : 'Giải thích'}
        </button>
      </span>
    </div>
  )
}

function StatusLines({ p }: { p: Props }) {
  const amber = 'var(--fg-92400e)'
  const tuDongEff = (p.usedMachine ?? p.defaultMachine) === 'tu_dong'
  const ws = p.selectedWorkshop
  return (
    <>
      {p.laserImport && <div style={statusLine(amber)}>{p.laserImport} nhập bảng cắt từ tool nên ở đây chỉ tính {MACHINE_LABEL.tu_dong}.</div>}
      <div style={statusLine('var(--text2)')}>
        {p.laserWorkshopName
          ? <>MC Laser chỉ có ở <b>{p.laserWorkshopName}</b> - phương án tính cho xưởng này, KHSX không phải chọn xưởng.</>
          : <>Tính không theo xưởng. KHSX chọn xưởng sau khi tính, phần mềm tính lại theo xưởng đó (trừ đoạn tồn, cây lẻ của xưởng).</>}
      </div>
      {p.forcedMachine && ws ? (
        <div style={statusLine(amber)}>
          {p.forcedMachine === 'laser_tu_dong'
            ? <>{ws.name} có đủ 2 máy, tính theo <b>{MACHINE_MODE_LABEL.laser_tu_dong}</b> (cấu hình hệ thống). {LASER_TU_DONG_NOTE}</>
            : <>{ws.name} chỉ cắt bằng <b>{MACHINE_LABEL[p.forcedMachine]}</b> (cấu hình hệ thống).</>}
          {p.forcedMachine === 'tu_dong' ? ` ${TU_DONG_NOTE}` : ''}
        </div>
      ) : tuDongEff ? (
        <div style={statusLine(amber)}>Với {MACHINE_LABEL.tu_dong}: {TU_DONG_NOTE.charAt(0).toLowerCase() + TU_DONG_NOTE.slice(1)}</div>
      ) : null}
      {ws && p.workshopMaxSizes != null && (
        <div style={statusLine('var(--text2)')}>
          {ws.name}: tối đa <b>{p.workshopMaxSizes}</b> cỡ đoạn/cây. Ước tính trên bảng chưa áp luật này; kết quả Tính mới áp.
        </div>
      )}
      {p.length.changed.length > 0 && !p.lengthOpen && <LengthChangedLine p={p.length} />}
    </>
  )
}

// Mỗi câu giải thích thành 1 ý (splitSentences ở bossUi - không dùng regex lookbehind).
function HelpBox() {
  const rows: [string, ReactNode][] = [
    ['Hao hụt tối đa', <NoteList key="w" items={splitSentences(HELP_WASTE)} />],
    ['Máy cắt', <NoteList key="m" items={splitSentences(HELP_MACHINE)} />],
    ['Chế độ cắt', (
      <NoteList key="c" items={CUT_MODES.map((m) => (
        <>
          <b>{m.label.replace(/ \(.*\)$/, '')}</b>
          <NoteList items={splitSentences(m.desc)} />
        </>
      ))} />
    )],
    ['Chiều dài cây sắt', <NoteList key="l" items={splitSentences(HELP_LENGTH)} />],
  ]
  return (
    <div style={{
      ...mutedBox, marginTop: 8, display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12, color: 'var(--text2)', lineHeight: 1.5,
    }}>
      {rows.map(([title, body]) => <div key={title}><b>{title}</b>:{body}</div>)}
    </div>
  )
}

export default function SettingsPanel({ panelRef, ...p }: SettingsPanelProps) {
  const machine: MachineFieldProps = {
    value: p.usedMachine, locked: p.forcedMachine != null, laserLocked: p.laserImport != null, onChange: p.onMachine, help: HELP_MACHINE,
    defaultLabel: p.defaultMachine ? MACHINE_LABEL[p.defaultMachine] : null,
  }
  const mode: ModeFieldProps = { modeText: p.modeText, open: p.modeOpen, onToggle: p.onToggleMode, highlight: p.overrideNeeded }
  const length: LengthFieldProps = {
    changedCount: p.length.changed.length, open: p.lengthOpen, onToggle: p.onToggleLength, help: HELP_LENGTH,
  }
  return (
    <div ref={panelRef} style={panelBox('10px 14px 12px')}>
      <Header p={p} />
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px 14px', alignItems: 'flex-start' }}>
        <MachineField p={machine} isMobile={p.isMobile} />
        <ModeField p={mode} isMobile={p.isMobile} />
        <WasteField maxWastePct={p.maxWastePct} help={HELP_WASTE} isMobile={p.isMobile} />
        {p.length.materials.length > 0 && <LengthField p={length} isMobile={p.isMobile} />}
      </div>
      <StatusLines p={p} />
      {p.machineParamsBody}
      {p.helpOpen && <HelpBox />}
      {p.cutModeDetail}
      {p.lengthOpen && p.length.materials.length > 0 && <StockLengthEditor p={p.length} />}
    </div>
  )
}
