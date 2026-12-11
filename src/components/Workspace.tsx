import { useEffect, useMemo, useRef, useState } from 'react'
import { useStore } from '../store'
import { InsightsPage } from './Insights'
import { todayPeriod, type Period } from './PeriodPicker'
import { PlanPage } from './PlanPage'
import { ReplayProvider } from './Replay'
import type { Mode, Page } from '../types'
import { useHistory } from './useHistory'
import { SignalDiagnostics } from './SignalDiagnostics'
import { TagProfile } from './TagProfile'

export function Workspace({ page, onNavigate }: { page: Page; onNavigate: (page: Page) => void }) {
  const demo = useStore(s => s.status === 'demo')
  const tags = useStore(s => s.tags)
  const selectedTag = useStore(s => s.selectedTag)
  const [mode, setMode] = useState<Mode>('live')
  const [showHeat, setShowHeat] = useState(false)
  const [period, setPeriod] = useState<Period>(todayPeriod)
  const title = useRef<HTMLHeadingElement>(null)
  const main = useRef<HTMLElement>(null)
  const previousPage = useRef(page)

  const history = useHistory({ selectedTag, period, demo, showHeat, autoLoad: page === 'signal' || page === 'tag' || mode === 'replay' || showHeat })
  const tagIds = useMemo(() => tags.map((t) => t.id), [tags])
  const tag = tags.find(t => t.id === selectedTag)
  useEffect(() => {
    if (previousPage.current !== page) main.current?.querySelector<HTMLElement>('h2')?.focus()
    previousPage.current = page
  }, [page])
  const previousMode = useRef(mode)
  useEffect(() => {
    if (previousMode.current !== mode) title.current?.focus()
    previousMode.current = mode
  }, [mode])
  function openMap(nextMode: Mode) {
    setMode(nextMode)
    onNavigate('plan')
  }

  return (
    <ReplayProvider samples={history.trajectory} active={page === 'plan' && mode === 'replay'}>
    <main ref={main} className="main-content" key={page}>
      {page === 'plan' ? (
        <PlanPage mode={mode} setMode={setMode} period={period} setPeriod={setPeriod} history={history}
          showHeat={showHeat} setShowHeat={setShowHeat} titleRef={title} />
      ) : page === 'signal' ? (
        <SignalDiagnostics tag={tag} period={period} setPeriod={setPeriod} history={history} />
      ) : page === 'tag' ? (
        <TagProfile tag={tag} period={period} setPeriod={setPeriod} history={history}
          onOpenMap={openMap} onOpenSignal={() => onNavigate('signal')} />
      ) : (
        <InsightsPage status={demo ? 'demo' : 'online'} tags={tags} tagIds={tagIds} period={period} setPeriod={setPeriod} />
      )}
    </main>
    </ReplayProvider>
  )
}
