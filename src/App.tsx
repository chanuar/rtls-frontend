import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { TEST_LAYOUT } from './config'
import { useStore } from './store'
import { Workspace } from './components/Workspace'
import { ConnectionBadge, ConnectionError, HeaderClock } from './components/TrackingView'
import type { Page } from './types'
import { ThemeToggle } from './components/ThemeToggle'

const PAGES = [
  ['plan', 'Plano'],
  ['insights', 'Análisis'],
  ['signal', 'Diagnóstico'],
  ['tag', 'Ficha del tag'],
] as const

function PageNavigation({ page, onNavigate }: { page: Page; onNavigate: (page: Page) => void }) {
  const nav = useRef<HTMLElement>(null)
  const indicator = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => {
    const node = nav.current
    if (!node) return
    const place = () => {
      const active = node.querySelector<HTMLElement>('[aria-current="page"]')
      if (!active || !indicator.current) return
      indicator.current.style.width = `${active.offsetWidth}px`
      indicator.current.style.transform = `translate(${active.offsetLeft}px, ${active.offsetTop}px)`
    }
    place()
    const observer = new ResizeObserver(place)
    observer.observe(node)
    return () => observer.disconnect()
  }, [page])
  return <nav ref={nav} className="page-navigation" aria-label="Navegación principal">
    <span ref={indicator} className="nav-indicator" aria-hidden="true" />
    {PAGES.map(([p, label]) => (
      <button key={p} type="button" onClick={() => onNavigate(p)} aria-current={page === p ? 'page' : undefined}>{label}</button>
    ))}
  </nav>
}

export default function App() {
  const [page, setPage] = useState<Page>('plan')
  useEffect(() => {
    void useStore.getState().init()
    return () => useStore.getState().stop()
  }, [])
  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="header-navigation">
          <div className="brand">
            <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M6 1h6v5h5v6h-5v5H6v-5H1V6h5z" fill="var(--color-accent)" /></svg>
            <h1>{TEST_LAYOUT ? 'Laboratorio UWB' : 'Farmacia RTLS'}</h1>
          </div>
          <PageNavigation page={page} onNavigate={setPage} />
        </div>
        <div className="header-status"><ConnectionBadge /><HeaderClock /><ThemeToggle /></div>
      </header>
      <ConnectionError />
      <Workspace page={page} onNavigate={setPage} />
    </div>
  )
}
