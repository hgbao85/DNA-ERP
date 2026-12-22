'use client'
import { Fragment, useId, type CSSProperties, type KeyboardEvent } from 'react'
import type { DataHealthArea, DataHealthAreaStatus } from '../../../services/data-health-api'
import { useTheme } from '../../../context/ThemeContext'
import { areaAriaLabel } from './dataHealthMap'
import {
  METRO_DESKTOP,
  METRO_LINKS,
  METRO_MOBILE,
  pillText,
  pillWidth,
  placeAreas,
  stationNo,
  type MetroRail,
  type PlacedArea,
} from './dataHealthMetro'

// Bản đồ luồng (mẫu A3, 22/12/2026) - CHỈ vẽ SVG. Toạ độ, màu, chữ, hiệu ứng đúng mẫu mau-a3.html; kiểu dáng (lớp `dhm-`) nằm ở
// khối <style> của DataHealthMetroPanel. `motion` tắt thì không vẽ tàu, radar, quầng thở, tia quét (ga vẫn đủ màu và chữ).

type Tone = 'R' | 'Y' | 'G' | 'X'
const TONE: Record<DataHealthAreaStatus, Tone> = { RED: 'R', YELLOW: 'Y', GREEN: 'G', GRAY: 'X' }
const RADIUS: Record<Tone, number> = { R: 15, Y: 13, G: 11, X: 10 }
const RAIL_STROKE: Record<MetroRail['tone'], string> = { main: 'var(--main)', sup: 'var(--sup)', X: 'var(--X)', line2: 'var(--line2)' }
const pad2 = (n: number) => String(n).padStart(2, '0')
const cssVar = (name: string, value: number): CSSProperties => ({ [name]: value }) as CSSProperties

interface Props {
  areas: DataHealthArea[]
  selected: string | null
  onSelect: (code: string) => void
  mobile: boolean
  motion: boolean
  scanning: boolean
}

function Station({ p, no, selected, motion, uid, onSelect }: { p: PlacedArea; no: number | undefined; selected: boolean; motion: boolean; uid: string; onSelect: (code: string) => void }) {
  const { area, x, y, label } = p
  const tone = TONE[area.status]
  const c = `var(--${tone})`
  const r = RADIUS[tone]
  const text = pillText(area)
  const pw = pillWidth(text)
  const link = METRO_LINKS[area.code]
  const nameFill = tone === 'X' ? 'var(--tx2)' : 'var(--tx)'
  // Viên nằm dưới tên: mép trái / giữa / phải theo cách căn của nhãn (chữ viên cách mép 8).
  const pillX = label.anchor === 'start' ? label.x : label.anchor === 'end' ? label.x - pw : label.x - pw / 2
  const pillTextX = label.anchor === 'start' ? label.x + 8 : label.anchor === 'end' ? label.x - 8 : label.x
  const key = (e: KeyboardEvent<SVGGElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      onSelect(area.code)
    }
  }
  const noText = (size: number, fill: string, weight: number) =>
    no !== undefined ? (
      <text x={x} y={y} textAnchor="middle" dominantBaseline="central" style={{ font: `${weight} ${size}px var(--mono)`, fill }}>
        {pad2(no)}
      </text>
    ) : null

  return (
    <g
      className="dhm-a"
      role="button"
      tabIndex={0}
      aria-label={areaAriaLabel(area)}
      aria-pressed={selected}
      onClick={() => onSelect(area.code)}
      onKeyDown={key}
    >
      <title>{`${area.label}${link && link.from !== '—' ? ` · nhận từ ${link.from} → chuyển tới ${link.to}` : ''}`}</title>
      <g className="dhm-st" style={cssVar('--x', x)}>
        {selected && <circle cx={x} cy={y} r={r + 9} fill="none" stroke="var(--tx)" strokeWidth={2} strokeDasharray="3 3" />}
        <circle className="dhm-focus" cx={x} cy={y} r={r + 6} fill="none" stroke="var(--tx)" strokeWidth={2} />
        {tone === 'R' && motion && (
          <>
            <circle className="dhm-ping" cx={x} cy={y} r={r} fill="none" stroke={c} strokeWidth={2} />
            <circle className="dhm-ping dhm-b" cx={x} cy={y} r={r} fill="none" stroke={c} strokeWidth={2} />
          </>
        )}
        {tone === 'Y' && motion && <circle className="dhm-breathe" cx={x} cy={y} r={r + 6} fill={c} opacity={0.2} />}
        <g className="dhm-core">
          {tone === 'R' && (
            <>
              <circle cx={x} cy={y} r={r} fill={c} filter={`url(#${uid}glowR)`} />
              {no !== undefined ? noText(12, '#fff', 700) : <circle cx={x} cy={y} r={3.5} fill="#fff" />}
            </>
          )}
          {tone === 'X' && (
            <>
              <circle cx={x} cy={y} r={r} fill="var(--bg)" stroke={c} strokeWidth={1.6} strokeDasharray="2.5 3" />
              {noText(10, 'var(--tx3)', 600)}
            </>
          )}
          {(tone === 'Y' || tone === 'G') && (
            <>
              <circle cx={x} cy={y} r={r} fill="var(--bg2)" stroke={c} strokeWidth={tone === 'Y' ? 3.5 : 2.5} filter={`url(#${uid}lift)`} />
              {no !== undefined ? noText(tone === 'Y' ? 11 : 10, c, 700) : <circle cx={x} cy={y} r={3.5} fill={c} />}
            </>
          )}
        </g>
        <circle cx={x} cy={y} r={r + 10} fill="transparent" />
      </g>
      <g className="dhm-lb" style={cssVar('--x', x)}>
        <text
          x={label.x}
          y={label.y}
          textAnchor={label.anchor}
          style={{
            fontSize: 13, fontWeight: tone === 'R' || tone === 'Y' ? 650 : 500, fill: nameFill,
            paintOrder: 'stroke', stroke: 'var(--bg)', strokeWidth: 4, strokeLinejoin: 'round',
          }}
        >
          {area.kind === 'BRANCH' && <tspan style={{ font: '600 9.5px var(--mono)', letterSpacing: '.08em', fill: 'var(--tx3)' }}>{'NHÁNH  '}</tspan>}
          {area.label}
        </text>
        <rect
          x={pillX}
          y={label.y + 5}
          width={pw}
          height={18}
          rx={9}
          fill={tone === 'R' ? c : `var(--${tone}bg)`}
          stroke={tone === 'R' ? 'none' : c}
          strokeOpacity={tone === 'X' ? 0.6 : 0.55}
          strokeDasharray={tone === 'X' ? '2 2' : undefined}
        />
        <text x={pillTextX} y={label.y + 17} textAnchor={label.anchor} style={{ font: '600 11px var(--mono)', fill: tone === 'R' ? '#fff' : c }}>
          {text}
        </text>
      </g>
    </g>
  )
}

export default function DataHealthMetroMap({ areas, selected, onSelect, mobile, motion, scanning }: Props) {
  // Id duy nhất mỗi lần vẽ: bản trong trang và bản toàn màn hình có thể cùng có mặt (bỏ ký tự lạ của useId để url(#...) hợp lệ).
  const uid = `dhm${useId().replace(/[^a-zA-Z0-9]/g, '')}-`
  const dark = useTheme().resolved === 'dark'
  const layout = mobile ? METRO_MOBILE : METRO_DESKTOP
  const { placed } = placeAreas(areas, layout)
  const numbers = stationNo(areas)
  const { width: W, height: H } = layout
  const railId = (id: 'main' | 'sup') => `${uid}${id}`
  const scan = scanning && motion

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="xMidYMid meet"
      className={`dhm-svg ${mobile ? 'dhm-svg-m' : ''} ${scan ? 'dhm-scan' : ''}`}
      role="group"
      aria-label="Bản đồ luồng các bước của ERP"
    >
      <defs>
        <pattern id={`${uid}dots`} width={18} height={18} patternUnits="userSpaceOnUse">
          <circle cx={1.2} cy={1.2} r={1.2} fill="var(--dot)" />
        </pattern>
        <filter id={`${uid}glowL`} filterUnits="userSpaceOnUse" x={0} y={0} width={900} height={900}>
          {dark ? (
            <>
              <feGaussianBlur stdDeviation={3.5} result="b" />
              <feMerge>
                <feMergeNode in="b" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </>
          ) : (
            <feDropShadow dx={0} dy={2} stdDeviation={2} floodColor="#0f172a" floodOpacity={0.18} />
          )}
        </filter>
        <filter id={`${uid}glowR`} x="-100%" y="-100%" width="300%" height="300%">
          {dark ? (
            <>
              <feGaussianBlur stdDeviation={6} result="b" />
              <feMerge>
                <feMergeNode in="b" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </>
          ) : (
            <feDropShadow dx={0} dy={3} stdDeviation={3} floodColor="#dc2f2f" floodOpacity={0.45} />
          )}
        </filter>
        <filter id={`${uid}lift`} x="-100%" y="-100%" width="300%" height="300%">
          <feDropShadow dx={0} dy={dark ? 0 : 2} stdDeviation={dark ? 0 : 2} floodColor="#0f172a" floodOpacity={dark ? 0 : 0.16} />
        </filter>
        <filter id={`${uid}glowT`} x="-200%" y="-200%" width="500%" height="500%">
          <feGaussianBlur stdDeviation={dark ? 2.5 : 1.2} result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        <linearGradient id={`${uid}comet`} x1="0" x2="1">
          <stop offset="0" stopColor="var(--train)" stopOpacity={0} />
          <stop offset="1" stopColor="var(--train)" stopOpacity={1} />
        </linearGradient>
        <linearGradient id={`${uid}comet2`} x1="0" x2="1">
          <stop offset="0" stopColor="var(--train2)" stopOpacity={0} />
          <stop offset="1" stopColor="var(--train2)" stopOpacity={1} />
        </linearGradient>
        <linearGradient id={`${uid}beamG`} x1="0" x2="1">
          <stop offset="0" stopColor="var(--sup2)" stopOpacity={0} />
          <stop offset=".85" stopColor="var(--sup2)" stopOpacity={0.22} />
          <stop offset="1" stopColor="var(--sup2)" stopOpacity={0.9} />
        </linearGradient>
      </defs>
      <rect width={W} height={H} fill={`url(#${uid}dots)`} />
      {layout.bands.map((b) => (
        <rect key={`${b.x}-${b.w}`} x={b.x} y={b.y} width={b.w} height={b.h} fill="var(--band)" />
      ))}
      {layout.zones.map((z) => (
        <text key={z.no} x={z.x} y={z.y} textAnchor={z.anchor ?? 'start'} style={{ font: '600 10.5px var(--mono)', letterSpacing: '.14em', fill: 'var(--tx3)' }}>
          <tspan style={{ fill: 'var(--sup2)' }}>{z.no}</tspan>
          {'  '}
          {z.text}
        </text>
      ))}
      {layout.rails.map((rl) => (
        <path
          key={rl.d}
          id={rl.id ? railId(rl.id) : undefined}
          d={rl.d}
          fill="none"
          stroke={RAIL_STROKE[rl.tone]}
          strokeWidth={rl.w}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeDasharray={rl.dash}
          filter={rl.glow ? `url(#${uid}glowL)` : undefined}
        />
      ))}
      {motion &&
        layout.trains.map((t) => (
          <Fragment key={t.rail}>
            {Array.from({ length: t.n }, (_, i) => (
              <g key={i} className="dhm-train" aria-hidden="true">
                <rect x={-16} y={-2.2} width={18} height={4.4} rx={2.2} fill={`url(#${uid}${t.grad})`} filter={`url(#${uid}glowT)`} />
                <animateMotion dur={`${t.dur}s`} repeatCount="indefinite" begin={`-${((t.dur / t.n) * i).toFixed(2)}s`} rotate="auto">
                  <mpath href={`#${railId(t.rail)}`} />
                </animateMotion>
              </g>
            ))}
          </Fragment>
        ))}
      {layout.junction && <circle cx={layout.junction.x} cy={layout.junction.y} r={5} fill="var(--bg)" stroke="var(--main)" strokeWidth={2.5} />}
      {placed.map((p) => (
        <Station key={p.area.code} p={p} no={numbers.get(p.area.code)} selected={selected === p.area.code} motion={motion} uid={uid} onSelect={onSelect} />
      ))}
      {layout.server && (
        <g>
          <circle cx={layout.server.x} cy={layout.server.y} r={9} fill="var(--bg)" stroke="var(--tx3)" strokeWidth={1.4} strokeDasharray="1.5 3" />
          <text x={layout.server.x} y={layout.server.labelY} textAnchor="middle" style={{ fontSize: 11.5, fill: 'var(--tx3)' }}>
            {layout.server.text}
          </text>
        </g>
      )}
      {scan && <rect className="dhm-beam" x={0} y={0} width={160} height={H} fill={`url(#${uid}beamG)`} />}
    </svg>
  )
}
