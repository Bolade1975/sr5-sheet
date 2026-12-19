import { describe, expect, it } from 'vitest'
import { newCharacter as createCharacter } from './factory'
import { migrateCharacter } from './migrations'
import { CharacterSchema, CHARACTER_SCHEMA_VERSION } from './schema'
import { exampleCharacter } from './example'
import {
  emptyView,
  moveInList,
  moveSection,
  orderedSections,
  resetView,
  sectionPools,
  setSectionCollapsed,
  setSectionHidden,
  visibleSectionIds,
  SECTIONS,
} from './view'
import { allPools } from '../rules/pools'
import { buildPdfDoc } from '../pdf/buildDoc'

describe('view settings (v4)', () => {
  it('migrates a v3 character without touching its data and keeps the default view', () => {
    const base = structuredClone(exampleCharacter())
    const raw: Record<string, unknown> = { ...base, schemaVersion: 3 }
    delete raw.viewSettings
    delete raw.partyMembers
    const r = migrateCharacter(raw)
    if (!r.ok) throw new Error(r.error)
    expect(r.character.schemaVersion).toBe(CHARACTER_SCHEMA_VERSION)
    expect(r.migratedFrom).toBe(3)
    expect(r.character.partyMembers).toEqual([])
    expect(emptyView(r.character.viewSettings.play)).toBe(true)
    expect(emptyView(r.character.viewSettings.loadout)).toBe(true)
    expect({ ...r.character, schemaVersion: 0, viewSettings: null, partyMembers: null }).toEqual({
      ...CharacterSchema.parse(base),
      schemaVersion: 0,
      viewSettings: null,
      partyMembers: null,
    })
  })

  it('default order shows every section; hide/move/collapse only change the view', () => {
    const c = createCharacter()
    const cfg = c.viewSettings.play
    expect(visibleSectionIds('play', cfg)).toEqual(SECTIONS.play.map((s) => s.id))
    setSectionHidden(cfg, 'armor', true)
    moveSection(cfg, 'play', 'pools', -1)
    setSectionCollapsed(cfg, 'edge', true)
    const ids = visibleSectionIds('play', cfg)
    expect(ids).not.toContain('armor')
    expect(ids.indexOf('pools')).toBe(ids.indexOf('condition') - 1)
    expect(orderedSections('play', cfg).find((s) => s.id === 'edge')?.collapsed).toBe(true)
    setSectionHidden(cfg, 'armor', false)
    expect(visibleSectionIds('play', cfg)).toContain('armor')
    resetView(cfg)
    expect(emptyView(cfg)).toBe(true)
  })

  it('ignores unknown ids and appends sections added later', () => {
    const cfg = createCharacter().viewSettings.loadout
    cfg.sectionOrder = ['gear', 'ghost', 'limits']
    const ids = orderedSections('loadout', cfg).map((s) => s.id)
    expect(ids.slice(0, 2)).toEqual(['gear', 'limits'])
    expect(ids).toHaveLength(SECTIONS.loadout.length)
    expect(ids).not.toContain('ghost')
  })

  it('moveInList stays in range', () => {
    expect(moveInList([1, 2, 3], 0, -1)).toEqual([1, 2, 3])
    expect(moveInList([1, 2, 3], 2, 1)).toEqual([1, 2, 3])
    expect(moveInList([1, 2, 3], 0, 1)).toEqual([2, 1, 3])
  })

  it('pool lists reference live pools: values follow the data, removed pools are skipped', () => {
    const c = exampleCharacter()
    const all = allPools(c)
    const defaults = all.slice(0, 2)
    expect(sectionPools(all, c.viewSettings.play, 'pools', defaults)).toBe(defaults)
    c.viewSettings.play.poolLists.pools = [all[3]!.id, 'skill.deleted', all[1]!.id]
    const shown = sectionPools(all, c.viewSettings.play, 'pools', defaults)
    expect(shown.map((p) => p.id)).toEqual([all[3]!.id, all[1]!.id])
    // same object values as the base calculation — no copies
    expect(shown[0]!.value).toBe(all[3]!.value)
  })

  it('hidden or collapsed sections never change the PDF', () => {
    const a = exampleCharacter()
    const b = structuredClone(a)
    for (const tab of ['play', 'loadout'] as const) {
      for (const sec of SECTIONS[tab]) {
        setSectionHidden(b.viewSettings[tab], sec.id, true)
        setSectionCollapsed(b.viewSettings[tab], sec.id, true)
      }
      b.viewSettings[tab].poolLists.pools = []
    }
    b.partyMembers = [{ id: 'p1', name: 'Ada Test' }]
    for (const mode of ['full', 'loadout'] as const) {
      const o = {
        mode,
        includeNotes: true,
        includeHistory: true,
        exportDate: new Date('2026-01-01T00:00:00Z'),
      }
      expect(JSON.stringify(buildPdfDoc(b, o))).toBe(JSON.stringify(buildPdfDoc(a, o)))
    }
  })

  it('view settings and party names survive an export/import round trip', () => {
    const c = exampleCharacter()
    c.partyMembers = [
      { id: 'a', name: 'Ada Test' },
      { id: 'b', name: 'Kim' },
    ]
    setSectionHidden(c.viewSettings.loadout, 'limits', true)
    c.viewSettings.play.poolLists.pools = ['pool.defense']
    const r = migrateCharacter(JSON.parse(JSON.stringify(c)))
    if (!r.ok) throw new Error(r.error)
    expect(r.character.partyMembers).toEqual(c.partyMembers)
    expect(r.character.viewSettings).toEqual(c.viewSettings)
  })
})
