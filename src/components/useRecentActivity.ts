import { useEffect, useState } from 'react'
import { useStore } from '../store'
import { fetchPositions } from '../lib/api'
import { demoTrajectory } from '../lib/demo'
import { RECENT_WINDOW_MS, appendRecent } from '../lib/recent'
import type { Sample } from '../types'

export interface RecentActivity {
  samples: Record<string, Sample[]>
  loading: boolean
  failedTags: string[]
}

const EMPTY: RecentActivity = { samples: {}, loading: true, failedTags: [] }

async function loadRecent(tagIds: string[], demo: boolean, end: Date, signal: AbortSignal) {
  const start = new Date(end.getTime() - RECENT_WINDOW_MS)
  const results = await Promise.allSettled(tagIds.map(tag => demo
    ? Promise.resolve(demoTrajectory(tag, start, end))
    : fetchPositions(tag, start, end, signal)))
  const samples: Record<string, Sample[]> = {}
  const failedTags: string[] = []
  results.forEach((result, i) => {
    if (result.status === 'fulfilled') samples[tagIds[i]] = result.value
    else failedTags.push(tagIds[i])
  })
  return { samples, failedTags }
}

export function useRecentActivity(tagIds: string[], demo: boolean): RecentActivity {
  const [activity, setActivity] = useState<RecentActivity>(EMPTY)
  const tagKey = tagIds.join('\n')

  useEffect(() => {
    const ids = tagKey ? tagKey.split('\n') : []
    const controller = new AbortController()
    setActivity(EMPTY)
    loadRecent(ids, demo, new Date(), controller.signal).then(loaded => {
      if (controller.signal.aborted) return
      setActivity(current => {
        const samples = { ...loaded.samples }
        for (const [tag, live] of Object.entries(current.samples)) {
          for (const sample of live) samples[tag] = appendRecent(samples[tag] ?? [], sample, Date.now() - RECENT_WINDOW_MS)
        }
        return { samples, loading: false, failedTags: loaded.failedTags }
      })
    })
    return () => controller.abort()
  }, [tagKey, demo])

  useEffect(() => useStore.subscribe((state, previous) => {
    if (state.live === previous.live) return
    const changed = Object.values(state.live).filter(p => previous.live[p.tag] !== p)
    if (!changed.length) return
    setActivity(current => {
      const samples = { ...current.samples }
      const windowStart = Date.now() - RECENT_WINDOW_MS
      for (const p of changed) {
        samples[p.tag] = appendRecent(samples[p.tag] ?? [], { ts: p.ts, x: p.x, y: p.y, quality: p.quality, n_anchors: p.n_anchors }, windowStart)
      }
      return { ...current, samples }
    })
  }), [])

  return activity
}
