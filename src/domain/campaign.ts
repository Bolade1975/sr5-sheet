import { newId, nowIso } from './factory'
import { normalizeName } from './names'
import type { CampaignEntry } from './schema'

export function newEntry(chapterId: string | null = null): CampaignEntry {
  return {
    id: newId(),
    title: '',
    session: '',
    date: '',
    gameDate: '',
    chapterId,
    content: '',
    tags: [],
    mentions: [],
    createdAt: nowIso(),
  }
}

/**
 * Suggests a chronological position for one dated entry: right after the last
 * other entry dated on or before it. Undated entries stay where they are, and
 * the order of all other entries is never changed.
 */
export function placeByDate(entries: readonly CampaignEntry[], id: string): CampaignEntry[] {
  const entry = entries.find((e) => e.id === id)
  if (!entry || !entry.date) return [...entries]
  const rest = entries.filter((e) => e.id !== id)
  if (!rest.some((e) => e.date)) return [...entries]
  let at = -1
  rest.forEach((e, i) => {
    if (e.date && e.date <= entry.date) at = i
  })
  if (at === -1) at = rest.findIndex((e) => e.date) - 1
  return [...rest.slice(0, at + 1), entry, ...rest.slice(at + 1)]
}

/** Swaps an entry with its neighbour within `scope` (e.g. one chapter). */
export function moveEntry(
  entries: readonly CampaignEntry[],
  id: string,
  step: -1 | 1,
  scope: (e: CampaignEntry) => boolean = () => true,
): CampaignEntry[] {
  const out = [...entries]
  const from = out.findIndex((e) => e.id === id)
  if (from < 0) return out
  let to = from + step
  while (to >= 0 && to < out.length && !scope(out[to]!)) to += step
  if (to < 0 || to >= out.length) return out
  ;[out[from], out[to]] = [out[to]!, out[from]!]
  return out
}

export type EntryFilter = {
  query: string
  /** null = every chapter, '' = entries without a chapter. */
  chapterId: string | null
  tag: string
  session: string
}

export const NO_FILTER: EntryFilter = { query: '', chapterId: null, tag: '', session: '' }

export function filterEntries(entries: readonly CampaignEntry[], f: EntryFilter): CampaignEntry[] {
  const q = normalizeName(f.query)
  return entries.filter(
    (e) =>
      (!q || normalizeName(`${e.title}\n${e.content}`).includes(q)) &&
      (f.chapterId === null || (e.chapterId ?? '') === f.chapterId) &&
      (!f.tag || e.tags.includes(f.tag)) &&
      (!f.session || sessionLabel(e) === f.session),
  )
}

/** Session label, or the real date when no session is given. */
export function sessionLabel(e: CampaignEntry): string {
  return e.session.trim() || e.date
}
