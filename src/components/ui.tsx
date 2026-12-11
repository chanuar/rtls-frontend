import { forwardRef, type CSSProperties, type ReactNode } from 'react'
import { tagColor } from '../config'
import type { TagInfo } from '../types'

export function tagName(tag: TagInfo | undefined): string {
  return tag?.employee?.trim() || tag?.id || 'Sin tag'
}

export function initials(name: string): string {
  const words = name.replace(/[^\p{L}\p{N}\s]/gu, ' ').trim().split(/\s+/).filter(Boolean)
  if (!words.length) return '?'
  return (words.length === 1 ? words[0].slice(0, 2) : words[0][0] + words[1][0]).toUpperCase()
}

export const PageHead = forwardRef<HTMLHeadingElement, {
  eyebrow: ReactNode; title: ReactNode; description?: ReactNode; children?: ReactNode
}>(function PageHead({ eyebrow, title, description, children }, ref) {
  return <div className="page-head rise">
    <div>
      <p className="eyebrow">{eyebrow}</p>
      <h2 ref={ref} tabIndex={-1}>{title}</h2>
      {description && <p className="page-description">{description}</p>}
    </div>
    {children}
  </div>
})

export function TagPicker({ tags, selected, onSelect, label = 'Tag' }: {
  tags: TagInfo[]; selected: string | null; onSelect: (tag: string) => void; label?: string
}) {
  const ids = tags.map(t => t.id)
  if (!tags.length) return null
  return <div className="seg" role="group" aria-label={label}>
    {tags.map(t => <button key={t.id} type="button" aria-pressed={t.id === selected} onClick={() => onSelect(t.id)}>
      <i className="swatch" style={{ background: tagColor(t.id, ids) }} aria-hidden="true" />{tagName(t)}
    </button>)}
  </div>
}

export function MeterRow({ label, value, share, color }: { label: ReactNode; value: ReactNode; share: number; color: string }) {
  return <div className="meter-row">
    <div className="meter-label"><span>{label}</span><b>{value}</b></div>
    <div className="meter" aria-hidden="true"><i style={{ background: color, transform: `scaleX(${Math.max(0, Math.min(1, share))})` }} /></div>
  </div>
}

export function Card({ title, sub, actions, children, className = '', style, label }: {
  title?: ReactNode; sub?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; style?: CSSProperties; label?: string
}) {
  return <section className={`card rise ${className}`} style={style} aria-label={label}>
    {(title || actions) && <div className="card-bar">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">{title && <h3>{title}</h3>}{sub && <span className="card-sub">{sub}</span>}</div>
      {actions}
    </div>}
    {children}
  </section>
}

export const percentFormat = new Intl.NumberFormat('es-ES', { style: 'percent', maximumFractionDigits: 0 })
export const clockFormat = new Intl.DateTimeFormat('es-ES', { timeStyle: 'medium' })
export const shortClock = new Intl.DateTimeFormat('es-ES', { hour: '2-digit', minute: '2-digit' })

export function periodLabel(start: Date, end: Date): string {
  if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime())) return 'Periodo pendiente'
  const sameDay = start.toDateString() === end.toDateString()
  const day = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short' })
  return sameDay ? `${day.format(start)} · ${shortClock.format(start)} a ${shortClock.format(end)}`
    : `${day.format(start)} a ${day.format(end)}`
}

const decimals2 = new Intl.NumberFormat('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const integer = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 0 })
const kilometres = new Intl.NumberFormat('es-ES', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

export const fmtMetres = (value: number) => `${decimals2.format(value)} m`
export const fmtCount = (value: number) => integer.format(value)
export const fmtPosition = (x: number, y: number) => `${decimals2.format(x)} · ${decimals2.format(y)}`
export const distanceParts = (metres: number): [string, string] => metres < 1000 ? [integer.format(metres), 'm'] : [kilometres.format(metres / 1000), 'km']
export const fmtDistance = (metres: number) => distanceParts(metres).join(' ')

export function withPeriod(text: string): string {
  return /[.!?…]$/.test(text) ? text : `${text}.`
}

export function sameDay(start: Date, end: Date): boolean {
  return start.toDateString() === end.toDateString()
}
