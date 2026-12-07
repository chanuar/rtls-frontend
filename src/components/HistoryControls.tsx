import type { CSSProperties } from 'react'
import { useStore } from '../store'
import { PeriodPicker, isValidPeriod, type Period } from './PeriodPicker'
import { TagPicker } from './ui'
import type { useHistory } from './useHistory'

export function HistoryControls({ period, setPeriod, history, showTags = true }: {
  period: Period; setPeriod: (period: Period) => void; history: ReturnType<typeof useHistory>; showTags?: boolean
}) {
  const tags = useStore(s => s.tags)
  const selectedTag = useStore(s => s.selectedTag)
  const select = useStore(s => s.select)
  return <>
    <div className="toolbar rise" style={{ '--i': 1 } as CSSProperties}>
      {showTags && <TagPicker tags={tags} selected={selectedTag} onSelect={select} />}
      <PeriodPicker value={period} onChange={setPeriod} />
      <button type="button" onClick={() => void history.loadRange()} disabled={history.loading || !selectedTag || !isValidPeriod(period)} className="primary-button">
        {history.loading ? 'Cargando…' : 'Cargar jornada'}
      </button>
    </div>
    {history.loadError && <p role="alert" className="field-error">{history.loadError}</p>}
  </>
}
