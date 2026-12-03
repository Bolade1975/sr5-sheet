/** Name comparison shared by NPC linking and contact import. */

export function normalizeName(s: string): string {
  return s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
}

/**
 * Contacts that could be the person called `name`: all exact matches, or else
 * those sharing whole leading words ("Ada" ↔ "Ada Test"). These are
 * only ever suggestions — the player confirms.
 */
export function matchByName<T extends { name: string }>(name: string, people: readonly T[]): T[] {
  const n = normalizeName(name)
  if (!n) return []
  const exact = people.filter((p) => normalizeName(p.name) === n)
  if (exact.length) return exact
  return people.filter((p) => {
    const m = normalizeName(p.name)
    return !!m && (m.startsWith(`${n} `) || n.startsWith(`${m} `))
  })
}

/** People whose name (or first name) occurs as whole words in a text. */
export function namedIn<T extends { name: string }>(text: string, people: readonly T[]): T[] {
  const t = ` ${normalizeName(text)} `
  return people.filter((p) => {
    const full = normalizeName(p.name)
    if (!full) return false
    const first = full.split(' ')[0]!
    return t.includes(` ${full} `) || (first.length > 2 && t.includes(` ${first} `))
  })
}
