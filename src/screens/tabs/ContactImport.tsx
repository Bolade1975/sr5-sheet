import { useState } from 'react'
import { putImage } from '../../db/db'
import { applyImport, decide, defaultTake, UPDATABLE, type Decision } from '../../import/apply'
import { extractContactsFile, extractDocx, type Extraction } from '../../import/extract'
import { contactTemplate } from '../../import/template'
import { useChar } from '../../state/store'
import { Panel } from '../../ui/components'
import { downloadBlob } from '../../ui/download'
import { Check, NumberField, Select, TextField } from '../../ui/fields'
import { dataUrlToBlob, prepareImage } from '../../ui/image'
import { Viewer } from '../../ui/pictures'

type Review = {
  source: string
  decisions: Decision[]
  pictures: Record<string, string>
  unassigned: string[]
  problems: string[]
}

async function read(file: File): Promise<Extraction> {
  return /\.json$/i.test(file.name)
    ? extractContactsFile(await file.text())
    : extractDocx(new Uint8Array(await file.arrayBuffer()))
}

const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e))

const LABELS = {
  archetype: 'Archetype / role',
  loyalty: 'Loyalty',
  connection: 'Connection',
  description: 'Description',
}

export function ContactImport(props: { onClose: () => void }) {
  const { c, update } = useChar()
  const [review, setReview] = useState<Review | null>(null)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)
  const [viewing, setViewing] = useState<string | null>(null)

  const open = async (file: File) => {
    setError(null)
    setDone(null)
    setBusy('Reading the file…')
    try {
      const x = await read(file)
      const pictures: Record<string, string> = {}
      const failed = new Set<string>()
      for (const p of Object.values(x.pictures)) {
        try {
          pictures[p.key] = await prepareImage(p.blob ?? dataUrlToBlob(p.dataUrl!))
        } catch {
          failed.add(p.key)
        }
      }
      const proposals = x.proposals.map((p) =>
        p.pictures.some((k) => failed.has(k))
          ? {
              ...p,
              pictures: p.pictures.filter((k) => !failed.has(k)),
              flags: [...p.flags, 'A picture could not be opened.'],
            }
          : p,
      )
      setReview({
        source: file.name,
        decisions: decide(proposals, c.contacts),
        pictures,
        unassigned: x.unassigned.filter((k) => !failed.has(k)),
        problems: failed.size
          ? [...x.problems, `${failed.size} picture(s) could not be opened.`]
          : x.problems,
      })
    } catch (e) {
      setError(`Could not read the file: ${errorText(e)} Nothing was changed.`)
    }
    setBusy('')
  }

  const set = (key: string, change: (d: Decision) => Partial<Decision>) =>
    setReview(
      (r) =>
        r && {
          ...r,
          decisions: r.decisions.map((d) => (d.key === key ? { ...d, ...change(d) } : d)),
        },
    )

  const addPictures = async (key: string, files: File[], replace?: string) => {
    setError(null)
    try {
      const fresh: Record<string, string> = {}
      for (const f of files) fresh[`own-${crypto.randomUUID()}`] = await prepareImage(f)
      const keys = Object.keys(fresh)
      setReview(
        (r) =>
          r && {
            ...r,
            pictures: { ...r.pictures, ...fresh },
            unassigned: replace ? [...r.unassigned, replace] : r.unassigned,
            decisions: r.decisions.map((d) =>
              d.key !== key
                ? d
                : {
                    ...d,
                    pictures: replace
                      ? d.pictures.map((p) => (p === replace ? keys[0]! : p))
                      : [...d.pictures, ...keys],
                  },
            ),
          },
      )
    } catch (e) {
      setError(`Could not add the picture: ${errorText(e)}`)
    }
  }

  const move = (pic: string, to: string) =>
    setReview(
      (r) =>
        r && {
          ...r,
          unassigned: [...r.unassigned.filter((k) => k !== pic), ...(to ? [] : [pic])],
          decisions: r.decisions.map((d) => {
            const without = d.pictures.filter((k) => k !== pic)
            return { ...d, pictures: d.key === to ? [...without, pic] : without }
          }),
        },
    )

  const count = (choice: Decision['choice']) =>
    review?.decisions.filter((d) => d.choice === choice).length ?? 0
  const unnamed = review?.decisions.some((d) => d.choice === 'add' && !d.name.trim()) ?? false

  const commit = async () => {
    if (!review) return
    setBusy('Saving pictures…')
    setError(null)
    try {
      const ids: Record<string, string> = {}
      for (const d of review.decisions)
        if (d.choice === 'add' || (d.choice === 'update' && d.take.pictures))
          for (const k of d.pictures) ids[k] ??= await putImage(review.pictures[k]!)
      const added = count('add')
      const updated = count('update')
      update((x) => void applyImport(x, review.decisions, ids, review.source))
      setDone(`Imported: ${added} added, ${updated} updated. “Undo last import” reverses it.`)
      setReview(null)
    } catch (e) {
      setError(`Import failed: ${errorText(e)} No contacts were changed.`)
    }
    setBusy('')
  }

  const label = (key: string) => {
    const i = review!.decisions.findIndex((d) => d.key === key)
    return `${i + 1}. ${review!.decisions[i]!.name || 'Unnamed'}`
  }

  const thumb = (pic: string, owner: string, index: number) => (
    <div className={`picture ${owner && index === 0 ? 'profile' : ''}`} key={pic}>
      <button type="button" className="shot" onClick={() => setViewing(review!.pictures[pic]!)}>
        <img src={review!.pictures[pic]} alt={`Proposed picture ${index + 1}`} />
      </button>
      {owner && index === 0 && <span className="badge cyan">profile picture</span>}
      {owner && index > 0 && (
        <button
          className="btn small"
          onClick={() =>
            set(owner, (d) => ({ pictures: [pic, ...d.pictures.filter((k) => k !== pic)] }))
          }
        >
          Set as profile
        </button>
      )}
      <Select
        label="Belongs to"
        value={owner}
        onChange={(v) => move(pic, v)}
        options={[
          { value: '', label: '— not imported —' },
          ...review!.decisions.map((d) => ({ value: d.key, label: label(d.key) })),
        ]}
      />
      {owner && (
        <label className="btn small">
          Replace
          <input
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (f) void addPictures(owner, [f], pic)
            }}
          />
        </label>
      )}
    </div>
  )

  return (
    <Panel
      title="Import contacts"
      className="span-all"
      actions={
        <button className="btn small" onClick={props.onClose}>
          Close import
        </button>
      }
      hint="Choose a Word document (.docx) or a contacts file. It is read on this device only, and nothing is saved until you confirm."
    >
      <div className="stack">
        <div className="row">
          <label className="btn primary">
            Choose file…
            <input
              type="file"
              accept=".docx,.json,application/json,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              hidden
              disabled={!!busy}
              onChange={(e) => {
                const f = e.target.files?.[0]
                e.target.value = ''
                if (f) void open(f)
              }}
            />
          </label>
          <button
            className="btn"
            onClick={() =>
              downloadBlob(
                'contact-template.docx',
                new Blob([contactTemplate()], {
                  type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
                }),
              )
            }
          >
            Download blank template
          </button>
          {busy && <span className="hint">{busy}</span>}
        </div>
        {error && <div className="banner">{error}</div>}
        {done && <div className="banner info">{done}</div>}

        {review && (
          <>
            <div className="banner info">
              <b>{review.source}:</b> {review.decisions.length} proposed contact(s),{' '}
              {review.decisions.filter((d) => d.flags.length || d.matches.length).length} to check.
              Nothing is saved yet.
            </div>
            {review.problems.length > 0 && (
              <div className="banner warn">
                Not extracted reliably:
                <ul>
                  {review.problems.map((p) => (
                    <li key={p}>{p}</li>
                  ))}
                </ul>
              </div>
            )}
            {review.decisions.map((d, i) => {
              const target = c.contacts.find((k) => k.id === d.targetId)
              return (
                <div className="entry stack" key={d.key}>
                  <div className="row">
                    <h3 style={{ flex: 1 }}>{label(d.key)}</h3>
                    {(
                      [
                        ['add', d.matches.length ? 'Add as separate contact' : 'Add'],
                        ...(d.matches.length ? [['update', 'Update existing'] as const] : []),
                        ['skip', 'Skip'],
                      ] as const
                    ).map(([choice, text]) => (
                      <button
                        key={choice}
                        className={`btn small ${d.choice === choice ? 'on' : ''}`}
                        aria-pressed={d.choice === choice}
                        aria-label={`${text}: entry ${i + 1}`}
                        onClick={() => set(d.key, () => ({ choice }))}
                      >
                        {text}
                      </button>
                    ))}
                  </div>
                  {d.matches.length > 0 && (
                    <div className="banner warn">
                      Possible duplicate of an existing contact. Nothing is overwritten unless you
                      choose “Update existing” and tick the field.
                    </div>
                  )}
                  {d.flags.length > 0 && (
                    <div className="banner warn">
                      {d.flags.map((f) => (
                        <div key={f}>Check: {f}</div>
                      ))}
                    </div>
                  )}
                  {d.choice !== 'skip' && (
                    <>
                      <div className="fields">
                        <TextField
                          label="Name"
                          value={d.name}
                          onChange={(name) => set(d.key, () => ({ name }))}
                          className="full"
                        />
                        <TextField
                          label="Archetype / role"
                          value={d.archetype}
                          onChange={(archetype) => set(d.key, () => ({ archetype }))}
                        />
                        <NumberField
                          label="Connection"
                          value={d.connection}
                          onChange={(connection) => set(d.key, () => ({ connection }))}
                        />
                        <NumberField
                          label="Loyalty"
                          value={d.loyalty}
                          onChange={(loyalty) => set(d.key, () => ({ loyalty }))}
                        />
                        <TextField
                          label="Description"
                          value={d.description}
                          onChange={(description) => set(d.key, () => ({ description }))}
                          multiline
                          className="full"
                        />
                      </div>
                      <div className="pictures">{d.pictures.map((p, n) => thumb(p, d.key, n))}</div>
                      <div>
                        <label className="btn small">
                          + Add pictures
                          <input
                            type="file"
                            accept="image/*"
                            multiple
                            hidden
                            onChange={(e) => {
                              const files = [...(e.target.files ?? [])]
                              e.target.value = ''
                              if (files.length) void addPictures(d.key, files)
                            }}
                          />
                        </label>
                      </div>
                    </>
                  )}
                  {d.choice === 'update' && (
                    <div className="stack" style={{ gap: 6 }}>
                      {d.matches.length > 1 && (
                        <Select
                          label="Existing contact to update"
                          value={d.targetId ?? ''}
                          onChange={(id) =>
                            set(d.key, (x) => ({
                              targetId: id,
                              take: defaultTake(
                                x,
                                c.contacts.find((k) => k.id === id),
                              ),
                            }))
                          }
                          options={c.contacts
                            .filter((k) => d.matches.includes(k.id))
                            .map((k) => ({ value: k.id, label: k.name }))}
                        />
                      )}
                      <b>Change on “{target?.name}” (Notes and favors are never changed):</b>
                      {UPDATABLE.map((f) => (
                        <Check
                          key={f}
                          label={
                            <span className="longtext">
                              {LABELS[f]} — now:{' '}
                              {target?.[f] || target?.[f] === 0 ? target[f] : 'empty'}
                            </span>
                          }
                          checked={d.take[f]}
                          onChange={(v) => set(d.key, (x) => ({ take: { ...x.take, [f]: v } }))}
                        />
                      ))}
                      <Check
                        label={`Add these pictures (it has ${target?.imageIds.length ?? 0} now)`}
                        checked={d.take.pictures}
                        onChange={(v) => set(d.key, (x) => ({ take: { ...x.take, pictures: v } }))}
                      />
                    </div>
                  )}
                </div>
              )
            })}
            {review.unassigned.length > 0 && (
              <div className="entry stack">
                <b>Pictures not matched to a contact</b>
                <div className="pictures">{review.unassigned.map((p, n) => thumb(p, '', n))}</div>
              </div>
            )}
            <div className="row">
              <span>
                Will add <b>{count('add')}</b>, update <b>{count('update')}</b>, skip{' '}
                <b>{count('skip')}</b>.
              </span>
              <span className="spacer" />
              <button className="btn" onClick={() => setReview(null)}>
                Cancel
              </button>
              <button
                className="btn primary"
                disabled={!!busy || unnamed || count('add') + count('update') === 0}
                onClick={() => void commit()}
              >
                Confirm import
              </button>
            </div>
            {unnamed && <div className="hint">Every contact being added needs a name.</div>}
          </>
        )}
      </div>
      {viewing && <Viewer src={viewing} title="Picture" onClose={() => setViewing(null)} />}
    </Panel>
  )
}
