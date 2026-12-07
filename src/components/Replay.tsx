import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { positionAt } from '../lib/trajectory'
import { periodTimeFormatter } from '../lib/time'
import type { Sample } from '../types'

const SPEEDS = [1, 4, 16, 60]

export function useReplay(samples: Sample[], active = true) {
  const range = useMemo(() => {
    if (samples.length < 2) return null
    return {
      start: new Date(samples[0].ts).getTime(),
      end: new Date(samples[samples.length - 1].ts).getTime(),
    }
  }, [samples])

  const [previousRange, setPreviousRange] = useState(range)
  const [cursor, setCursor] = useState(range?.start ?? 0)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(16)
  const lastTick = useRef<number>(0)

  // Reset before children commit, so an old cursor cannot overwrite a first interaction.
  if (previousRange !== range) {
    setPreviousRange(range)
    setCursor(range?.start ?? 0)
    setPlaying(false)
  }

  useEffect(() => {
    if (!active) setPlaying(false)
  }, [active])

  useEffect(() => {
    if (!active || !playing || !range) return
    lastTick.current = performance.now()
    const id = window.setInterval(() => {
      const now = performance.now()
      const dt = now - lastTick.current
      lastTick.current = now
      setCursor(c => Math.min(c + dt * speed, range.end))
    }, 66)
    return () => window.clearInterval(id)
  }, [active, playing, speed, range])

  useEffect(() => {
    if (range && cursor >= range.end) setPlaying(false)
  }, [cursor, range])

  const marker = useMemo(() => positionAt(samples, cursor), [samples, cursor])

  return { range, cursor, setCursor, playing, setPlaying, speed, setSpeed, marker }
}

export type ReplayState = ReturnType<typeof useReplay>

const ReplayContext = createContext<ReplayState | null>(null)

export function ReplayProvider({ samples, active, children }: { samples: Sample[]; active: boolean; children: ReactNode }) {
  const replay = useReplay(samples, active)
  return <ReplayContext.Provider value={replay}>{children}</ReplayContext.Provider>
}

export function useReplayState(): ReplayState {
  const replay = useContext(ReplayContext)
  if (!replay) throw new Error('useReplayState requiere ReplayProvider')
  return replay
}

interface BarProps {
  replay: ReplayState
}

export function ReplayBar({ replay }: BarProps) {
  const { range, cursor, setCursor, playing, setPlaying, speed, setSpeed } = replay
  const formatter = useMemo(() => range ? periodTimeFormatter(range.start, range.end, 'medium') : null, [range])
  if (!range || !formatter) return null

  return (
    <div className="replay-controls">
      <button
        disabled={range.start === range.end}
        onClick={() => {
          if (!playing && cursor >= range.end) setCursor(range.start)
          setPlaying(!playing)
        }}
        aria-label={playing ? 'Pausar reproducción' : 'Reproducir jornada'}
        className="replay-play"
      >
        <span aria-hidden="true">{playing ? '❚❚' : '▶'}</span>
      </button>
      <span className="replay-time">{formatter.format(cursor)}</span>
      {range.start === range.end && <span className="note">Sin intervalo reproducible</span>}
      {!replay.marker && <span className="field-error">Sin datos en este intervalo</span>}
      <input
        type="range"
        disabled={range.start === range.end}
        aria-label="Posición temporal"
        aria-valuetext={new Date(cursor).toLocaleString('es-ES', { dateStyle: 'long', timeStyle: 'medium' })}
        min={range.start}
        max={range.end}
        step={1000}
        value={cursor}
        onChange={(e) => setCursor(Number(e.target.value))}
      />
      <span className="replay-time">{formatter.format(range.end)}</span>
      <div className="speed-group" role="group" aria-label="Velocidad">
        {SPEEDS.map((s) => (
          <button
            key={s}
            onClick={() => setSpeed(s)}
            aria-pressed={speed === s}
          >
            ×{s}
          </button>
        ))}
      </div>
    </div>
  )
}
