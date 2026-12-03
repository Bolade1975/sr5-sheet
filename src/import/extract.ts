import { strFromU8, unzipSync } from 'fflate'
import { CONTACTS_FORMAT, isImageDataUrl } from '../domain/transfer'

/**
 * Turns a Word document or a contacts file into *proposed* contacts. Nothing is
 * saved here; everything proposed is reviewed by the player first.
 */
export type Picture = { key: string; blob?: Blob; dataUrl?: string }

export type Proposal = {
  key: string
  name: string
  archetype: string
  loyalty: number | null
  connection: number | null
  description: string
  /** Picture keys; the first one becomes the profile picture. */
  pictures: string[]
  /** Reasons the player should check this entry. */
  flags: string[]
}

export type Extraction = {
  proposals: Proposal[]
  pictures: Record<string, Picture>
  /** Pictures that could not be matched to a contact. */
  unassigned: string[]
  /** Things that could not be extracted reliably. */
  problems: string[]
}

const NS = {
  w: 'http://schemas.openxmlformats.org/wordprocessingml/2006/main',
  r: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
  a: 'http://schemas.openxmlformats.org/drawingml/2006/main',
  wp: 'http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing',
  v: 'urn:schemas-microsoft-com:vml',
}

const IMAGE_TYPES: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  bmp: 'image/bmp',
}

type PicRef = { rid: string; floating: boolean }
type Para = { kind: 'p'; text: string; heading: boolean; pics: PicRef[] }
type Cell = { text: string; pics: PicRef[] }
type Table = { kind: 'table'; rows: Cell[][] }
type Block = Para | Table

// ---------- reading the document ----------

function paragraph(p: Element): Para {
  const style = p.getElementsByTagNameNS(NS.w, 'pStyle')[0]?.getAttributeNS(NS.w, 'val') ?? ''
  let text = ''
  const pics: PicRef[] = []
  const visit = (el: Element) => {
    // Word repeats shapes in a fallback block; reading it would duplicate them.
    if (el.localName === 'Fallback') return
    if (el.namespaceURI === NS.w) {
      if (el.localName === 't') text += el.textContent ?? ''
      else if (el.localName === 'tab') {
        if (el.parentElement?.localName === 'r') text += ' '
      } else if (el.localName === 'br' && el.getAttributeNS(NS.w, 'type') !== 'page') text += '\n'
    }
    const rid =
      el.namespaceURI === NS.a && el.localName === 'blip'
        ? el.getAttributeNS(NS.r, 'embed')
        : el.namespaceURI === NS.v && el.localName === 'imagedata'
          ? el.getAttributeNS(NS.r, 'id')
          : null
    if (rid) {
      let up: Element | null = el.parentElement
      while (up && !(up.namespaceURI === NS.wp && up.localName === 'anchor')) up = up.parentElement
      pics.push({ rid, floating: !!up })
    }
    for (const child of Array.from(el.children)) visit(child)
  }
  visit(p)
  return {
    kind: 'p',
    text: text.trim(),
    heading: /^(heading|overskrift|title|titel)/i.test(style),
    pics,
  }
}

function blocks(parent: Element): Block[] {
  const out: Block[] = []
  for (const el of Array.from(parent.children)) {
    if (el.localName === 'p') out.push(paragraph(el))
    else if (el.localName === 'tbl') {
      const rows = Array.from(el.children)
        .filter((r) => r.localName === 'tr')
        .map((r) =>
          Array.from(r.children)
            .filter((c) => c.localName === 'tc')
            .map((c): Cell => {
              const ps = Array.from(c.getElementsByTagNameNS(NS.w, 'p')).map(paragraph)
              return {
                text: ps
                  .map((p) => p.text)
                  .filter(Boolean)
                  .join('\n'),
                pics: ps.flatMap((p) => p.pics),
              }
            }),
        )
      out.push({ kind: 'table', rows })
    } else if (el.localName === 'sdt' || el.localName === 'sdtContent') out.push(...blocks(el))
  }
  return out
}

// ---------- name lines ----------

const LOYALTY = /\bloyalty\b\s*[:=]?\s*(\d{1,2})/i
const CONNECTION = /\bconnection\b\s*[:=]?\s*(\d{1,2})/i
const LABEL = /^(loyalty|connection|role|archetype)\s*[:=]/i
const trimSeparators = (s: string) =>
  s.replace(/^[\s,;:|–—-]+|[\s,;:|–—-]+$/g, '').replace(/\s+/g, ' ')

export function isNameLine(text: string): boolean {
  return text.length <= 140 && !text.includes('\n') && LOYALTY.test(text) && !LABEL.test(text)
}

/** "Name (role, loyalty 3) - more role" and its variations. */
export function parseNameLine(line: string) {
  const loyalty = LOYALTY.exec(line)
  const connection = CONNECTION.exec(line)
  const rest = line.replace(LOYALTY, '').replace(CONNECTION, '')
  const open = rest.indexOf('(')
  let name: string
  let roles: string[]
  if (open >= 0) {
    name = rest.slice(0, open)
    const parens = [...rest.matchAll(/\(([^)]*)\)/g)].map((m) => m[1]!)
    const close = rest.lastIndexOf(')')
    roles = [...parens, close > open ? rest.slice(close + 1) : rest.slice(open + 1)]
  } else {
    const [head, ...tail] = rest.split(/\s[–—|-]\s/)
    name = head ?? ''
    roles = tail
  }
  return {
    name: trimSeparators(name),
    archetype: roles.map(trimSeparators).filter(Boolean).join(', '),
    loyalty: loyalty ? Number(loyalty[1]) : null,
    connection: connection ? Number(connection[1]) : null,
  }
}

// ---------- grouping into contacts ----------

type Draft = Omit<Proposal, 'key' | 'description' | 'pictures' | 'flags'> & {
  text: string[]
  pics: PicRef[]
}

const emptyDraft = (): Draft => ({
  name: '',
  archetype: '',
  loyalty: null,
  connection: null,
  text: [],
  pics: [],
})

type Grouped = { drafts: Draft[]; loose: PicRef[]; notes: string[]; picBeforeFirst: boolean }

const COLUMNS = {
  name: /^(name|navn|contact|kontakt)$/i,
  archetype: /^(role|archetype|rolle)$/i,
  loyalty: /^(loyalty|loyalitet)$/i,
  connection: /^connection$/i,
  description: /^(description|beskrivelse)$/i,
}
type ColumnKey = keyof typeof COLUMNS

function tableHeader(t: Table): Partial<Record<ColumnKey, number>> | null {
  const found: Partial<Record<ColumnKey, number>> = {}
  t.rows[0]?.forEach((cell, i) => {
    for (const k of Object.keys(COLUMNS) as ColumnKey[])
      if (COLUMNS[k].test(cell.text.trim())) found[k] = i
  })
  return found.name === undefined ? null : found
}

function fromTables(all: Block[]): Grouped | null {
  const g: Grouped = { drafts: [], loose: [], notes: [], picBeforeFirst: false }
  let ignored = 0
  let tables = 0
  for (const b of all) {
    const head = b.kind === 'table' ? tableHeader(b) : null
    if (b.kind !== 'table' || !head) {
      if (b.kind === 'p') {
        g.loose.push(...b.pics)
        if (b.text) ignored++
      } else {
        g.loose.push(...b.rows.flat().flatMap((c) => c.pics))
        ignored++
      }
      continue
    }
    tables++
    for (const row of b.rows.slice(1)) {
      const at = (k: ColumnKey) => (head[k] === undefined ? '' : (row[head[k]]?.text ?? '').trim())
      const num = (k: ColumnKey) => (/^\d{1,2}$/.test(at(k)) ? Number(at(k)) : null)
      const pics = row.flatMap((c) => c.pics)
      if (!pics.length && row.every((c) => !c.text.trim())) continue
      g.drafts.push({
        name: at('name').replace(/\n/g, ' '),
        archetype: at('archetype').replace(/\n/g, ' '),
        loyalty: num('loyalty'),
        connection: num('connection'),
        text: [at('description')].filter(Boolean),
        pics,
      })
    }
  }
  if (!tables) return null
  if (ignored)
    g.notes.push(`${ignored} paragraph(s) or table(s) outside the contact table were not imported.`)
  return g
}

function fromParagraphs(all: Block[]): Grouped {
  const paras = all.flatMap((b): Para[] =>
    b.kind === 'p'
      ? [b]
      : b.rows.flat().map((c) => ({ kind: 'p', text: c.text, heading: false, pics: c.pics })),
  )
  const byLoyalty = paras.some((p) => isNameLine(p.text))
  const starts = (p: Para) =>
    byLoyalty ? isNameLine(p.text) : p.heading && !!p.text && !LABEL.test(p.text)
  const g: Grouped = { drafts: [], loose: [], notes: [], picBeforeFirst: false }
  let current: Draft | null = null
  let before = 0
  let previous: Para | null = null
  for (const p of paras) {
    if (starts(p)) {
      if (!current) g.picBeforeFirst = !!previous?.pics.length
      current = { ...emptyDraft(), ...parseNameLine(p.text), text: [], pics: [...p.pics] }
      g.drafts.push(current)
    } else if (!current) {
      g.loose.push(...p.pics)
      if (p.text) before++
    } else {
      current.pics.push(...p.pics)
      const label = LABEL.exec(p.text)
      if (label && p.text.length < 80) {
        const value = p.text.slice(label[0].length).trim()
        const key = label[1]!.toLowerCase()
        if (key === 'loyalty' && /^\d{1,2}$/.test(value)) current.loyalty = Number(value)
        else if (key === 'connection' && /^\d{1,2}$/.test(value)) current.connection = Number(value)
        else if (key === 'role' || key === 'archetype') current.archetype = value
        else current.text.push(p.text)
      } else if (p.text) current.text.push(p.text)
    }
    if (p.text || p.pics.length) previous = p
  }
  if (before && g.drafts.length)
    g.notes.push(`${before} paragraph(s) before the first contact were not imported.`)
  return g
}

export function extractDocx(bytes: Uint8Array): Extraction {
  let files: Record<string, Uint8Array>
  try {
    files = unzipSync(bytes)
  } catch {
    throw new Error('This is not a readable .docx file (old .doc files must be saved as .docx).')
  }
  const xml = (path: string) =>
    files[path] ? new DOMParser().parseFromString(strFromU8(files[path]), 'application/xml') : null
  const body = xml('word/document.xml')?.getElementsByTagNameNS(NS.w, 'body')[0]
  if (!body) throw new Error('This file is not a Word document.')
  const targets = new Map<string, string>()
  for (const rel of Array.from(
    xml('word/_rels/document.xml.rels')?.getElementsByTagName('Relationship') ?? [],
  ))
    if (rel.getAttribute('TargetMode') !== 'External')
      targets.set(rel.getAttribute('Id') ?? '', rel.getAttribute('Target') ?? '')

  const all = blocks(body)
  const g = fromTables(all) ?? fromParagraphs(all)
  const out: Extraction = { proposals: [], pictures: {}, unassigned: [], problems: [...g.notes] }
  let unreadable = 0
  let n = 0
  const picture = (ref: PicRef): string | null => {
    const target = targets.get(ref.rid)
    const path = target?.startsWith('/') ? target.slice(1) : `word/${target}`
    const data = target ? files[path] : undefined
    const type = IMAGE_TYPES[path.split('.').pop()!.toLowerCase()]
    if (!data || !type) {
      unreadable++
      return null
    }
    const key = `pic${++n}`
    out.pictures[key] = { key, blob: new Blob([data.slice()], { type }) }
    return key
  }

  out.unassigned = g.loose.flatMap((r) => picture(r) ?? [])
  g.drafts.forEach((d, i) => {
    const flags: string[] = []
    let name = d.name
    if (!name) {
      name = d.archetype
      flags.push(
        name
          ? 'No name in the document — the role is used as the name.'
          : 'No name found. Enter one or skip this entry.',
      )
    }
    const before = unreadable
    const pictures = d.pics.flatMap((r) => picture(r) ?? [])
    if (unreadable > before) flags.push('A picture here is in a format the app cannot show.')
    if (!d.text.length) flags.push('No description found.')
    if (!pictures.length) flags.push('No picture found.')
    if (pictures.length > 1) flags.push(`${pictures.length} pictures — check they all belong here.`)
    if (d.pics.some((r) => r.floating))
      flags.push('Floating picture: Word does not fix its position, so check the match.')
    out.proposals.push({
      key: `c${i + 1}`,
      name,
      archetype: d.archetype,
      loyalty: d.loyalty,
      connection: d.connection,
      description: d.text.join('\n\n'),
      pictures,
      flags,
    })
  })
  const last = out.proposals.at(-1)
  if (g.picBeforeFirst && last && !last.pictures.length)
    out.problems.push(
      'Pictures may sit above the names in this document. Check every picture match before importing.',
    )
  if (unreadable) out.problems.push(`${unreadable} picture(s) could not be extracted.`)
  if (!out.proposals.length)
    out.problems.push(
      'No contacts were recognised. Use a name line such as “Name (role, loyalty 3)”, headings, or a table with a Name column — see the template.',
    )
  return out
}

// ---------- contacts file ----------

export function extractContactsFile(text: string): Extraction {
  let d: { format?: unknown; formatVersion?: unknown; contacts?: unknown }
  try {
    d = JSON.parse(text) as typeof d
  } catch {
    throw new Error('The file is not valid JSON.')
  }
  if (d?.format !== CONTACTS_FORMAT || !Array.isArray(d.contacts))
    throw new Error(
      'This is not a contacts file. Characters and backups are imported on the roster.',
    )
  if (d.formatVersion !== 1) throw new Error('The contacts file was made by a newer app version.')
  const out: Extraction = { proposals: [], pictures: {}, unassigned: [], problems: [] }
  const str = (v: unknown) => (typeof v === 'string' ? v : '')
  const int = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) ? v : null)
  let n = 0
  d.contacts.forEach((raw: unknown, i: number) => {
    if (typeof raw !== 'object' || raw === null) {
      out.problems.push(`Entry ${i + 1} is unreadable.`)
      return
    }
    const k = raw as Record<string, unknown>
    const given = Array.isArray(k.pictures) ? k.pictures : []
    const pictures = given.filter(isImageDataUrl).map((dataUrl) => {
      const key = `pic${++n}`
      out.pictures[key] = { key, dataUrl }
      return key
    })
    const flags = Array.isArray(k.flags) ? k.flags.filter((f) => typeof f === 'string') : []
    if (pictures.length < given.length) flags.push('A picture in the file could not be read.')
    out.proposals.push({
      key: `c${i + 1}`,
      name: str(k.name),
      archetype: str(k.archetype),
      loyalty: int(k.loyalty),
      connection: int(k.connection),
      description: str(k.description),
      pictures,
      flags: flags as string[],
    })
  })
  return out
}
