import { afterEach, describe, expect, it } from 'vitest'
import Dexie from 'dexie'
import {
  SheetDb,
  getCharacter,
  getImages,
  putImage,
  removeOrphanImages,
  saveImport,
} from '../db/db'
import { applyImport, decide, undoImport } from '../import/apply'
import { extractContactsFile, extractDocx, parseNameLine } from '../import/extract'
import { contactTemplate } from '../import/template'
import { buildPdfDoc } from '../pdf/buildDoc'
import { filterEntries, moveEntry, newEntry, placeByDate, NO_FILTER } from './campaign'
import { exampleCharacter } from './example'
import { newCharacter } from './factory'
import { migrateCharacter } from './migrations'
import { matchByName, namedIn } from './names'
import { CHARACTER_SCHEMA_VERSION, type Character } from './schema'
import { exportBackup, parseImport, referencedImageIds } from './transfer'

// All names and texts here are invented.
const PIXEL = 'data:image/png;base64,iVBORw0KGgo='
const names: string[] = []
const openDb = (name = `t-${Math.random()}`) => {
  names.push(name)
  return new SheetDb(name)
}
afterEach(async () => {
  for (const n of names.splice(0)) await Dexie.delete(n)
})

/** A character as version 0.2.0 stored it. */
function v2Record() {
  const raw = JSON.parse(JSON.stringify(exampleCharacter())) as Record<string, unknown>
  raw.schemaVersion = 2
  delete raw.campaign
  delete raw.contactImport
  raw.contacts = [
    {
      id: 'k1',
      name: 'Ada Test',
      archetype: 'Fixer',
      connection: 3,
      loyalty: 2,
      favor: 'x',
      notes: 'keep me',
    },
  ]
  return raw
}

const contact = (c: Character) => c.contacts[0]!

describe('v3 migration and storage', () => {
  it('adds only new fields to a v2 character', () => {
    const before = v2Record()
    const r = migrateCharacter(before)
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.character.schemaVersion).toBe(CHARACTER_SCHEMA_VERSION)
    expect(r.character).toMatchObject({ ...before, schemaVersion: CHARACTER_SCHEMA_VERSION })
    expect(contact(r.character)).toMatchObject({ description: '', imageIds: [], notes: 'keep me' })
    expect(r.character.campaign).toEqual({ chapters: [], entries: [] })
  })

  it('upgrades an existing database without touching stored characters', async () => {
    const name = `old-${Math.random()}`
    const old = new Dexie(name)
    old.version(1).stores({ characters: 'id, name, updatedAt' })
    const data = v2Record()
    await old.table('characters').put({ id: data.id, name: 'n', updatedAt: 'u', data })
    old.close()
    const db = openDb(name)
    expect(contact((await getCharacter(data.id as string, db))!).notes).toBe('keep me')
    expect((await db.characters.get(data.id as string))!.data).toEqual(data)
    db.close()
  })

  it('carries pictures through a backup into another database', async () => {
    const db = openDb()
    const c = newCharacter('Pic')
    const id = await putImage(PIXEL, db)
    c.contacts.push({ ...contact(migrated()), imageIds: [id], profileImageId: id })
    const file = JSON.stringify(exportBackup([c], await getImages(referencedImageIds([c]), db)))
    const parsed = parseImport(file)
    expect(parsed.ok && parsed.value.errors).toEqual([])
    if (!parsed.ok) return
    const other = openDb()
    await saveImport(parsed.value.characters, parsed.value.images, other)
    expect(await getImages([id], other)).toEqual({ [id]: PIXEL })
  })

  it('only removes old pictures nothing refers to', async () => {
    const db = openDb()
    const used = await putImage(PIXEL, db)
    const unused = await putImage(PIXEL, db)
    const c = migrated()
    contact(c).imageIds = [used]
    await saveImport([c], {}, db)
    expect(await removeOrphanImages(db)).toBe(0)
    expect(await removeOrphanImages(db, Date.now() + 2 * 86_400_000)).toBe(1)
    expect(Object.keys(await getImages([used, unused], db))).toEqual([used])
  })
})

function migrated(): Character {
  const r = migrateCharacter(v2Record())
  if (!r.ok) throw new Error(r.error)
  return r.character
}

/** A small document with a picture in the middle of one contact. */
async function sampleDocx() {
  const { strToU8, unzipSync, zipSync } = await import('fflate')
  const files = unzipSync(
    contactTemplate([
      ['Background paragraph before any contact.', false],
      ['Ada Test (loyalty 5) - Adept', false],
      ['First paragraph.', false],
      ['PICTURE', false],
      ['Second paragraph.', false],
      ['(Night porter, loyalty 1)', false],
      ['Guards doors.', false],
    ]),
  )
  const doc = new TextDecoder()
    .decode(files['word/document.xml'])
    .replace(
      '<w:t xml:space="preserve">PICTURE</w:t>',
      '<w:drawing><a:blip xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:embed="rId9"/></w:drawing>',
    )
  files['word/document.xml'] = strToU8(doc)
  files['word/_rels/document.xml.rels'] = strToU8(
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId9" Target="media/image1.png"/></Relationships>',
  )
  files['word/media/image1.png'] = new Uint8Array([1, 2, 3])
  return zipSync(files)
}

describe('contact import', () => {
  it('reads name lines in several shapes', () => {
    expect(parseNameLine('Ada Test (loyalty 5) - Adept')).toMatchObject({
      name: 'Ada Test',
      archetype: 'Adept',
      loyalty: 5,
    })
    expect(parseNameLine('Max-dog (cook – loyalty 3)')).toMatchObject({
      name: 'Max-dog',
      archetype: 'cook',
      loyalty: 3,
    })
    expect(parseNameLine('Kim (former diver, now guard) – loyalty 2')).toMatchObject({
      name: 'Kim',
      archetype: 'former diver, now guard',
    })
  })

  it('extracts contacts, pictures and flags from a Word document', async () => {
    const x = extractDocx(await sampleDocx())
    expect(x.proposals.map((p) => p.name)).toEqual(['Ada Test', 'Night porter'])
    expect(x.proposals[0]!.description).toBe('First paragraph.\n\nSecond paragraph.')
    expect(x.proposals[0]!.pictures).toHaveLength(1)
    expect(x.proposals[1]!.flags.join(' ')).toMatch(/No name.*No picture/)
    expect(x.problems.join(' ')).toContain('before the first contact')
  })

  it('reads the blank template', () => {
    expect(extractDocx(contactTemplate()).proposals).toHaveLength(2)
  })

  it('reads a contacts file, and the roster import explains where it belongs', () => {
    const file = JSON.stringify({
      format: 'sr5-sheet/contacts',
      formatVersion: 1,
      contacts: [{ name: 'Ada', loyalty: 2, pictures: [PIXEL, 'http://x/y.png'] }],
    })
    const x = extractContactsFile(file)
    expect(x.proposals[0]!.pictures).toHaveLength(1)
    expect(x.proposals[0]!.flags).toHaveLength(1)
    const r = parseImport(file)
    expect(!r.ok && r.error).toContain('Social')
  })

  it('skips duplicates by default, never touches Notes, and can be undone', () => {
    const c = migrated()
    const original = structuredClone(c.contacts)
    const base = { archetype: 'Other', loyalty: 6, connection: null, pictures: ['p'], flags: [] }
    const d = decide(
      [
        { ...base, key: 'a', name: 'Ada', description: 'New text' },
        { ...base, key: 'b', name: 'New Person', description: 'Hello' },
      ],
      c.contacts,
    )
    expect(d.map((x) => x.choice)).toEqual(['skip', 'add'])
    expect(d[0]!.take).toMatchObject({ archetype: false, loyalty: false, description: true })
    d[0]!.choice = 'update'
    applyImport(c, d, { p: 'img1' }, 'test')
    expect(contact(c)).toMatchObject({
      archetype: 'Fixer',
      loyalty: 2,
      description: 'New text',
      notes: 'keep me',
      imageIds: ['img1'],
    })
    expect(c.contacts).toHaveLength(2)
    contact(c).notes = 'edited later'
    expect(undoImport(c)).toEqual([])
    expect(c.contacts).toEqual([{ ...original[0], notes: 'edited later' }])
  })

  it('keeps contacts edited after the import', () => {
    const c = newCharacter()
    applyImport(
      c,
      decide(
        [
          {
            key: 'a',
            name: 'Ada',
            archetype: '',
            loyalty: 1,
            connection: null,
            description: '',
            pictures: [],
            flags: [],
          },
        ],
        [],
      ),
      {},
      't',
    )
    contact(c).notes = 'mine'
    expect(undoImport(c)).toHaveLength(1)
    expect(c.contacts).toHaveLength(1)
  })
})

describe('campaign notes', () => {
  const entry = (title: string, date = '') => ({ ...newEntry(), id: title, title, date })

  it('places a dated entry without reordering the others', () => {
    const list = [
      entry('b', '2026-02-01'),
      entry('undated'),
      entry('d', '2026-04-01'),
      entry('c', '2026-03-01'),
    ]
    expect(placeByDate(list, 'c').map((e) => e.id)).toEqual(['b', 'c', 'undated', 'd'])
    expect(moveEntry(list, 'c', -1).map((e) => e.id)).toEqual(['b', 'undated', 'c', 'd'])
  })

  it('searches titles and text', () => {
    const list = [{ ...entry('Dock job'), content: 'Met Zoé at the pier' }, entry('Other')]
    expect(filterEntries(list, { ...NO_FILTER, query: 'zoe' })).toHaveLength(1)
    expect(filterEntries(list, { ...NO_FILTER, query: 'other' })).toHaveLength(1)
  })

  it('only suggests contacts for matching names', () => {
    const people = [{ name: 'Ada Test' }, { name: 'Bo' }]
    expect(matchByName('ada', people)).toEqual([people[0]])
    expect(matchByName('Ad', people)).toEqual([])
    expect(namedIn('We saw Ada today', people)).toEqual([people[0]])
  })

  it('puts notes and descriptions in the GM PDF only when asked', () => {
    const c = migrated()
    contact(c).description = 'SECRET-DESCRIPTION'
    c.campaign.entries.push({ ...entry('e'), content: 'SECRET-NOTE' })
    const base = {
      mode: 'full' as const,
      includeNotes: true,
      includeHistory: true,
      exportDate: new Date(),
    }
    const build = (o: object) => {
      const doc = buildPdfDoc(c, { ...base, ...o })
      return JSON.stringify(doc.content)
    }
    expect(build({})).not.toContain('SECRET')
    const all = build({ includeCampaign: true, includeContactDescriptions: true })
    expect(all).toContain('SECRET-DESCRIPTION')
    expect(all).toContain('SECRET-NOTE')
  })
})
