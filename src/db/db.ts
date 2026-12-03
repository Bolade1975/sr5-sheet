import Dexie, { type EntityTable } from 'dexie'
import { newId, nowIso } from '../domain/factory'
import { migrateCharacter } from '../domain/migrations'
import type { Character } from '../domain/schema'

/**
 * Local IndexedDB storage (own database name — separate from other apps on
 * the same origin). Rows store the full character JSON plus a few indexed
 * columns. Migration of old records happens on read via migrateCharacter, so
 * stored data is never lost when the model grows.
 */
export type CharacterRow = {
  id: string
  name: string
  updatedAt: string
  data: unknown
}

/**
 * Pictures live in their own table so that autosave does not rewrite them on
 * every keystroke. Rows are immutable: a changed picture gets a new id, so
 * duplicated characters can safely share them.
 */
export type ImageRow = { id: string; dataUrl: string; createdAt: string }

export class SheetDb extends Dexie {
  characters!: EntityTable<CharacterRow, 'id'>
  images!: EntityTable<ImageRow, 'id'>
  constructor(name = 'sr5-runner-sheet') {
    super(name)
    this.version(1).stores({ characters: 'id, name, updatedAt' })
    this.version(2).stores({ images: 'id' })
  }
}

export const db = new SheetDb()

export type LoadedCharacter = { character: Character } | { id: string; error: string }

export async function listCharacters(database: SheetDb = db): Promise<LoadedCharacter[]> {
  const rows = await database.characters.orderBy('updatedAt').reverse().toArray()
  return rows.map((row) => {
    const r = migrateCharacter(row.data)
    return r.ok ? { character: r.character } : { id: row.id, error: r.error }
  })
}

export async function getCharacter(id: string, database: SheetDb = db): Promise<Character | null> {
  const row = await database.characters.get(id)
  if (!row) return null
  const r = migrateCharacter(row.data)
  if (!r.ok) throw new Error(r.error)
  return r.character
}

export async function saveCharacter(c: Character, database: SheetDb = db): Promise<void> {
  await database.characters.put({
    id: c.id,
    name: c.identity.name,
    updatedAt: c.updatedAt,
    data: c,
  })
}

export async function saveMany(cs: Character[], database: SheetDb = db): Promise<void> {
  await database.transaction('rw', database.characters, async () => {
    for (const c of cs) await saveCharacter(c, database)
  })
}

export async function deleteCharacter(id: string, database: SheetDb = db): Promise<void> {
  await database.characters.delete(id)
}

/** Ask the browser to keep our data (best effort, ignored where unsupported). */
export async function requestPersistence(): Promise<boolean> {
  try {
    if (navigator.storage && 'persist' in navigator.storage)
      return await navigator.storage.persist()
  } catch {
    /* unsupported */
  }
  return false
}

export type ImageMap = Record<string, string>

export async function putImage(dataUrl: string, database: SheetDb = db): Promise<string> {
  const id = newId()
  await database.images.add({ id, dataUrl, createdAt: nowIso() })
  return id
}

export async function getImages(ids: string[], database: SheetDb = db): Promise<ImageMap> {
  const rows = await database.images.bulkGet(ids)
  const out: ImageMap = {}
  for (const r of rows) if (r) out[r.id] = r.dataUrl
  return out
}

/** Adds pictures from an import file; an existing id is never overwritten. */
export async function addImages(images: ImageMap, database: SheetDb = db): Promise<void> {
  const ids = Object.keys(images)
  if (!ids.length) return
  const have = await database.images.bulkGet(ids)
  const createdAt = nowIso()
  await database.images.bulkAdd(
    ids.flatMap((id, i) => (have[i] ? [] : [{ id, dataUrl: images[id]!, createdAt }])),
  )
}

/** Writes imported characters and their pictures together, or nothing. */
export async function saveImport(
  cs: Character[],
  images: ImageMap,
  database: SheetDb = db,
): Promise<void> {
  await database.transaction('rw', database.characters, database.images, async () => {
    await addImages(images, database)
    for (const c of cs) await saveCharacter(c, database)
  })
}

const ORPHAN_GRACE_MS = 24 * 60 * 60 * 1000

/**
 * Removes pictures no stored character refers to any more. Raw stored records
 * are searched, so unreadable ones keep their pictures too, and recent
 * pictures are left alone in case their character has not been saved yet.
 */
export async function removeOrphanImages(
  database: SheetDb = db,
  now: number = Date.now(),
): Promise<number> {
  return database.transaction('rw', database.characters, database.images, async () => {
    const used = (await database.characters.toArray()).map((r) => JSON.stringify(r.data)).join('\n')
    const orphans: string[] = []
    await database.images.each((img) => {
      if (!used.includes(`"${img.id}"`) && now - Date.parse(img.createdAt) > ORPHAN_GRACE_MS)
        orphans.push(img.id)
    })
    await database.images.bulkDelete(orphans)
    return orphans.length
  })
}
