/** Offline, illustrative data for the interactive extension gallery. */
import type { IntroLocale } from './extension-illustrations.ts'
import { uiExamples } from './locales.ts'

const ranges = {
  traffic: { min: 0, max: 6, initial: 4 },
  budget: { min: 0, max: 60, initial: 35 },
  moon: { min: 0, max: 8, initial: 3 },
  flight: { min: 10, max: 80, initial: 40 },
}

type Example = keyof typeof ranges

/** @returns Localized gallery entries in display order. */
export function intelligentUiExamples(locale: IntroLocale) {
  return (Object.keys(ranges) as Example[]).map(id => ({ id, ...uiExamples[locale][id], range: ranges[id] }))
}

const ink = 'var(--dsw-alias-label-primary)'
const muted = 'var(--dsw-alias-label-secondary)'
const rule = 'var(--dsw-alias-border-l2)'
const blue = 'var(--dsw-alias-brand-primary)'
const teal = '#12b8a1'
const gold = '#eea442'

function traffic(locale: IntroLocale, day: number) {
  const { days, current, previous } = uiExamples[locale].traffic
  const now = [32, 48, 42, 64, 86, 71, 78]
  const last = [24, 39, 31, 48, 51, 42, 57]
  const x = (i: number) => 48 + i * 75
  const y = (v: number) => 196 - v * 1.52
  return <>
    {[0, 50, 100].map(n => <g key={n}>
      <path d={`M42 ${y(n)}H510`} stroke={rule} />
      <text x="32" y={y(n) + 5} textAnchor="end" fill={muted}>{n}</text>
    </g>)}
    <path d={`M${x(day)} 40V196`} stroke={muted} strokeDasharray="3 5" />
    {[now, last].map((data, index) => {
      const points = data.map((v, i) => `${x(i)},${y(v)}`).join(' ')
      const color = index === 0 ? blue : teal
      return <g key={index}>
        <circle cx={46 + 240 * index} cy="18" r="5" fill={color} />
        <text x={60 + 240 * index} y="23">{index === 0 ? current : previous} · {data[day]}</text>
        {index === 0 && <polygon points={`48,196 ${points} 498,196`} fill={blue} opacity=".09" />}
        <polyline points={points} stroke={color} strokeWidth="3" strokeLinejoin="round" fill="none" strokeDasharray={index ? '7 4' : undefined} />
        {data.map((v, i) => <circle key={i} cx={x(i)} cy={y(v)} r={i === day ? 6 : 3} fill={color} />)}
      </g>
    })}
    {days.map((d, i) => <text key={d} x={x(i)} y="220" textAnchor="middle" fill={day === i ? ink : muted}>{d}</text>)}
  </>
}

function budget(locale: IntroLocale, saving: number) {
  const { parts, total } = uiExamples[locale].budget
  const shares = [40, 60 - saving, saving]
  return <>
    {shares.map((share, i) => {
      const color = [blue, gold, teal][i]
      const offset = shares.slice(0, i).reduce((a, b) => a + b, 0)
      return <g key={i}>
        {share > 0 && <circle cx="133" cy="116" r="83" transform="rotate(-90 133 116)" fill="none" stroke={color}
          strokeWidth="26" pathLength="100" strokeDasharray={`${share} ${100 - share}`} strokeDashoffset={-offset} />}
        <circle cx="273" cy={68 + 48 * i} r="6" fill={color} />
        <text x="289" y={73 + 48 * i}>{parts[i]}</text>
        <text x="502" y={73 + 48 * i} textAnchor="end">{share}% · ¥{share * 100}</text>
      </g>
    })}
    <text x="133" y="106" textAnchor="middle" fill={muted}>{total}</text>
    <text x="133" y="137" textAnchor="middle" fontSize="23">¥10,000</text>
  </>
}

function moon(locale: IntroLocale, phase: number) {
  const { phases, lit } = uiExamples[locale].moon
  const angle = phase * Math.PI / 4
  const fraction = (1 - Math.cos(angle)) / 2
  const limb = phase === 2 || phase === 6 ? 0 : Math.abs(Math.cos(angle)) * 63
  const light = '#ffe2a1'
  return <>
    <rect width="540" height="232" rx="12" fill="#121c36" />
    {Array.from({ length: 42 }, (_, i) => <circle key={i} cx={12 + (i * 179) % 515} cy={10 + (i * i * 13) % 210} r={i % 3 ? 1 : 1.6} fill="#dae5ff" opacity=".46" />)}
    <circle cx="135" cy="116" r="84" stroke="#68789f" fill="none" strokeDasharray="3 4" />
    <circle cx="135" cy="116" r="27" fill="#5f98ef" />
    <path d="M113 103l14-9 13 7-5 12-12 1-2 12-11-3zm34 8 12 5-8 15-11 5-3-16z" fill="#85dfc9" />
    {[81, 116, 151].map(y => <path key={y} d={`M271 ${y}h-36l6-5m-6 5 6 5`} stroke={light} strokeWidth="2" fill="none" />)}
    <g transform={`translate(${135 + 84 * Math.cos(angle)} ${116 - 84 * Math.sin(angle)})`}>
      <circle r="12" fill="#546384" /><path d="M0 -12a12 12 0 0 1 0 24Z" fill={light} />
    </g>
    <g transform={`translate(403 95) scale(${phase > 4 ? -1 : 1} 1)`}>
      <circle r="63" fill="#354364" />
      {phase > 0 && phase < 8 && <path d={`M0 -63A63 63 0 0 1 0 63A${limb} 63 0 0 ${fraction > .5 ? 1 : 0} 0 -63Z`} fill={light} />}
    </g>
    <text x="403" y="187" textAnchor="middle" fill="white" fontSize="19">{phases[phase % 8]}</text>
    <text x="403" y="211" textAnchor="middle" fill="#c7d6f5">{lit} {Math.round(fraction * 100)}%</text>
  </>
}

function flight(locale: IntroLocale, degrees: number) {
  const { distance, height } = uiExamples[locale].flight
  const a = degrees * Math.PI / 180
  const range = 400 * Math.sin(2 * a) / 9.81
  const peak = 200 * Math.sin(a) ** 2 / 9.81
  const end = 42 + range * 10.8
  const apex = 196 - peak * 7.2
  return <>
    <text x="30" y="26">{distance} · {range.toFixed(1)} m</text>
    <text x="505" y="26" textAnchor="end">{height} · {peak.toFixed(1)} m</text>
    {[0, 10, 20, 30, 40].map(n => <g key={n}>
      <path d={`M${42 + n * 10.8} 48V196`} stroke={rule} strokeDasharray="4 5" />
      <text x={42 + n * 10.8} y="219" textAnchor="middle" fill={muted}>{n} m</text>
    </g>)}
    <path d="M26 196H510" stroke={muted} />
    <path d={`M42 196Q${(42 + end) / 2} ${2 * apex - 196} ${end} 196`} stroke={blue} strokeWidth="3" fill="none" />
    <circle cx="42" cy="196" r="5" fill={blue} />
    <circle cx={(42 + end) / 2} cy={apex} r="6" fill={gold} />
    <circle cx={end} cy="196" r="6" fill={teal} />
  </>
}

const drawings = { traffic, budget, moon, flight }

/** Render the same sample and selection in the embedded and enlarged views. */
export function IntelligentUiExample({ id, locale, value }: { id: Example; locale: IntroLocale; value: number }) {
  return <svg viewBox="0 0 540 232" role="img" aria-label={uiExamples[locale][id].label} fill={ink} fontSize="16">
    {drawings[id](locale, value)}
  </svg>
}
