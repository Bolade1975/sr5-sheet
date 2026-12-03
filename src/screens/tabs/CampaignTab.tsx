import { useState } from 'react'
import {
  NO_FILTER,
  filterEntries,
  moveEntry,
  newEntry,
  placeByDate,
  sessionLabel,
  type EntryFilter,
} from '../../domain/campaign'
import { newId } from '../../domain/factory'
import { matchByName, namedIn, normalizeName } from '../../domain/names'
import type { CampaignEntry, Contact, Mention } from '../../domain/schema'
import { useChar } from '../../state/store'
import { ConfirmButton, Panel } from '../../ui/components'
import { Check, ListField, Segmented, Select, TextField } from '../../ui/fields'
import { ContactCard } from '../../ui/pictures'

type View = 'flow' | 'chapters'

export function CampaignTab() {
  const { c, update } = useChar()
  const { chapters, entries } = c.campaign
  const [view, setView] = useState<View>('flow')
  const [filter, setFilter] = useState<EntryFilter>(NO_FILTER)
  const [newestFirst, setNewestFirst] = useState(false)
  const [editing, setEditing] = useState<{ id: string; isNew: boolean } | null>(null)
  const [card, setCard] = useState<string | null>(null)
  const [chapterTitle, setChapterTitle] = useState('')

  const filtering =
    filter.query.trim() !== '' || filter.chapterId !== null || !!filter.tag || !!filter.session
  const shown = filterEntries(entries, filter)
  const tags = [...new Set(entries.flatMap((e) => e.tags))].sort((a, b) => a.localeCompare(b))
  const sessions = [...new Set(entries.map(sessionLabel).filter(Boolean))]
  const cardContact = c.contacts.find((k) => k.id === card)

  const finish = () => {
    if (editing?.isNew)
      update((x) => void (x.campaign.entries = placeByDate(x.campaign.entries, editing.id)))
    setEditing(null)
  }

  const add = (chapterId: string | null) => {
    finish()
    const e = newEntry(chapterId)
    update((x) => void x.campaign.entries.push(e))
    // A new entry must be visible, whatever was being searched for.
    setFilter(NO_FILTER)
    setEditing({ id: e.id, isNew: true })
  }

  const renderEntry = (e: CampaignEntry, scope?: (x: CampaignEntry) => boolean) =>
    editing?.id === e.id ? (
      <EntryEditor key={e.id} entry={e} onDone={finish} onShow={setCard} />
    ) : (
      <EntryView
        key={e.id}
        entry={e}
        showChapter={view === 'flow'}
        onEdit={() => {
          finish()
          setEditing({ id: e.id, isNew: false })
        }}
        onShow={setCard}
        onMove={
          filtering
            ? undefined
            : (step) => {
                // "Up" on screen is later in time when newest entries are on top.
                const dir = view === 'flow' && newestFirst ? (-step as -1 | 1) : step
                update(
                  (x) =>
                    void (x.campaign.entries = moveEntry(x.campaign.entries, e.id, dir, scope)),
                )
              }
        }
      />
    )

  const flow = newestFirst ? [...shown].reverse() : shown
  const groups = [
    ...chapters.map((ch) => ({ id: ch.id, title: ch.title || 'Untitled chapter' })),
    { id: '', title: 'Without a chapter' },
  ]

  return (
    <div className="grid wide">
      <Panel
        title={`Campaign notes (${entries.length})`}
        className="span-all"
        actions={
          <button className="btn primary" onClick={() => add(filter.chapterId || null)}>
            + New entry
          </button>
        }
      >
        <div className="stack">
          <div className="row">
            <Segmented
              label="View"
              value={view}
              onChange={setView}
              options={[
                { value: 'flow', label: 'Chronological' },
                { value: 'chapters', label: 'Chapters' },
              ]}
            />
            {view === 'flow' && (
              <Check label="Newest first" checked={newestFirst} onChange={setNewestFirst} />
            )}
          </div>
          <div className="fields">
            <TextField
              label="Search titles and text"
              value={filter.query}
              onChange={(query) => setFilter({ ...filter, query })}
              className="full"
            />
            <Select
              label="Chapter"
              value={filter.chapterId === null ? '*' : filter.chapterId}
              onChange={(v) => setFilter({ ...filter, chapterId: v === '*' ? null : v })}
              options={[
                { value: '*', label: 'All chapters' },
                ...chapters.map((ch) => ({ value: ch.id, label: ch.title || 'Untitled chapter' })),
                { value: '', label: 'Without a chapter' },
              ]}
            />
            <Select
              label="Session / date"
              value={filter.session}
              onChange={(session) => setFilter({ ...filter, session })}
              options={[
                { value: '', label: 'All' },
                ...sessions.map((s) => ({ value: s, label: s })),
              ]}
            />
            <Select
              label="Tag"
              value={filter.tag}
              onChange={(tag) => setFilter({ ...filter, tag })}
              options={[{ value: '', label: 'All' }, ...tags.map((t) => ({ value: t, label: t }))]}
            />
          </div>
          {filtering && (
            <div className="row">
              <span className="hint">
                {shown.length} of {entries.length} entries
              </span>
              <button className="btn small" onClick={() => setFilter(NO_FILTER)}>
                Clear filters
              </button>
            </div>
          )}
        </div>
      </Panel>

      <div className="span-all stack">
        {entries.length === 0 && (
          <div className="empty">No entries yet. Tap “+ New entry” to start your record.</div>
        )}
        {entries.length > 0 && shown.length === 0 && (
          <div className="empty">Nothing matches the search and filters.</div>
        )}
        {view === 'flow' && flow.map((e) => renderEntry(e))}
        {view === 'chapters' &&
          groups.map((g) => {
            const inChapter = shown.filter((e) => (e.chapterId ?? '') === g.id)
            if (!inChapter.length && (filtering || g.id === '')) return null
            return (
              <Panel
                key={g.id}
                title={g.title}
                actions={
                  <button className="btn small" onClick={() => add(g.id || null)}>
                    + Entry here
                  </button>
                }
              >
                <div className="stack">
                  {inChapter.map((e) => renderEntry(e, (x) => (x.chapterId ?? '') === g.id))}
                  {!inChapter.length && <div className="empty">No entries in this chapter.</div>}
                </div>
              </Panel>
            )
          })}
      </div>

      <Panel
        title="Chapters"
        className="span-all"
        hint="Removing a chapter keeps its entries; they move to “Without a chapter”."
      >
        <div className="stack">
          {chapters.map((ch, i) => (
            <div className="row" key={ch.id}>
              <TextField
                label={`Chapter ${i + 1}`}
                value={ch.title}
                className="spacer"
                onChange={(title) =>
                  update(
                    (x) =>
                      void (x.campaign.chapters = x.campaign.chapters.map((y) =>
                        y.id === ch.id ? { ...y, title } : y,
                      )),
                  )
                }
              />
              {([-1, 1] as const).map((step) => (
                <button
                  key={step}
                  className="btn small"
                  aria-label={`Move chapter ${i + 1} ${step < 0 ? 'up' : 'down'}`}
                  disabled={!chapters[i + step]}
                  onClick={() =>
                    update((x) => {
                      const a = x.campaign.chapters
                      ;[a[i], a[i + step]] = [a[i + step]!, a[i]!]
                    })
                  }
                >
                  {step < 0 ? '↑' : '↓'}
                </button>
              ))}
              <ConfirmButton
                className="small"
                label="Remove"
                onConfirm={() => {
                  setFilter(NO_FILTER)
                  update((x) => {
                    x.campaign.chapters = x.campaign.chapters.filter((y) => y.id !== ch.id)
                    for (const e of x.campaign.entries)
                      if (e.chapterId === ch.id) e.chapterId = null
                  })
                }}
              />
            </div>
          ))}
          <div className="row">
            <TextField
              label="New chapter title"
              value={chapterTitle}
              onChange={setChapterTitle}
              className="spacer"
            />
            <button
              className="btn"
              style={{ alignSelf: 'flex-end' }}
              disabled={!chapterTitle.trim()}
              onClick={() => {
                const title = chapterTitle.trim()
                update((x) => void x.campaign.chapters.push({ id: newId(), title }))
                setChapterTitle('')
              }}
            >
              + Add chapter
            </button>
          </div>
        </div>
      </Panel>

      {cardContact && <ContactCard contact={cardContact} onClose={() => setCard(null)} />}
    </div>
  )
}

function MentionChips(props: { mentions: Mention[]; onShow: (contactId: string) => void }) {
  const { c } = useChar()
  if (!props.mentions.length) return null
  return (
    <div className="chips">
      {props.mentions.map((m) => {
        const k = c.contacts.find((x) => x.id === m.contactId)
        return k ? (
          <button key={m.id} className="btn small on" onClick={() => props.onShow(k.id)}>
            {m.name} → contact
          </button>
        ) : (
          <span key={m.id} className="badge">
            {m.name}
          </span>
        )
      })}
    </div>
  )
}

function EntryView(props: {
  entry: CampaignEntry
  showChapter: boolean
  onEdit: () => void
  onShow: (contactId: string) => void
  onMove?: ((step: -1 | 1) => void) | undefined
}) {
  const { c } = useChar()
  const e = props.entry
  const chapter = c.campaign.chapters.find((ch) => ch.id === e.chapterId)
  const meta = [
    props.showChapter ? chapter?.title : '',
    e.session,
    e.date,
    e.gameDate ? `In game: ${e.gameDate}` : '',
  ]
    .filter(Boolean)
    .join(' · ')
  return (
    <article className="entry stack" style={{ gap: 8 }}>
      <div className="row">
        <h3 style={{ flex: 1 }}>{e.title || 'Untitled entry'}</h3>
        {props.onMove && (
          <>
            <button
              className="btn small"
              aria-label="Move entry up"
              onClick={() => props.onMove!(-1)}
            >
              ↑
            </button>
            <button
              className="btn small"
              aria-label="Move entry down"
              onClick={() => props.onMove!(1)}
            >
              ↓
            </button>
          </>
        )}
        <button className="btn small" onClick={props.onEdit}>
          Edit
        </button>
      </div>
      {meta && <div className="hint">{meta}</div>}
      {e.content && <div className="longtext">{e.content}</div>}
      <MentionChips mentions={e.mentions} onShow={props.onShow} />
      {e.tags.length > 0 && <div className="hint">{e.tags.map((t) => `#${t}`).join(' ')}</div>}
    </article>
  )
}

function EntryEditor(props: {
  entry: CampaignEntry
  onDone: () => void
  onShow: (contactId: string) => void
}) {
  const { c, update } = useChar()
  const e = props.entry
  const set = (patch: Partial<CampaignEntry>) =>
    update((x) => {
      x.campaign.entries = x.campaign.entries.map((y) => (y.id === e.id ? { ...y, ...patch } : y))
    })
  return (
    <article className="entry stack">
      <div className="fields">
        <TextField
          label="Title"
          value={e.title}
          onChange={(title) => set({ title })}
          className="full"
        />
        <TextField label="Session" value={e.session} onChange={(session) => set({ session })} />
        <label className="field">
          <span>Date</span>
          <input
            type="date"
            className="input"
            value={e.date}
            onChange={(ev) => set({ date: ev.target.value })}
          />
        </label>
        <TextField
          label="In-game date"
          value={e.gameDate}
          onChange={(gameDate) => set({ gameDate })}
        />
        <Select
          label="Chapter of this entry"
          value={e.chapterId ?? ''}
          onChange={(v) => set({ chapterId: v || null })}
          options={[
            { value: '', label: '— none —' },
            ...c.campaign.chapters.map((ch) => ({
              value: ch.id,
              label: ch.title || 'Untitled chapter',
            })),
          ]}
        />
        <TextField
          label="Text"
          value={e.content}
          onChange={(content) => set({ content })}
          multiline
          className="full"
        />
        <ListField
          label="Tags"
          value={e.tags}
          onChange={(tags) => set({ tags })}
          className="full"
        />
      </div>
      <Mentions entry={e} onSet={(mentions) => set({ mentions })} onShow={props.onShow} />
      <div className="row">
        <button className="btn primary" onClick={props.onDone}>
          Done
        </button>
        <span className="spacer" />
        <ConfirmButton
          label="Delete entry"
          onConfirm={() =>
            update(
              (x) => void (x.campaign.entries = x.campaign.entries.filter((y) => y.id !== e.id)),
            )
          }
        />
      </div>
    </article>
  )
}

/** NPC names in an entry. Links to contacts are only made by an explicit choice. */
function Mentions(props: {
  entry: CampaignEntry
  onSet: (m: Mention[]) => void
  onShow: (contactId: string) => void
}) {
  const { c } = useChar()
  const [name, setName] = useState('')
  const list = props.entry.mentions
  const taken = new Set(list.map((m) => normalizeName(m.name)))
  const linked = new Set(list.map((m) => m.contactId))
  const inText = namedIn(`${props.entry.title}\n${props.entry.content}`, c.contacts).filter(
    (k) => !linked.has(k.id) && !taken.has(normalizeName(k.name)),
  )
  const add = (n: string, contactId: string | null) =>
    props.onSet([...list, { id: newId(), name: n, contactId }])
  const setLink = (id: string, contactId: string | null) =>
    props.onSet(list.map((m) => (m.id === id ? { ...m, contactId } : m)))
  const label = (k: Contact) => `${k.name || 'Unnamed'}${k.archetype ? ` (${k.archetype})` : ''}`

  return (
    <div className="stack" style={{ gap: 8 }}>
      <b>NPCs mentioned</b>
      {list.map((m) => {
        const matches = m.contactId ? [] : matchByName(m.name, c.contacts)
        return (
          <div className="row" key={m.id}>
            <span style={{ flex: '1 1 140px', overflowWrap: 'anywhere' }}>{m.name}</span>
            <Select
              label={`Contact for ${m.name}`}
              value={c.contacts.some((k) => k.id === m.contactId) ? m.contactId! : ''}
              onChange={(v) => setLink(m.id, v || null)}
              options={[
                { value: '', label: '— not linked —' },
                ...c.contacts.map((k) => ({ value: k.id, label: label(k) })),
              ]}
            />
            {matches.map((k) => (
              <button key={k.id} className="btn small" onClick={() => setLink(m.id, k.id)}>
                Link to {label(k)}?
              </button>
            ))}
            {c.contacts.some((k) => k.id === m.contactId) && (
              <button className="btn small ghost" onClick={() => props.onShow(m.contactId!)}>
                View
              </button>
            )}
            <button
              className="btn small"
              aria-label={`Remove mention ${m.name}`}
              onClick={() => props.onSet(list.filter((x) => x.id !== m.id))}
            >
              ✕
            </button>
          </div>
        )
      })}
      <div className="row">
        <TextField label="Add NPC name" value={name} onChange={setName} className="spacer" />
        <button
          className="btn"
          style={{ alignSelf: 'flex-end' }}
          disabled={!name.trim()}
          onClick={() => {
            add(name.trim(), null)
            setName('')
          }}
        >
          Add name
        </button>
      </div>
      {inText.length > 0 && (
        <div className="row">
          <span className="hint">Contacts named in the text — tap to link:</span>
          {inText.map((k) => (
            <button key={k.id} className="btn small" onClick={() => add(k.name, k.id)}>
              + {label(k)}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
