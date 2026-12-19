import type { Character, ViewConfig, ViewTab } from './schema'
import type { Pool } from '../rules/pools'

/**
 * Display setup of the Play and Current Loadout tabs. Everything here only
 * decides what is shown and in which order; the data and calculations behind
 * it are never touched. An empty ViewConfig is the built-in default view.
 */
export type SectionDef = { id: string; title: string }

export const SECTIONS: Record<ViewTab, SectionDef[]> = {
  play: [
    { id: 'initiative', title: 'Initiative' },
    { id: 'edge', title: 'Edge' },
    { id: 'condition', title: 'Condition Monitor' },
    { id: 'pools', title: 'Favorite pools' },
    { id: 'weapons', title: 'Weapons & ammo' },
    { id: 'armor', title: 'Armor' },
    { id: 'modifiers', title: 'Temporary modifiers' },
    { id: 'devices', title: 'Active devices & effects' },
  ],
  loadout: [
    { id: 'defense', title: 'Defense & Damage Resistance' },
    { id: 'initiative', title: 'Initiative · Edge · Condition' },
    { id: 'limits', title: 'Limits' },
    { id: 'pools', title: 'Favorite & general pools' },
    { id: 'weapons', title: 'Carried weapons' },
    { id: 'armor', title: 'Carried armor' },
    { id: 'gear', title: 'Carried gear' },
    { id: 'vehicles', title: 'Vehicles & drones' },
  ],
}

/** Sections that show a pool list the player can edit. */
export const POOL_SECTIONS: Record<ViewTab, string[]> = {
  play: ['pools'],
  loadout: ['defense', 'pools'],
}

export const VIEW_LABEL: Record<ViewTab, string> = { play: 'Play', loadout: 'Current Loadout' }

export type SectionState = SectionDef & { hidden: boolean; collapsed: boolean }

/** All sections in the configured order (unknown ids dropped, new ones appended). */
export function orderedSections(tab: ViewTab, cfg: ViewConfig): SectionState[] {
  const defs = SECTIONS[tab]
  const byId = new Map(defs.map((d) => [d.id, d]))
  const ids = [
    ...cfg.sectionOrder.filter((id, i, a) => byId.has(id) && a.indexOf(id) === i),
    ...defs.map((d) => d.id).filter((id) => !cfg.sectionOrder.includes(id)),
  ]
  return ids.map((id) => ({
    ...byId.get(id)!,
    hidden: cfg.hiddenSections.includes(id),
    collapsed: cfg.collapsedSections.includes(id),
  }))
}

export function visibleSectionIds(tab: ViewTab, cfg: ViewConfig): string[] {
  return orderedSections(tab, cfg)
    .filter((s) => !s.hidden)
    .map((s) => s.id)
}

function toggle(list: string[], id: string, on: boolean): string[] {
  const rest = list.filter((x) => x !== id)
  return on ? [...rest, id] : rest
}

export function setSectionHidden(cfg: ViewConfig, id: string, hidden: boolean) {
  cfg.hiddenSections = toggle(cfg.hiddenSections, id, hidden)
}
export function setSectionCollapsed(cfg: ViewConfig, id: string, collapsed: boolean) {
  cfg.collapsedSections = toggle(cfg.collapsedSections, id, collapsed)
}

export function moveSection(cfg: ViewConfig, tab: ViewTab, id: string, step: -1 | 1) {
  const ids = orderedSections(tab, cfg).map((s) => s.id)
  cfg.sectionOrder = moveInList(ids, ids.indexOf(id), step)
}

/** Returns a copy with item `index` moved one step; out-of-range moves change nothing. */
export function moveInList<T>(list: T[], index: number, step: -1 | 1): T[] {
  const to = index + step
  if (index < 0 || to < 0 || to >= list.length) return [...list]
  const out = [...list]
  const [item] = out.splice(index, 1)
  out.splice(to, 0, item as T)
  return out
}

/** The pools a section shows: its explicit list if customized (missing pools skipped), else the default. */
export function sectionPools(
  all: Pool[],
  cfg: ViewConfig,
  sectionId: string,
  defaults: Pool[],
): Pool[] {
  const ids = cfg.poolLists[sectionId]
  if (!ids) return defaults
  const byId = new Map(all.map((p) => [p.id, p]))
  return ids.map((id) => byId.get(id)).filter((p): p is Pool => !!p)
}

export function emptyView(cfg: ViewConfig): boolean {
  return (
    cfg.sectionOrder.length === 0 &&
    cfg.hiddenSections.length === 0 &&
    cfg.collapsedSections.length === 0 &&
    Object.keys(cfg.poolLists).length === 0
  )
}

export function resetView(cfg: ViewConfig) {
  cfg.sectionOrder = []
  cfg.hiddenSections = []
  cfg.collapsedSections = []
  cfg.poolLists = {}
}

/** Pools a player may add: every pool the character has, grouped for the picker. */
export const POOL_GROUP_LABEL: Record<Pool['group'], string> = {
  defense: 'Defense',
  resistance: 'Damage resistance',
  attribute: 'Attribute tests',
  skill: 'Skills',
  weapon: 'Weapons',
  magic: 'Magic',
  matrix: 'Matrix',
  rigger: 'Rigger',
  custom: 'Custom pools',
}

export type ViewChar = Pick<Character, 'viewSettings'>
