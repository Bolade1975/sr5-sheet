import { newId, nowIso } from './factory'
import { migrateCharacter } from './migrations'
import type { Character } from './schema'

/** JSON export/import formats (for the player's own backups — never sent anywhere). */
export const CHARACTER_FORMAT = 'sr5-sheet/character'
export const BACKUP_FORMAT = 'sr5-sheet/backup'
/** 2: files carry the pictures the characters refer to. Version 1 files still import. */
export const TRANSFER_VERSION = 2
export const CONTACTS_FORMAT = 'sr5-sheet/contacts'

export type CharacterFile = {
  format: typeof CHARACTER_FORMAT
  formatVersion: number
  exportedAt: string
  character: Character
  images: Record<string, string>
}
export type BackupFile = {
  format: typeof BACKUP_FORMAT
  formatVersion: number
  exportedAt: string
  characters: Character[]
  images: Record<string, string>
}

/** Every picture id the characters refer to, including those kept for import undo. */
export function referencedImageIds(cs: Character[]): string[] {
  const ids = new Set<string>()
  for (const c of cs) {
    const log = c.contactImport
    const contacts = [
      ...c.contacts,
      ...(log ? log.updated.flatMap((u) => [u.before, u.after]) : []),
      ...(log ? log.added : []),
    ]
    for (const k of contacts) for (const id of k.imageIds) ids.add(id)
  }
  return [...ids]
}

const IMAGE_DATA_URL = /^data:image\/(jpeg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/

export function isImageDataUrl(v: unknown): v is string {
  return typeof v === 'string' && IMAGE_DATA_URL.test(v)
}

export function exportCharacter(c: Character, images: Record<string, string> = {}): CharacterFile {
  return {
    format: CHARACTER_FORMAT,
    formatVersion: TRANSFER_VERSION,
    exportedAt: nowIso(),
    character: c,
    images,
  }
}

export function exportBackup(cs: Character[], images: Record<string, string> = {}): BackupFile {
  return {
    format: BACKUP_FORMAT,
    formatVersion: TRANSFER_VERSION,
    exportedAt: nowIso(),
    characters: cs,
    images,
  }
}

export type ParsedImport = {
  kind: 'character' | 'backup'
  characters: Character[]
  /** Per-entry problems; entries listed here were NOT included. */
  errors: string[]
  images: Record<string, string>
}

/** Parses and fully validates an import file. Nothing is written here. */
export function parseImport(
  text: string,
): { ok: true; value: ParsedImport } | { ok: false; error: string } {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return { ok: false, error: 'The file is not valid JSON.' }
  }
  if (typeof data !== 'object' || data === null) return { ok: false, error: 'Unrecognised file.' }
  const d = data as Record<string, unknown>
  const fv = typeof d.formatVersion === 'number' ? d.formatVersion : 0
  if (fv > TRANSFER_VERSION) return { ok: false, error: 'File was made by a newer app version.' }
  if (d.format === CONTACTS_FORMAT)
    return {
      ok: false,
      error: 'This is a contacts file. Open a character and use Social → Import contacts.',
    }
  const images: Record<string, string> = {}
  if (typeof d.images === 'object' && d.images !== null)
    for (const [k, v] of Object.entries(d.images)) if (isImageDataUrl(v)) images[k] = v
  const missing = (cs: Character[]) => {
    const n = referencedImageIds(cs).filter((id) => !images[id]).length
    return n ? [`${n} picture(s) are missing or unreadable in this file.`] : []
  }
  if (d.format === CHARACTER_FORMAT) {
    const r = migrateCharacter(d.character)
    if (!r.ok) return { ok: false, error: r.error }
    const characters = [r.character]
    return {
      ok: true,
      value: { kind: 'character', characters, errors: missing(characters), images },
    }
  }
  if (d.format === BACKUP_FORMAT) {
    if (!Array.isArray(d.characters)) return { ok: false, error: 'Backup has no character list.' }
    const characters: Character[] = []
    const errors: string[] = []
    d.characters.forEach((raw: unknown, i: number) => {
      const r = migrateCharacter(raw)
      if (r.ok) characters.push(r.character)
      else errors.push(`Entry ${i + 1}: ${r.error}`)
    })
    if (characters.length === 0) return { ok: false, error: errors[0] ?? 'Backup is empty.' }
    errors.push(...missing(characters))
    return { ok: true, value: { kind: 'backup', characters, errors, images } }
  }
  return { ok: false, error: 'This is not an SR5 Runner Sheet export or backup file.' }
}

export type ImportChoice = 'copy' | 'replace' | 'skip'

export type ImportPlanItem = {
  incoming: Character
  existing: Character | null
  choice: ImportChoice
}

/** Default plan: new ids are added; conflicts default to "copy" so nothing is overwritten by accident. */
export function planImport(incoming: Character[], existing: Character[]): ImportPlanItem[] {
  return incoming.map((c) => {
    const ex = existing.find((e) => e.id === c.id) ?? null
    return { incoming: c, existing: ex, choice: ex ? 'copy' : 'replace' }
  })
}

/** Turns a plan into the records to write. "copy" gets a fresh id and a marked name. */
export function resolveImport(plan: ImportPlanItem[]): Character[] {
  const out: Character[] = []
  for (const item of plan) {
    if (item.choice === 'skip') continue
    if (item.choice === 'copy' && item.existing) {
      out.push({
        ...item.incoming,
        id: newId(),
        identity: {
          ...item.incoming.identity,
          name: `${item.incoming.identity.name || 'Runner'} (imported)`,
        },
        updatedAt: nowIso(),
      })
    } else out.push(item.incoming)
  }
  return out
}

export function safeFilename(name: string): string {
  return (
    (name || 'runner')
      .replace(/[^\w\- ]+/g, '')
      .trim()
      .replace(/\s+/g, '-')
      .slice(0, 60) || 'runner'
  )
}
