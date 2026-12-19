import { useState } from 'react'
import { undoImport } from '../../import/apply'
import { useChar } from '../../state/store'
import { ConfirmButton, Panel } from '../../ui/components'
import { NumberField, TextField } from '../../ui/fields'
import { newId } from '../../domain/factory'
import { moveInList } from '../../domain/view'
import { fmtNuyen } from '../../ui/format'
import { ItemList } from '../../ui/ItemList'
import { NOTES_FIELD } from '../../ui/fieldDefs'
import { ContactPictures, Thumb } from '../../ui/pictures'
import { ContactImport } from './ContactImport'

export function SocialTab() {
  const { c, update } = useChar()
  const [importing, setImporting] = useState(false)
  const [undone, setUndone] = useState<string[] | null>(null)
  const log = c.contactImport
  return (
    <div className="grid wide">
      {importing && <ContactImport onClose={() => setImporting(false)} />}
      <Panel
        title="Party Members"
        className="span-all"
        hint="Names of the other player characters. Shown at the top of every tab; kept separate from Contacts and NPCs."
        actions={
          <button
            className="btn"
            onClick={() => update((x) => void x.partyMembers.push({ id: newId(), name: '' }))}
          >
            + Add PC
          </button>
        }
      >
        <div className="items">
          {c.partyMembers.map((m, i) => (
            <div key={m.id} className="item custom-row">
              <TextField
                label="PC Name"
                className="grow"
                value={m.name}
                onChange={(v) =>
                  update(
                    (x) =>
                      void (x.partyMembers = x.partyMembers.map((y) =>
                        y.id === m.id ? { ...y, name: v } : y,
                      )),
                  )
                }
              />
              <button
                className="btn small"
                aria-label={`Move ${m.name || 'PC'} up`}
                disabled={i === 0}
                onClick={() =>
                  update((x) => void (x.partyMembers = moveInList(x.partyMembers, i, -1)))
                }
              >
                ↑
              </button>
              <button
                className="btn small"
                aria-label={`Move ${m.name || 'PC'} down`}
                disabled={i === c.partyMembers.length - 1}
                onClick={() =>
                  update((x) => void (x.partyMembers = moveInList(x.partyMembers, i, 1)))
                }
              >
                ↓
              </button>
              <ConfirmButton
                label="Remove"
                confirmLabel="Tap again"
                onConfirm={() =>
                  update((x) => void (x.partyMembers = x.partyMembers.filter((y) => y.id !== m.id)))
                }
              />
            </div>
          ))}
          {c.partyMembers.length === 0 && <div className="empty">No party members added.</div>}
        </div>
      </Panel>
      <Panel
        title="Contacts"
        className="span-all"
        actions={
          <div className="row">
            {log && (
              <ConfirmButton
                label="Undo last import"
                confirmLabel={`Tap again: undo ${log.added.length} added, ${log.updated.length} updated`}
                onConfirm={() => {
                  const draft = structuredClone(c)
                  const kept = undoImport(draft)
                  update((x) => void undoImport(x))
                  setUndone(kept)
                }}
              />
            )}
            <button className="btn" onClick={() => setImporting(true)}>
              Import contacts…
            </button>
          </div>
        }
      >
        {undone && (
          <div className="banner info" style={{ marginBottom: 8 }}>
            Import undone.
            {undone.map((k) => (
              <div key={k}>{k}</div>
            ))}
          </div>
        )}
        <ItemList
          items={c.contacts}
          onChange={(v) => update((x) => void (x.contacts = v))}
          make={() => ({
            name: '',
            archetype: '',
            connection: null,
            loyalty: null,
            favor: '',
            notes: '',
            description: '',
            imageIds: [],
            profileImageId: null,
          })}
          lead={(k) => <Thumb contact={k} />}
          preview={(k) =>
            (k.description || k.notes || k.favor) && (
              <div className="item-preview stack" style={{ gap: 6 }}>
                {k.description && <div className="longtext">{k.description}</div>}
                {k.favor && <div className="longtext hint">Favors / chips: {k.favor}</div>}
                {k.notes && <div className="longtext hint">Notes: {k.notes}</div>}
              </div>
            )
          }
          extra={(k) => (
            <ContactPictures
              contact={k}
              onChange={(patch) =>
                update(
                  (x) =>
                    void (x.contacts = x.contacts.map((y) =>
                      y.id === k.id ? { ...y, ...patch } : y,
                    )),
                )
              }
            />
          )}
          title={(k) => (
            <>
              {k.name || 'Unnamed contact'}{' '}
              {k.archetype && <span className="hint">({k.archetype})</span>}
            </>
          )}
          columns={[
            { label: 'Connection', get: (k) => k.connection ?? '—' },
            { label: 'Loyalty', get: (k) => k.loyalty ?? '—' },
          ]}
          addLabel="Add contact"
          fields={[
            { key: 'name', label: 'Name', type: 'text', full: true },
            { key: 'archetype', label: 'Archetype / role', type: 'text' },
            { key: 'connection', label: 'Connection', type: 'int' },
            { key: 'loyalty', label: 'Loyalty', type: 'int' },
            { key: 'favor', label: 'Favors / chips', type: 'text' },
            { key: 'description', label: 'Description', type: 'textarea' },
            NOTES_FIELD,
          ]}
        />
      </Panel>

      <Panel title="Reputation">
        <div className="fields">
          <NumberField
            label="Street Cred"
            value={c.reputation.streetCred}
            onChange={(v) => update((x) => void (x.reputation.streetCred = v))}
          />
          <NumberField
            label="Notoriety"
            value={c.reputation.notoriety}
            onChange={(v) => update((x) => void (x.reputation.notoriety = v))}
          />
          <NumberField
            label="Public Awareness"
            value={c.reputation.publicAwareness}
            onChange={(v) => update((x) => void (x.reputation.publicAwareness = v))}
          />
        </div>
      </Panel>

      <Panel title="SINs">
        <ItemList
          items={c.sins}
          onChange={(v) => update((x) => void (x.sins = v))}
          make={() => ({ name: '', rating: null, fake: true, notes: '' })}
          title={(s) => (
            <>
              {s.name || 'Unnamed SIN'}{' '}
              {s.fake ? (
                <span className="badge">fake</span>
              ) : (
                <span className="badge cyan">real</span>
              )}
            </>
          )}
          columns={[{ label: 'Rating', get: (s) => s.rating ?? '—' }]}
          addLabel="Add SIN"
          fields={[
            { key: 'name', label: 'Identity / SIN', type: 'text', full: true },
            { key: 'rating', label: 'Rating', type: 'int' },
            { key: 'fake', label: 'Fake SIN', type: 'bool' },
            NOTES_FIELD,
          ]}
        />
      </Panel>

      <Panel title="Licenses">
        <ItemList
          items={c.licenses}
          onChange={(v) => update((x) => void (x.licenses = v))}
          make={() => ({ name: '', rating: null, sinId: null, notes: '' })}
          title={(l) => (
            <>
              {l.name || 'Unnamed license'}{' '}
              {l.sinId && (
                <span className="hint">
                  ({c.sins.find((s) => s.id === l.sinId)?.name ?? 'SIN'})
                </span>
              )}
            </>
          )}
          columns={[{ label: 'Rating', get: (l) => l.rating ?? '—' }]}
          addLabel="Add license"
          fields={[
            { key: 'name', label: 'License', type: 'text', full: true },
            { key: 'rating', label: 'Rating', type: 'int' },
            {
              key: 'sinId',
              label: 'Tied to SIN',
              type: 'select',
              options: [
                { value: '', label: '— none —' },
                ...c.sins.map((s) => ({ value: s.id, label: s.name || 'SIN' })),
              ],
            },
            NOTES_FIELD,
          ]}
        />
      </Panel>

      <Panel title="Lifestyles">
        <ItemList
          items={c.lifestyles}
          onChange={(v) => update((x) => void (x.lifestyles = v))}
          make={() => ({
            name: '',
            level: '',
            monthlyCost: null,
            monthsPaid: null,
            primary: false,
            notes: '',
          })}
          title={(l) => (
            <>
              {l.primary && <span className="badge cyan">primary</span>}{' '}
              {l.name || 'Unnamed lifestyle'} {l.level && <span className="hint">({l.level})</span>}
            </>
          )}
          columns={[
            { label: 'Cost/mo', get: (l) => fmtNuyen(l.monthlyCost) },
            { label: 'Months paid', get: (l) => l.monthsPaid ?? '—' },
          ]}
          addLabel="Add lifestyle"
          fields={[
            { key: 'name', label: 'Lifestyle / location', type: 'text', full: true },
            { key: 'level', label: 'Level (Street…Luxury)', type: 'text' },
            { key: 'monthlyCost', label: 'Monthly cost (¥)', type: 'int' },
            { key: 'monthsPaid', label: 'Months prepaid', type: 'int' },
            { key: 'primary', label: 'Primary lifestyle', type: 'bool' },
            NOTES_FIELD,
          ]}
        />
      </Panel>
    </div>
  )
}
