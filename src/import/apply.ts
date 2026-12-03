import { newId, nowIso } from '../domain/factory'
import { matchByName } from '../domain/names'
import type { Character, Contact } from '../domain/schema'
import type { Proposal } from './extract'

export type Choice = 'add' | 'update' | 'skip'
export const UPDATABLE = ['archetype', 'loyalty', 'connection', 'description'] as const
export type Updatable = (typeof UPDATABLE)[number]

export type Decision = Proposal & {
  choice: Choice
  /** Existing contacts with a similar name. */
  matches: string[]
  targetId: string | null
  /** What "update" may change. Name, favors and Notes are never touched. */
  take: Record<Updatable | 'pictures', boolean>
}

const isEmpty = (v: unknown) => v === null || v === ''

/** Ticked only where the existing contact has nothing that could be overwritten. */
export function defaultTake(p: Proposal, target: Contact | undefined): Decision['take'] {
  const take = (k: Updatable) => !!target && isEmpty(target[k]) && !isEmpty(p[k])
  return {
    archetype: take('archetype'),
    loyalty: take('loyalty'),
    connection: take('connection'),
    description: take('description'),
    pictures: !!target && !target.imageIds.length && p.pictures.length > 0,
  }
}

/** Likely duplicates default to "skip"; the player decides. */
export function decide(proposals: Proposal[], contacts: Contact[]): Decision[] {
  return proposals.map((p, i) => {
    const matches = matchByName(p.name, contacts)
    const twin = matchByName(p.name, proposals.slice(0, i)).length > 0
    return {
      ...p,
      flags: twin ? [...p.flags, 'Similar name earlier in this file.'] : p.flags,
      choice: matches.length || twin || !p.name.trim() ? 'skip' : 'add',
      matches: matches.map((m) => m.id),
      targetId: matches[0]?.id ?? null,
      take: defaultTake(p, matches[0]),
    }
  })
}

/** Applies reviewed decisions and records them for undo. `ids` maps picture keys to stored ids. */
export function applyImport(
  c: Character,
  decisions: Decision[],
  ids: Record<string, string>,
  source: string,
): { added: number; updated: number } {
  const added: Contact[] = []
  const updated: { contactId: string; before: Contact; after: Contact }[] = []
  for (const d of decisions) {
    const imageIds = d.pictures.flatMap((k) => ids[k] ?? [])
    if (d.choice === 'add') {
      const k: Contact = {
        id: newId(),
        name: d.name.trim(),
        archetype: d.archetype,
        connection: d.connection,
        loyalty: d.loyalty,
        favor: '',
        notes: '',
        description: d.description,
        imageIds,
        profileImageId: imageIds[0] ?? null,
      }
      c.contacts.push(k)
      added.push(structuredClone(k))
    } else if (d.choice === 'update') {
      const k = c.contacts.find((x) => x.id === d.targetId)
      if (!k) continue
      const before = structuredClone(k)
      if (d.take.archetype) k.archetype = d.archetype
      if (d.take.loyalty) k.loyalty = d.loyalty
      if (d.take.connection) k.connection = d.connection
      if (d.take.description) k.description = d.description
      if (d.take.pictures && imageIds.length) {
        // Pictures are added alongside existing ones, never in place of them.
        k.imageIds = [...k.imageIds, ...imageIds]
        k.profileImageId ??= imageIds[0]!
      }
      updated.push({ contactId: k.id, before, after: structuredClone(k) })
    }
  }
  if (added.length || updated.length)
    c.contactImport = { id: newId(), at: nowIso(), source, added, updated }
  return { added: added.length, updated: updated.length }
}

const same = (a: Contact, b: Contact) =>
  (Object.keys(b) as (keyof Contact)[]).every(
    (key) => JSON.stringify(a[key]) === JSON.stringify(b[key]),
  )

/**
 * Reverses the last import. Anything the player has edited since is kept and
 * reported instead of being reverted.
 */
export function undoImport(c: Character): string[] {
  const log = c.contactImport
  if (!log) return []
  const kept: string[] = []
  for (const a of log.added) {
    const k = c.contacts.find((x) => x.id === a.id)
    if (!k) continue
    if (same(k, a)) c.contacts = c.contacts.filter((x) => x.id !== a.id)
    else kept.push(`${k.name || 'Unnamed contact'} was edited after the import, so it was kept.`)
  }
  for (const u of log.updated) {
    const k = c.contacts.find((x) => x.id === u.contactId)
    if (!k) continue
    for (const key of [...UPDATABLE, 'profileImageId'] as const) {
      if (u.before[key] === u.after[key]) continue
      if (k[key] === u.after[key]) Object.assign(k, { [key]: u.before[key] })
      else kept.push(`${k.name}: ${key} was changed after the import and was left as it is.`)
    }
    const imported = u.after.imageIds.filter((id) => !u.before.imageIds.includes(id))
    k.imageIds = k.imageIds.filter((id) => !imported.includes(id))
    if (k.profileImageId && !k.imageIds.includes(k.profileImageId))
      k.profileImageId = k.imageIds[0] ?? null
  }
  c.contactImport = null
  return kept
}
