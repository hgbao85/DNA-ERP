'use client'
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import type { DataHealthArea, DataHealthCheck, DataHealthSeverity } from '../../../services/data-health-api'
import { useIsMobile } from '../../../hooks/useMediaQuery'
import DataHealthMetroMap from './DataHealthMetroMap'
import {
  METRO_DESKTOP,
  METRO_LINKS,
  METRO_MOBILE,
  callList,
  checksOfArea,
  nextRunText,
  placeAreas,
  runStampText,
  sparkGaps,
  sparkPoints,
  stationNo,
  trendSummary,
} from './dataHealthMetro'

// Khung "Bản đồ luồng" (mẫu A3, 22/12/2026): thanh trên, thanh dưới, bảng chi tiết, toàn màn hình, điện thoại.
// Màu: bộ biến sáng là mặc định, bộ tối dưới :root[data-theme="dark"] (giá trị đúng mẫu: `.hm` = tối, `.hm.light` = sáng).
// Chuyển động chỉ chạy khi nút "Chuyển động" bật VÀ máy không đặt "giảm chuyển động".

const MOTION_KEY = 'dhm-motion'
// Dưới mức này ẩn chữ phụ ở ô số đếm để thanh trên giữ 1 hàng (QA 22/12: khung trong trang tối đa 960 px nên 1366 vẫn ẩn như mẫu).
const NARROW_PX = 1100
const FULL_Z = 1100 // trên thanh đầu app + Modal (1000), dưới chuông thông báo (1200)

const fmt = (n: number) => n.toLocaleString('vi-VN')

const SEV_LABEL: Record<DataHealthSeverity, string> = { HIGH: 'Cao', MEDIUM: 'Trung bình', LOW: 'Thấp' }
const TONE_OF: Record<DataHealthArea['status'], 'R' | 'Y' | 'G' | 'X'> = { RED: 'R', YELLOW: 'Y', GREEN: 'G', GRAY: 'X' }
const GLYPH: Record<'R' | 'Y' | 'G' | 'X', string> = { R: '●', Y: '▲', G: '✓', X: '◌' }

function statusWord(a: DataHealthArea): string {
  if (a.status === 'RED') return 'LỖI MỨC CAO'
  if (a.status === 'YELLOW') return 'CẦN XEM'
  if (a.status === 'GREEN') return 'KHÔNG THẤY LỖI'
  return a.reason === 'NOT_RUN' ? 'CHƯA CHẠY' : a.reason === 'STALE' ? 'SỐ LIỆU CŨ' : 'CHƯA CÓ PHÉP KIỂM'
}

function readMotionPref(): boolean {
  try {
    return localStorage.getItem(MOTION_KEY) !== 'off'
  } catch {
    return true
  }
}

const REDUCED_QUERY = '(prefers-reduced-motion: reduce)'
function subscribeReduced(cb: () => void) {
  const mql = window.matchMedia(REDUCED_QUERY)
  mql.addEventListener('change', cb)
  return () => mql.removeEventListener('change', cb)
}
const readReduced = () => window.matchMedia(REDUCED_QUERY).matches

const CSS = `
.dhm{--font:"Segoe UI",system-ui,sans-serif;--mono:"Cascadia Mono",Consolas,monospace;
 --bg:#f3f6fb;--bg2:#ffffff;--hud:rgba(255,255,255,.80);--hudb:rgba(15,23,42,.10);--line:#e3e9f2;--line2:#cfd8e6;--tx:#0f172a;--tx2:#52607a;--tx3:#96a2b6;
 --main:#1e293b;--sup:#2563eb;--sup2:#3b82f6;--dot:rgba(15,23,42,.075);--band:rgba(37,99,235,.035);
 --train:#38bdf8;--train2:#ffffff;--R:#dc2f2f;--Rbg:#fdecec;--Y:#c07400;--Ybg:#fff3df;--G:#16a34a;--Gbg:#e8f7ee;--X:#8b97ab;--Xbg:#eef2f7;
 --shadow:0 20px 50px rgba(15,23,42,.16)}
:root[data-theme="dark"] .dhm{--bg:#070b14;--bg2:#0c1322;--hud:rgba(12,19,34,.72);--hudb:rgba(120,150,200,.18);--line:#1b263b;--line2:#2a3953;--tx:#e8eef8;--tx2:#9aa8bd;--tx3:#5f6f88;
 --main:#dbe4f0;--sup:#3b82f6;--sup2:#60a5fa;--dot:rgba(148,170,205,.12);--band:rgba(255,255,255,.018);
 --train:#67e8f9;--train2:#ffffff;--R:#f04b4b;--Rbg:rgba(240,75,75,.15);--Y:#f5a524;--Ybg:rgba(245,165,36,.13);--G:#34d07a;--Gbg:rgba(52,208,122,.12);--X:#6b7a93;--Xbg:rgba(107,122,147,.10);
 --shadow:0 20px 50px rgba(0,0,0,.45)}
.dhm{position:relative;width:100%;background:var(--bg);color:var(--tx);overflow:hidden;font-family:var(--font);font-size:14px;line-height:normal;text-align:left}
.dhm *{box-sizing:border-box}
.dhm button{font-family:var(--font)}
.dhm svg text{font-family:var(--font)}
.dhm-map{position:relative}
.dhm-svg{width:100%;height:auto;display:block}
.dhm-svg-m{max-width:343px;margin:0 auto}
.dhm-hud{position:absolute;z-index:5;background:var(--hud);border:1px solid var(--hudb);backdrop-filter:blur(14px) saturate(140%);-webkit-backdrop-filter:blur(14px) saturate(140%);box-shadow:var(--shadow)}
.dhm-top{left:12px;right:12px;top:12px;height:54px;border-radius:14px;display:flex;align-items:center;gap:14px;padding:0 10px 0 14px}
.dhm-brand{display:flex;flex-direction:column;line-height:1.15;min-width:0;flex:0 1 auto}
.dhm-brand b{font-size:14px;letter-spacing:.02em}
.dhm-brand span{font:10.5px var(--mono);letter-spacing:.09em;color:var(--tx2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.dhm-live{display:inline-block;width:7px;height:7px;border-radius:50%;background:var(--G);margin-right:6px;vertical-align:1px}
.dhm-live.stale{background:var(--Y)}
.dhm-kp{display:flex;gap:6px;margin-left:auto;align-items:center}
.dhm-k{display:flex;align-items:baseline;gap:6px;padding:5px 10px;border-radius:10px;border:1px solid var(--hudb);background:color-mix(in srgb,var(--bg2) 55%,transparent)}
.dhm-k b{font:700 17px var(--mono)}
.dhm-k small{font:10px var(--mono);letter-spacing:.08em;color:var(--tx2);white-space:nowrap}
.dhm-k em{font-style:normal;font-size:12px}
.dhm.narrow:not(.phone) .dhm-k small.opt{display:none}
.dhm.narrow:not(.phone) .dhm-k{padding:5px 9px}
.dhm-acts{display:flex;gap:8px;align-items:center}
.dhm-btn{font:600 12px var(--font);padding:8px 12px;border-radius:10px;border:1px solid color-mix(in srgb,var(--sup) 55%,transparent);background:color-mix(in srgb,var(--sup) 16%,transparent);color:var(--tx);cursor:pointer;white-space:nowrap}
.dhm-btn:disabled{opacity:.7;cursor:default}
.dhm-btn.ghost{border-color:var(--hudb);background:transparent}
.dhm button:focus-visible{outline:2px solid var(--tx);outline-offset:2px}
.dhm-bottom{left:12px;right:12px;bottom:10px;height:46px;border-radius:14px;display:flex;align-items:center;gap:8px;padding:0 12px;overflow:hidden}
.dhm-lb2{font:10.5px var(--mono);letter-spacing:.12em;color:var(--tx3);margin-right:2px;white-space:nowrap}
.dhm-chips{display:flex;gap:6px;overflow-x:auto;scrollbar-width:none;flex:1;min-width:0;align-items:center}
.dhm-chips::-webkit-scrollbar{display:none}
.dhm-none{font-size:12px;color:var(--tx2);white-space:nowrap}
.dhm-chip{display:inline-flex;align-items:center;gap:7px;padding:5px 10px 5px 8px;border-radius:999px;font-size:12.5px;border:1px solid var(--hudb);background:color-mix(in srgb,var(--bg2) 60%,transparent);color:var(--tx);cursor:pointer;white-space:nowrap;flex-shrink:0}
.dhm-chip b{font:700 12px var(--mono)}
.dhm-chip .d{width:8px;height:8px;border-radius:50%}
.dhm-chip.hot{border-color:color-mix(in srgb,var(--R) 70%,transparent);background:var(--Rbg)}
.dhm-chip.sel{outline:2px solid var(--tx);outline-offset:1px}
.dhm-lg{display:flex;gap:12px;font-size:11px;color:var(--tx2);white-space:nowrap}
.dhm-lg i{display:inline-block;width:18px;border-top:4px solid;vertical-align:middle;margin-right:5px;border-radius:2px}
.dhm.inpage .dhm-bottom{flex-wrap:wrap;row-gap:6px}
.dhm-unp{display:flex;gap:6px;flex-wrap:wrap;align-items:center;padding:6px 10px 2px;font-size:12px;color:var(--tx2)}
.dhm-drawer{position:absolute;z-index:6;right:12px;top:76px;width:292px;max-height:calc(100% - 150px);overflow:auto;border-radius:16px;padding:14px;font-size:12.5px}
.dhm-drawer h4{margin:2px 0 2px;font-size:16px}
.dhm-row{display:flex;justify-content:space-between;gap:10px;padding:8px 0;border-top:1px solid var(--hudb)}
.dhm-row span:first-child{color:var(--tx2)}
.dhm-x{position:absolute;right:8px;top:6px;border:0;background:none;color:var(--tx2);font-size:22px;cursor:pointer;min-width:32px;min-height:32px}
.dhm-go{margin-top:10px;width:100%;padding:10px;border-radius:10px;border:1px solid var(--hudb);background:color-mix(in srgb,var(--sup) 14%,transparent);color:var(--tx);font:600 12.5px var(--font);cursor:pointer}
.dhm-bar{height:4px;border-radius:2px;background:var(--line);margin-top:5px;overflow:hidden}
.dhm-bar i{display:block;height:100%}
.dhm-a{cursor:pointer}
.dhm-a:focus{outline:none}
.dhm-a:focus-visible{outline:none}
.dhm-focus{opacity:0}
.dhm-a:focus-visible .dhm-focus{opacity:1}
.dhm-core{transition:transform .2s;transform-box:fill-box;transform-origin:center}
.dhm-a:hover .dhm-core{transform:scale(1.15)}
.dhm-ping{opacity:0}.dhm-beam{opacity:0}

/* khổ máy tính, toàn màn hình */
.dhm.full{position:fixed;inset:0;z-index:${FULL_Z};width:auto;border-radius:0;overscroll-behavior:contain}
.dhm.full:not(.phone) .dhm-map{position:absolute;inset:74px 12px 64px 12px;display:flex;flex-direction:column;padding:0}
.dhm.full:not(.phone) .dhm-svg{flex:1;min-height:0;height:100%}
/* khổ máy tính, trong trang */
.dhm.inpage{border-radius:16px;max-width:960px;margin:0 auto 12px;border:1px solid var(--hudb)}
.dhm.inpage .dhm-top,.dhm.inpage .dhm-bottom{position:relative;left:auto;right:auto;top:auto;bottom:auto;margin:10px;box-shadow:none}
.dhm.inpage .dhm-top{height:auto;min-height:54px;flex-wrap:wrap;padding:8px 10px 8px 14px;row-gap:8px}
.dhm.inpage .dhm-bottom{height:auto;min-height:46px;padding:6px 12px}
.dhm.inpage .dhm-map{padding:8px 8px 4px}
.dhm.inpage .dhm-drawer{top:76px;max-height:min(460px,calc(100% - 100px))}

/* điện thoại */
.dhm.phone{display:flex;flex-direction:column}
.dhm.phone .dhm-top{position:relative;left:auto;right:auto;top:auto;margin:8px 8px 6px;height:auto;flex-wrap:wrap;padding:10px;gap:8px}
.dhm.phone .dhm-brand{width:100%}
.dhm.phone .dhm-brand span{white-space:normal}
.dhm.phone .dhm-kp{margin-left:0;width:100%;display:grid;grid-template-columns:repeat(4,1fr);gap:5px}
.dhm.phone .dhm-k{flex-wrap:wrap;gap:3px;padding:5px 7px}
.dhm.phone .dhm-k b{font-size:15px}
.dhm.phone .dhm-k small{width:100%;font-size:9px}
.dhm.phone .dhm-acts{width:100%}
.dhm.phone .dhm-acts .dhm-btn{min-height:40px}
.dhm.phone .dhm-acts .dhm-run{flex:1}
.dhm.phone .dhm-map{position:relative;flex:1;overflow-y:auto;min-height:0;padding:0 8px}
.dhm.phone .dhm-calls{position:relative;margin:0 8px 6px;display:flex;gap:6px;overflow-x:auto;scrollbar-width:none;flex-shrink:0;align-items:center}
.dhm.phone .dhm-calls::-webkit-scrollbar{display:none}
.dhm.phone .dhm-chip{min-height:36px}
.dhm.phone .dhm-foot{display:flex;gap:8px;align-items:center;margin:2px 8px 8px;flex-shrink:0}
.dhm.phone .dhm-drawer{position:fixed;left:8px;right:8px;top:auto;bottom:8px;width:auto;max-height:60vh;z-index:${FULL_Z + 10}}
.dhm.phone.full .dhm-map{overflow-y:auto}

/* chuyển động: chỉ khi bật nút VÀ máy không đặt giảm chuyển động */
@keyframes dhm-ping{0%{transform:scale(1);opacity:.75}100%{transform:scale(2.8);opacity:0}}
@keyframes dhm-breathe{0%,100%{opacity:.15}50%{opacity:.55}}
@keyframes dhm-beam{0%{transform:translateX(-160px);opacity:0}8%{opacity:1}92%{opacity:1}100%{transform:translateX(920px);opacity:0}}
@keyframes dhm-flash{0%{opacity:.25}15%{opacity:1;filter:brightness(1.7)}100%{opacity:1;filter:none}}
@keyframes dhm-blink{0%,100%{opacity:1}50%{opacity:.35}}
.dhm.anim .dhm-ping{transform-box:fill-box;transform-origin:center;animation:dhm-ping 2.4s cubic-bezier(.2,.6,.3,1) infinite}
.dhm.anim .dhm-ping.dhm-b{animation-delay:1.2s}
.dhm.anim .dhm-breathe{animation:dhm-breathe 3.2s ease-in-out infinite}
.dhm.anim .dhm-scan .dhm-beam{animation:dhm-beam 2s cubic-bezier(.4,0,.2,1) infinite}
.dhm.anim .dhm-scan .dhm-st,.dhm.anim .dhm-scan .dhm-lb{animation:dhm-flash 1s ease both;animation-delay:calc(var(--x) * 1.85ms)}
.dhm.anim .dhm-live{animation:dhm-blink 2.4s ease-in-out infinite}
@media (prefers-reduced-motion: reduce){
 .dhm .dhm-train,.dhm .dhm-ping,.dhm .dhm-breathe,.dhm .dhm-beam{display:none}
 .dhm .dhm-live,.dhm .dhm-st,.dhm .dhm-lb{animation:none}
 .dhm-core{transition:none}
}
`

interface Props {
  areas: DataHealthArea[]
  checks: DataHealthCheck[]
  /** Mốc bắt đầu lần kiểm đã xong gần nhất (ISO), null nếu chưa kiểm lần nào. */
  lastRunAt: string | null
  stale: boolean
  nextRunAt?: string
  totalOpen: number
  /** Có phép kiểm chạm trần số dòng: tổng và số của các bước là số tối thiểu (hiện dấu +). */
  anyTruncated?: boolean
  newCount: number
  /** Đang chạy "Kiểm ngay": hiện tia quét. */
  running: boolean
  onRun: () => void
  /** Bấm "Lọc N phép kiểm bên dưới" trong bảng chi tiết. */
  onFilter: (code: string) => void
}

function Spark({ trend, tone }: { trend: (number | null)[]; tone: 'R' | 'Y' | 'G' | 'X' }) {
  const sum = trendSummary(trend)
  if (!sum) return null
  const w = 120
  const h = 26
  const color = sum.dir > 0 ? 'var(--R)' : sum.dir < 0 ? 'var(--G)' : 'var(--tx2)'
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, margin: '6px 0 4px' }}>
      <svg width={w} height={h} aria-hidden="true">
        {sparkGaps(trend, w, h).map((g) => (
          <polyline key={g} points={g} fill="none" stroke={`var(--${tone})`} strokeWidth={1.5} strokeDasharray="3 3" opacity={0.45} strokeLinecap="round" />
        ))}
        <polyline points={sparkPoints(trend, w, h)} fill="none" stroke={`var(--${tone})`} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
      </svg>
      <span style={{ fontSize: 11.5, color: 'var(--tx2)' }}>
        7 ngày: <span style={{ color }}>{sum.text}</span>
      </span>
    </div>
  )
}

function Drawer({ area, checks, onClose, onFilter, no }: { area: DataHealthArea; checks: DataHealthCheck[]; onClose: () => void; onFilter: () => void; no: number | undefined }) {
  const tone = TONE_OF[area.status]
  const c = `var(--${tone})`
  const link = METRO_LINKS[area.code]
  const rows = checksOfArea(checks, area.code)
  const tot = Math.max(1, area.openCount)
  const kicker = no !== undefined ? `GA ${String(no).padStart(2, '0')}` : area.kind === 'BRANCH' ? 'NHÁNH' : 'HẠ TẦNG'
  return (
    <div className="dhm-hud dhm-drawer" role="dialog" aria-label={`Chi tiết: ${area.label}`}>
      <button type="button" className="dhm-x" aria-label="Đóng" onClick={onClose}>
        ×
      </button>
      <div style={{ font: '10.5px var(--mono)', letterSpacing: '.1em', color: c, paddingRight: 28 }}>
        {kicker} · {statusWord(area)}
      </div>
      <h4>{area.label}</h4>
      {link && link.from !== '—' && (
        <div style={{ color: 'var(--tx2)', margin: '4px 0 2px' }}>
          ← {link.from}
          <br />→ {link.to}
        </div>
      )}
      {link && link.from === '—' && <div style={{ color: 'var(--tx2)', margin: '4px 0 2px' }}>→ {link.to}</div>}
      {area.trend && area.trend.length > 0 && <Spark trend={area.trend} tone={tone} />}
      {area.checkCount === 0 ? (
        <div className="dhm-row">
          <span>Bước này chưa có phép kiểm tự động. Xám không có nghĩa là ổn hay lỗi.</span>
        </div>
      ) : (
        rows.map((r) => {
          const src = checks.find((k) => k.area === area.code && k.title === r.title)
          const failed = src?.lastCount === -1
          const notRun = src?.lastCount === null
          const col = failed ? 'var(--Y)' : r.count > 0 ? (r.severity === 'HIGH' ? 'var(--R)' : 'var(--Y)') : notRun ? 'var(--tx3)' : 'var(--G)'
          return (
            <div className="dhm-row" key={r.title}>
              <span style={{ flex: 1, minWidth: 0 }}>
                {r.title}{' '}
                <span style={{ font: '10.5px var(--mono)', color: 'var(--tx3)' }}>· {SEV_LABEL[r.severity]}</span>
                {r.count > 0 && (
                  <div className="dhm-bar">
                    <i style={{ width: `${Math.max(4, (r.count / tot) * 100)}%`, background: r.severity === 'HIGH' ? 'var(--R)' : 'var(--Y)' }} />
                  </div>
                )}
              </span>
              <span style={{ font: '12.5px var(--mono)', color: col, whiteSpace: 'nowrap' }}>{failed ? 'lỗi' : notRun ? 'chưa kiểm' : r.count > 0 ? `${fmt(r.count)}${src?.truncated ? '+' : ''}` : '✓'}</span>
            </div>
          )
        })
      )}
      {area.checkCount > 0 && (
        <button type="button" className="dhm-go" onClick={onFilter}>
          Lọc {area.checkCount} phép kiểm bên dưới
        </button>
      )}
    </div>
  )
}

export default function DataHealthMetroPanel({ areas, checks, lastRunAt, stale, nextRunAt, totalOpen, anyTruncated, newCount, running, onRun, onFilter }: Props) {
  const isMobile = useIsMobile()
  const [full, setFull] = useState(false)
  const [detail, setDetail] = useState<string | null>(null)
  const [motionPref, setMotionPref] = useState(readMotionPref)
  const [el, setEl] = useState<HTMLDivElement | null>(null)
  const [narrow, setNarrow] = useState(false)
  const reduced = useSyncExternalStore(subscribeReduced, readReduced, () => false)
  const motion = motionPref && !reduced

  // Bước đang mở bảng chi tiết (mất khỏi báo cáo mới thì bảng tự đóng).
  const detailArea = detail ? areas.find((a) => a.code === detail) ?? null : null
  const numbers = stationNo(areas)
  const layout = isMobile ? METRO_MOBILE : METRO_DESKTOP
  const { unplaced } = placeAreas(areas, layout)

  // Bề ngang khung quyết định ẩn chữ phụ ở số đếm (khung trong trang hẹp hơn màn hình).
  useEffect(() => {
    if (!el) return
    const ro = new ResizeObserver(() => setNarrow(el.clientWidth < NARROW_PX))
    ro.observe(el)
    return () => ro.disconnect()
  }, [el])

  // Toàn màn hình: khoá cuộn trang nền.
  useEffect(() => {
    if (!full) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [full])

  // Esc: đóng bảng chi tiết trước, lần nữa thoát toàn màn hình. Tab khi toàn màn hình: giữ focus trong lớp phủ (QA 22/12, L3).
  useEffect(() => {
    if (!full && !detailArea) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Tab' && full && el) {
        const items = Array.from(el.querySelectorAll<HTMLElement>('button:not([disabled]), [tabindex="0"]'))
        if (items.length === 0) return
        const first = items[0]
        const last = items[items.length - 1]
        const active = document.activeElement
        if (!el.contains(active)) {
          e.preventDefault()
          first.focus()
        } else if (e.shiftKey && active === first) {
          e.preventDefault()
          last.focus()
        } else if (!e.shiftKey && active === last) {
          e.preventDefault()
          first.focus()
        }
        return
      }
      if (e.key !== 'Escape') return
      if (detailArea) setDetail(null)
      else setFull(false)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [full, detailArea, el])

  // Vào / ra toàn màn hình: đưa focus vào nút phóng to / thu nhỏ (khung được dựng lại ở chỗ khác nên focus cũ mất - QA 22/12, L3).
  const zoomRef = useRef<HTMLButtonElement>(null)
  const wasFull = useRef(false)
  useEffect(() => {
    if (full !== wasFull.current) zoomRef.current?.focus()
    wasFull.current = full
  }, [full])

  // Giữ chỗ trong trang bằng đúng chiều cao khung lúc phóng to, để trang không nhảy cuộn (QA 22/12, L5).
  const [holdH, setHoldH] = useState(0)
  const toggleFull = () => {
    if (!full) setHoldH(el?.offsetHeight ?? 0)
    setFull((f) => !f)
  }

  const toggleMotion = useCallback(() => {
    const next = !motionPref
    setMotionPref(next)
    try {
      localStorage.setItem(MOTION_KEY, next ? 'on' : 'off')
    } catch {
      /* chặn storage: chỉ nhớ trong phiên này */
    }
  }, [motionPref])

  const select = (code: string) => setDetail((cur) => (cur === code ? null : code))
  const filter = (code: string) => {
    setFull(false)
    setDetail(null)
    onFilter(code)
  }

  const counts = { R: 0, Y: 0, G: 0, X: 0 }
  for (const a of areas) counts[TONE_OF[a.status]]++
  const calls = callList(areas)

  const statusText = running
    ? 'ĐANG KIỂM…'
    : !lastRunAt
      ? 'CHƯA KIỂM LẦN NÀO'
      : `${stale ? 'SỐ LIỆU CŨ' : 'CÒN MỚI'} · KIỂM ${runStampText(lastRunAt)}${nextRunAt ? ` · LƯỢT KẾ ${nextRunText(nextRunAt)}` : ''}`

  const kBox = (tone: 'R' | 'Y' | 'G' | 'X', label: string) => (
    <div className="dhm-k" title={label} key={tone}>
      <em style={{ color: `var(--${tone})` }} aria-hidden="true">{GLYPH[tone]}</em>
      <b style={{ color: `var(--${tone})` }}>{counts[tone]}</b>
      <small className="opt">{label}</small>
    </div>
  )

  const chipsEl = calls.length === 0 ? (
    <span className="dhm-none">Không có bước nào cần gọi</span>
  ) : (
    calls.map((a) => (
      <button type="button" key={a.code} className={`dhm-chip ${a.status === 'RED' ? 'hot' : ''} ${detail === a.code ? 'sel' : ''}`} onClick={() => select(a.code)}>
        <span className="d" style={{ background: `var(--${TONE_OF[a.status]})` }} />
        {a.label}
        <b style={{ color: a.status === 'RED' ? 'var(--tx)' : 'var(--Y)' }}>{a.openCount > 0 ? `${fmt(a.openCount)}${a.hasMore ? '+' : ''}` : 'lỗi'}</b>
      </button>
    ))
  )

  const motionBtn = (
    <button type="button" className="dhm-btn ghost" onClick={toggleMotion} disabled={reduced} aria-pressed={motion}>
      {reduced ? 'Chuyển động: tắt (theo máy)' : `Chuyển động: ${motionPref ? 'bật' : 'tắt'}`}
    </button>
  )

  const unplacedEl = unplaced.length > 0 && (
    <div className="dhm-unp">
      <span>Bước chưa có trên bản đồ:</span>
      {unplaced.map((a) => (
        <button type="button" key={a.code} className={`dhm-chip ${detail === a.code ? 'sel' : ''}`} onClick={() => select(a.code)}>
          <span className="d" style={{ background: `var(--${TONE_OF[a.status]})` }} />
          {a.label}
        </button>
      ))}
    </div>
  )

  const root = (
    <div
      ref={setEl}
      className={`dhm ${full ? 'full' : 'inpage'} ${isMobile ? 'phone' : ''} ${narrow ? 'narrow' : ''} ${motion ? 'anim' : ''}`}
      {...(full ? { role: 'dialog', 'aria-modal': true, 'aria-label': 'Bản đồ luồng toàn màn hình' } : {})}
    >
      <div className="dhm-hud dhm-top">
        <div className="dhm-brand">
          <b>SƠ ĐỒ LUỒNG</b>
          <span>
            <span className={`dhm-live ${stale || !lastRunAt ? 'stale' : ''}`} />
            {statusText}
          </span>
        </div>
        <div className="dhm-kp">
          {kBox('R', 'LỖI CAO')}
          {kBox('Y', 'CẦN XEM')}
          {kBox('G', 'ỔN')}
          {kBox('X', 'CHƯA GIÁM SÁT')}
          {!isMobile && (
            <div className="dhm-k" title="Tổng số dòng đang mở">
              <b>{fmt(totalOpen)}{anyTruncated ? '+' : ''}</b>
              <small>DÒNG MỞ</small>
              <small className="opt">· {fmt(newCount)} MỚI</small>
            </div>
          )}
        </div>
        <div className="dhm-acts">
          <button type="button" className="dhm-btn dhm-run" onClick={onRun} disabled={running}>
            {running ? 'Đang kiểm…' : '▶ Kiểm ngay'}
          </button>
          <button type="button" ref={zoomRef} className="dhm-btn ghost" onClick={toggleFull}>
            {full ? '⤡ Thu nhỏ' : isMobile ? '⤢' : '⤢ Toàn màn hình'}
          </button>
        </div>
      </div>
      {isMobile && <div className="dhm-calls">{chipsEl}</div>}
      <div className="dhm-map">
        <DataHealthMetroMap areas={areas} selected={detail} onSelect={select} mobile={isMobile} motion={motion} scanning={running} />
        {unplacedEl}
      </div>
      {isMobile ? (
        <div className="dhm-foot">{motionBtn}</div>
      ) : (
        <div className="dhm-hud dhm-bottom">
          <span className="dhm-lb2">CẦN GỌI</span>
          <div className="dhm-chips">{chipsEl}</div>
          <div className="dhm-lg">
            <span><i style={{ borderColor: 'var(--main)' }} />Luồng chính</span>
            <span><i style={{ borderColor: 'var(--sup)' }} />Vật tư</span>
            <span><i style={{ borderTopStyle: 'dotted', borderColor: 'var(--X)' }} />Chưa giám sát</span>
          </div>
          {motionBtn}
        </div>
      )}
      {detailArea && <Drawer area={detailArea} checks={checks} no={numbers.get(detailArea.code)} onClose={() => setDetail(null)} onFilter={() => filter(detailArea.code)} />}
    </div>
  )

  return (
    <div style={{ marginBottom: 12 }}>
      <style>{CSS}</style>
      {full ? (
        <>
          <div style={{ height: holdH }} aria-hidden="true" />
          {createPortal(root, document.body)}
        </>
      ) : (
        root
      )}
    </div>
  )
}
