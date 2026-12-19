import { useMemo, useState, type ReactNode } from 'react'
import { useView } from './useView'
import type { ViewTab } from '../domain/schema'
import {
  emptyView,
  moveInList,
  moveSection,
  orderedSections,
  POOL_GROUP_LABEL,
  POOL_SECTIONS,
  resetView,
  SECTIONS,
  setSectionCollapsed,
  setSectionHidden,
  VIEW_LABEL,
} from '../domain/view'
import { allPools, type Pool } from '../rules/pools'
import { useChar } from '../state/store'
import { ConfirmButton, Sheet } from './components'

/** Collapsible section. Collapsing is a display setting only; the data stays as is. */
export function ViewPanel(props: {
  tab: ViewTab
  id: string
  title: string
  children: ReactNode
  actions?: ReactNode
  module?: boolean
  className?: string
  hint?: ReactNode
}) {
  const { cfg, edit } = useView(props.tab)
  const collapsed = cfg.collapsedSections.includes(props.id)
  return (
    <section
      className={`panel compact ${props.module ? 'module' : ''} ${collapsed ? 'collapsed' : ''} ${props.className ?? ''}`}
    >
      <div className="panel-head">
        <button
          type="button"
          className="panel-toggle"
          aria-expanded={!collapsed}
          onClick={() => edit((v) => setSectionCollapsed(v, props.id, !collapsed))}
        >
          <span aria-hidden="true">{collapsed ? '▸' : '▾'}</span>
          <h2>{props.title}</h2>
        </button>
        {props.actions}
      </div>
      {!collapsed && (
        <>
          {props.hint && <p className="hint">{props.hint}</p>}
          {props.children}
        </>
      )}
    </section>
  )
}

/** "Customize View" button + sheet for a tab. `defaults` are the built-in pool lists per pool section. */
export function CustomizeView(props: { tab: ViewTab; defaults: Record<string, Pool[]> }) {
  const [open, setOpen] = useState(false)
  const { cfg } = useView(props.tab)
  return (
    <>
      <button className="btn" onClick={() => setOpen(true)}>
        Customize View{!emptyView(cfg) ? ' •' : ''}
      </button>
      {open && (
        <CustomizeSheet tab={props.tab} defaults={props.defaults} onClose={() => setOpen(false)} />
      )}
    </>
  )
}

function MoveButtons(props: {
  label: string
  index: number
  count: number
  onMove: (step: -1 | 1) => void
}) {
  return (
    <>
      <button
        className="btn small"
        aria-label={`Move ${props.label} up`}
        disabled={props.index === 0}
        onClick={() => props.onMove(-1)}
      >
        ↑
      </button>
      <button
        className="btn small"
        aria-label={`Move ${props.label} down`}
        disabled={props.index >= props.count - 1}
        onClick={() => props.onMove(1)}
      >
        ↓
      </button>
    </>
  )
}

function CustomizeSheet(props: {
  tab: ViewTab
  defaults: Record<string, Pool[]>
  onClose: () => void
}) {
  const { c } = useChar()
  const { cfg, edit } = useView(props.tab)
  const all = useMemo(() => allPools(c), [c])
  const byId = new Map(all.map((p) => [p.id, p]))
  const sections = orderedSections(props.tab, cfg)
  const title = (id: string) => SECTIONS[props.tab].find((s) => s.id === id)?.title ?? id

  /** Current explicit list, or the default list written out the first time it is edited. */
  const listFor = (id: string): string[] =>
    cfg.poolLists[id] ?? (props.defaults[id] ?? []).map((p) => p.id)

  return (
    <Sheet title={`Customize View — ${VIEW_LABEL[props.tab]}`} onClose={props.onClose}>
      <div className="stack">
        <p className="hint" style={{ margin: 0 }}>
          Saved for this character and this tab only. Hiding or removing something only changes the
          view — the data, calculations and the PDF export are not affected.
        </p>

        <h3>Sections</h3>
        <div className="items">
          {sections.map((s, i) => (
            <div key={s.id} className="item custom-row">
              <label className="check grow">
                <input
                  type="checkbox"
                  checked={!s.hidden}
                  onChange={(e) => edit((v) => setSectionHidden(v, s.id, !e.target.checked))}
                />
                <span>{s.title}</span>
              </label>
              <MoveButtons
                label={s.title}
                index={i}
                count={sections.length}
                onMove={(step) => edit((v) => moveSection(v, props.tab, s.id, step))}
              />
            </div>
          ))}
        </div>

        {POOL_SECTIONS[props.tab].map((sid) => {
          const ids = listFor(sid)
          const custom = cfg.poolLists[sid] !== undefined
          const addable = all.filter((p) => !ids.includes(p.id))
          const groups = [...new Set(addable.map((p) => p.group))]
          return (
            <div key={sid} className="stack" style={{ gap: 6 }}>
              <h3>Pools in “{title(sid)}”</h3>
              <div className="hint">
                {custom
                  ? 'Your own list. Values always come from the live calculation.'
                  : 'Default list (follows your pinned favorites). Change it to make it your own.'}
              </div>
              <div className="items">
                {ids.map((id, i) => {
                  const p = byId.get(id)
                  return (
                    <div key={id} className="item custom-row">
                      <span className="grow">
                        {p ? p.label : <span className="hint">{id} (no longer exists)</span>}
                      </span>
                      <span className="num">{p?.value ?? '—'}</span>
                      <MoveButtons
                        label={p?.label ?? id}
                        index={i}
                        count={ids.length}
                        onMove={(step) =>
                          edit((v) => void (v.poolLists[sid] = moveInList(listFor(sid), i, step)))
                        }
                      />
                      <button
                        className="btn small"
                        aria-label={`Remove ${p?.label ?? id} from this view`}
                        onClick={() =>
                          edit(
                            (v) => void (v.poolLists[sid] = listFor(sid).filter((x) => x !== id)),
                          )
                        }
                      >
                        Remove
                      </button>
                    </div>
                  )
                })}
                {ids.length === 0 && <div className="empty">No pools shown.</div>}
              </div>
              <label className="field">
                <span>Add a pool</span>
                <select
                  className="input"
                  value=""
                  onChange={(e) => {
                    const id = e.target.value
                    if (id) edit((v) => void (v.poolLists[sid] = [...listFor(sid), id]))
                  }}
                >
                  <option value="">Choose…</option>
                  {groups.map((g) => (
                    <optgroup key={g} label={POOL_GROUP_LABEL[g]}>
                      {addable
                        .filter((p) => p.group === g)
                        .map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.label}
                          </option>
                        ))}
                    </optgroup>
                  ))}
                </select>
              </label>
              {custom && (
                <button
                  className="btn small"
                  onClick={() => edit((v) => void delete v.poolLists[sid])}
                >
                  Back to default list
                </button>
              )}
            </div>
          )
        })}

        <div className="row">
          <ConfirmButton
            label="Reset this tab to the default view"
            confirmLabel="Tap again to reset"
            onConfirm={() => edit(resetView)}
          />
          <span className="spacer" />
          <button className="btn primary" onClick={props.onClose}>
            Done
          </button>
        </div>
      </div>
    </Sheet>
  )
}
