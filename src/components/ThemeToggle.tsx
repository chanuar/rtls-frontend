import { useEffect, useId, useRef, useState, type CSSProperties, type MouseEvent } from 'react'
import { createPortal, flushSync } from 'react-dom'

type Theme = 'light' | 'dark'

const LABEL: Record<Theme, string> = { light: 'Claro', dark: 'Oscuro' }
const DARK_SCHEME = '(prefers-color-scheme: dark)'
const REVEAL_MS = 600
const EASE_OUT = 'cubic-bezier(0.23, 1, 0.32, 1)'
const FORWARD_CLICK_MS = 1000

type Pulse = { id: number, x: number, y: number, radius: number }

function chosenTheme(): Theme | null {
  const theme = document.documentElement.dataset.theme
  return theme === 'light' || theme === 'dark' ? theme : null
}

function readTheme(): Theme {
  return chosenTheme() ?? (window.matchMedia(DARK_SCHEME).matches ? 'dark' : 'light')
}

function storeTheme(theme: Theme) {
  try {
    localStorage.setItem('rtls-theme', theme)
  } catch (error) {
    // La selección sigue activa aunque el navegador no permita guardarla.
    if (!(error instanceof DOMException && ['SecurityError', 'QuotaExceededError'].includes(error.name))) throw error
  }
}

function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function keepPageInteractive(transition: ViewTransition) {
  const listening = new AbortController()
  document.addEventListener('pointerdown', () => {
    transition.skipTransition()
    const forwarding = new AbortController()
    document.addEventListener('click', event => {
      forwarding.abort()
      if (event.target !== document.documentElement) return
      const target = document.elementFromPoint(event.clientX, event.clientY)
      if (!target || target === document.documentElement) return
      event.stopImmediatePropagation()
      target.closest<HTMLElement>('button, input, select, textarea, a[href], [tabindex]')?.focus()
      target.dispatchEvent(new PointerEvent('click', event))
    }, { capture: true, signal: forwarding.signal })
    setTimeout(() => forwarding.abort(), FORWARD_CLICK_MS)
  }, { capture: true, once: true, signal: listening.signal })
  transition.finished.finally(() => listening.abort())
  transition.updateCallbackDone.catch(() => {})
}

export function ThemeToggle() {
  const [theme, setTheme] = useState(readTheme)
  const [pulse, setPulse] = useState<Pulse | null>(null)
  const maskId = useId()
  const next: Theme = theme === 'light' ? 'dark' : 'light'

  useEffect(() => {
    const scheme = window.matchMedia(DARK_SCHEME)
    const follow = () => { if (!chosenTheme()) setTheme(readTheme()) }
    scheme.addEventListener('change', follow)
    return () => scheme.removeEventListener('change', follow)
  }, [])

  function apply(value: Theme) {
    document.documentElement.dataset.theme = value
    setTheme(value)
    storeTheme(value)
  }

  function cycle(event: MouseEvent<HTMLButtonElement>) {
    const value = next
    if (prefersReducedMotion() || !document.startViewTransition) {
      apply(value)
      return
    }
    const box = event.currentTarget.getBoundingClientRect()
    const x = box.left + box.width / 2
    const y = box.top + box.height / 2
    const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))
    const transition = document.startViewTransition(() => flushSync(() => {
      apply(value)
      setPulse({ id: performance.now(), x, y, radius })
    }))
    keepPageInteractive(transition)
    transition.ready.then(() => {
      document.documentElement.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
        { duration: REVEAL_MS, easing: EASE_OUT, pseudoElement: '::view-transition-new(root)' },
      )
    }, () => {})
  }

  const description = `Tema: ${LABEL[theme]}. Cambiar a ${LABEL[next]}`
  return <>
    <button type="button" className="theme-toggle" data-choice={theme} aria-label={description} title={description} onClick={cycle}>
      <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
        <defs>
          <mask id={maskId}>
            <rect x="-4" y="-4" width="32" height="32" fill="#fff" />
            <circle className="theme-cut" cx="24" cy="2" r="4.2" fill="#000" />
          </mask>
        </defs>
        <g fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          {['M12 1.5v2.5', 'M19.4 4.6l-1.8 1.8', 'M22.5 12H20', 'M19.4 19.4l-1.8-1.8', 'M12 22.5V20', 'M4.6 19.4l1.8-1.8', 'M1.5 12H4', 'M4.6 4.6l1.8 1.8']
            .map((path, i) => <path key={path} className="theme-ray" style={{ '--i': i } as CSSProperties} d={path} />)}
        </g>
        <circle className="theme-core" cx="12" cy="12" r="5" fill="currentColor" mask={`url(#${maskId})`} />
      </svg>
    </button>
    {pulse && createPortal(<ThemePulse key={pulse.id} pulse={pulse} onDone={() => setPulse(current => current === pulse ? null : current)} />, document.body)}
  </>
}

const RINGS = [
  { width: 2, opacity: 1, reach: 1, delay: 0, duration: REVEAL_MS },
  { width: 1, opacity: 0.6, reach: 0.43, delay: 90, duration: REVEAL_MS },
  { width: 1, opacity: 0.35, reach: 0.31, delay: 180, duration: REVEAL_MS },
]

function ThemePulse({ pulse, onDone }: { pulse: Pulse, onDone: () => void }) {
  const remaining = useRef(RINGS.length)
  function start(ring: SVGCircleElement | null, index: number) {
    if (!ring || ring.getAnimations().length) return
    const { reach, delay, duration } = RINGS[index]
    const end = index === 0 ? pulse.radius - 2 : pulse.radius * reach
    ring.animate(
      [{ r: '0px', opacity: 1 }, { opacity: 1, offset: 0.75 }, { r: `${end}px`, opacity: 0 }],
      { duration, delay, easing: EASE_OUT, fill: 'forwards' },
    ).finished.then(() => {
      remaining.current -= 1
      if (remaining.current === 0) onDone()
    }, () => {})
  }
  return <svg className="theme-pulse" aria-hidden="true">
    {RINGS.map((ring, index) => <circle key={index} ref={node => start(node, index)} cx={pulse.x} cy={pulse.y} r="0"
      fill="none" stroke="var(--color-accent)" strokeWidth={ring.width} strokeOpacity={ring.opacity} />)}
  </svg>
}
