import { Fragment, useState, type ReactNode } from 'react'
import { displayName } from '../../domain/factory'
import type { Modifier } from '../../domain/schema'
import { safeFilename } from '../../domain/transfer'
import {
  armorValue,
  conditionMonitor,
  edge,
  initiative,
  limit,
  matrixMonitor,
  overflow,
  relevantInitModes,
  woundModifier,
  type Derived,
} from '../../rules/engine'
import { buildLoadout, modState, type LoadoutVehicle } from '../../rules/loadout'
import { allPools, favoritePools, type Pool } from '../../rules/pools'
import { useChar } from '../../state/store'
import { Readout } from '../../ui/components'
import { Compact, PoolLine } from '../../ui/compact'
import { CustomizeView, ViewPanel } from '../../ui/viewUi'
import { useView } from '../../ui/useView'
import { sectionPools, visibleSectionIds } from '../../domain/view'
import { downloadBlob } from '../../ui/download'
import { fmtSigned, todayIso } from '../../ui/format'

const DEFENSE_IDS = [
  'pool.defense',
  'pool.fullDefense',
  'pool.dodge',
  'pool.block',
  'pool.fullDefenseDodge',
  'pool.fullDefenseBlock',
]
const RESIST_IDS = ['pool.damageResistance']

/** Compact label/value list that wraps instead of truncating. */
function Stats(props: { items: [string, ReactNode][] }) {
  return (
    <dl className="stats">
      {props.items.map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v === '' || v === null || v === undefined ? '—' : v}</dd>
        </div>
      ))}
    </dl>
  )
}

function ModList(props: { mods: Modifier[] }) {
  if (!props.mods.length) return null
  return (
    <ul className="mod-list">
      {props.mods.map((m) => (
        <li key={m.id}>
          <b>{fmtSigned(m.value)}</b> {m.name || 'Unnamed modifier'}{' '}
          <span className="hint">({modState(m)})</span>
        </li>
      ))}
    </ul>
  )
}

function initDisplay(score: Derived, diceText: string) {
  return score.value === null ? undefined : `${score.value} + ${diceText}`
}

export function LoadoutTab() {
  const { c } = useChar()
  const lo = buildLoadout(c)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  // Only pools the player has starred (Pools / Skills tabs) are listed by default.
  const favs = favoritePools(c)
  const defenseIds = [...DEFENSE_IDS, ...RESIST_IDS]
  const defense = favs.filter((p) => defenseIds.includes(p.id))
  const resist: Pool[] = []
  const other = favs.filter((p) => !defenseIds.includes(p.id))
  const e = edge(c)
  const wound = woundModifier(c)

  const exportPdf = async () => {
    setBusy(true)
    setMsg(null)
    try {
      const { renderPdf } = await import('../../pdf/exportPdf')
      const blob = await renderPdf(c, {
        mode: 'loadout',
        includeNotes: false,
        includeHistory: false,
        exportDate: new Date(),
      })
      const name = `${safeFilename(displayName(c))}-${todayIso()}-loadout.pdf`
      downloadBlob(name, blob)
      setMsg({
        ok: true,
        text: `Saved ${name} (${Math.round(blob.size / 1024)} KB) to your downloads. Send it to your GM yourself — the app never sends anything.`,
      })
    } catch (err) {
      setMsg({
        ok: false,
        text: `PDF export failed: ${err instanceof Error ? err.message : String(err)}`,
      })
    } finally {
      setBusy(false)
    }
  }

  const all = allPools(c)
  const { cfg } = useView('loadout')
  const defaultDefense = [...defense, ...resist]
  const defensePools = sectionPools(all, cfg, 'defense', defaultDefense)
  const otherPools = sectionPools(all, cfg, 'pools', other)
  const armorNow = armorValue(c)

  const sections: Record<string, ReactNode> = {
    defense: (
      <ViewPanel tab="loadout" id="defense" title="Defense & Damage Resistance">
        <div className="lines cols">
          {defensePools.map((p) => (
            <PoolLine key={p.id} pool={p} />
          ))}
          {defensePools.length === 0 && (
            <div className="empty">
              No pools marked — star pools on the Pools tab, or use Customize View.
            </div>
          )}
        </div>
        {c.play.fullDefense && <p className="hint">Full Defense is switched on (Play tab).</p>}
      </ViewPanel>
    ),
    initiative: (
      <ViewPanel tab="loadout" id="initiative" title="Initiative · Edge · Condition">
        <div className="readouts">
          {relevantInitModes(c).map((m) => {
            const i = initiative(c, m)
            return (
              <Readout
                key={m}
                d={i.score}
                label={i.score.label.replace(' Initiative', '')}
                display={initDisplay(i.score, `${i.dice.value ?? '?'}D6`)}
              />
            )
          })}
        </div>
        <Stats
          items={[
            ['Edge', e.total === null ? 'needs input' : `${e.remaining} of ${e.total} remaining`],
            [
              'Physical',
              `${c.play.physicalDamage} / ${conditionMonitor(c, 'physical').value ?? '?'}`,
            ],
            ['Stun', `${c.play.stunDamage} / ${conditionMonitor(c, 'stun').value ?? '?'}`],
            ['Overflow', `${c.play.overflowDamage} / ${overflow(c).value ?? '?'}`],
            [
              'Wound modifier',
              <span key="w" className={wound.value ? 'neg' : ''}>
                {fmtSigned(wound.value ?? 0)}
              </span>,
            ],
          ]}
        />
      </ViewPanel>
    ),
    limits: (
      <ViewPanel tab="loadout" id="limits" title="Limits">
        <div className="readouts">
          <Readout d={limit(c, 'physical')} label="Physical" />
          <Readout d={limit(c, 'mental')} label="Mental" />
          <Readout d={limit(c, 'social')} label="Social" />
          {c.modules.magic && <Readout d={limit(c, 'astral')} label="Astral" />}
          <Readout d={armorNow} label="Armor (worn)" />
        </div>
      </ViewPanel>
    ),
    pools: (
      <ViewPanel tab="loadout" id="pools" title="Favorite & general pools" className="span-all">
        <div className="lines cols">
          {otherPools.map((p) => (
            <PoolLine key={p.id} pool={p} />
          ))}
          {otherPools.length === 0 && (
            <div className="empty">
              No pools marked — star pools on the Pools tab, or use Customize View.
            </div>
          )}
        </div>
      </ViewPanel>
    ),
    weapons:
      lo.ranged.length > 0 || lo.melee.length > 0 ? (
        <ViewPanel tab="loadout" id="weapons" title="Carried weapons" className="span-all">
          <div className="lines cols">
            {lo.ranged.map(({ item: w, pool, mods }) => (
              <PoolLine
                key={w.id}
                pool={pool}
                extra={
                  <>
                    <span className="hint">
                      DV {w.damage || '—'} · AP {w.ap || '—'}
                    </span>
                    {w.active && <span className="badge cyan">active</span>}
                  </>
                }
                details={
                  <>
                    <Stats
                      items={[
                        ['DV', w.damage],
                        ['AP', w.ap],
                        ['Accuracy', pool.limit?.value ?? w.accuracy ?? ''],
                        ['Mode', w.mode],
                        ['RC', w.rc],
                        [
                          'Ammo',
                          `${w.ammoCurrent ?? '—'}/${w.ammoCapacity ?? '—'}${w.ammoType ? ` ${w.ammoType}` : ''}`,
                        ],
                        ['Spare', w.ammoSpare],
                      ]}
                    />
                    <ModList mods={mods} />
                  </>
                }
              />
            ))}
            {lo.melee.map(({ item: w, pool, mods }) => (
              <PoolLine
                key={w.id}
                pool={pool}
                extra={
                  <>
                    <span className="hint">
                      DV {w.damage || '—'} · AP {w.ap || '—'}
                    </span>
                    {w.active && <span className="badge cyan">active</span>}
                  </>
                }
                details={
                  <>
                    <Stats
                      items={[
                        ['DV', w.damage],
                        ['AP', w.ap],
                        ['Accuracy', pool.limit?.value ?? w.accuracy ?? ''],
                        ['Reach', w.reach ?? ''],
                      ]}
                    />
                    <ModList mods={mods} />
                  </>
                }
              />
            ))}
          </div>
        </ViewPanel>
      ) : null,
    armor:
      lo.armor.length > 0 ? (
        <ViewPanel
          tab="loadout"
          id="armor"
          title="Carried armor"
          hint="Only worn armor counts toward Armor (p. 169)."
        >
          <div className="lines cols">
            {lo.armor.map(({ item: a, mods }) => (
              <Compact
                key={a.id}
                summary={a.name || 'Unnamed armor'}
                value={a.rating === null ? '—' : `${a.accessory ? '+' : ''}${a.rating}`}
                badges={
                  a.equipped ? (
                    <span className="badge cyan">worn</span>
                  ) : (
                    <span className="badge">not worn</span>
                  )
                }
              >
                {a.notes ? <div className="hint">{a.notes}</div> : null}
                {mods.length > 0 ? <ModList mods={mods} /> : null}
                {!a.notes && mods.length === 0 ? (
                  <div className="hint">No further details.</div>
                ) : null}
              </Compact>
            ))}
          </div>
          <div className="readouts" style={{ marginTop: 8 }}>
            <Readout d={armorNow} label="Armor in use" />
          </div>
        </ViewPanel>
      ) : null,
    gear:
      lo.gear.length > 0 || lo.devices.length > 0 || lo.foci.length > 0 || lo.rccCarried ? (
        <ViewPanel tab="loadout" id="gear" title="Carried gear">
          <div className="lines cols">
            {lo.gear.map(({ item: g, mods }) => (
              <Compact
                key={g.id}
                summary={g.name || 'Unnamed item'}
                value={
                  g.quantity !== null && g.quantity !== undefined ? `×${g.quantity}` : undefined
                }
                badges={g.category ? <span className="hint">{g.category}</span> : undefined}
              >
                <Stats
                  items={[
                    ['Rating', g.rating ?? ''],
                    ['Qty', g.quantity ?? ''],
                  ]}
                />
                {g.notes && <div className="hint">{g.notes}</div>}
                <ModList mods={mods} />
              </Compact>
            ))}
            {lo.devices.map(({ item: d, mods }) => (
              <Compact
                key={d.id}
                summary={d.name || 'Unnamed device'}
                value={`DR ${d.deviceRating ?? '—'}`}
                badges={
                  <>
                    <span className="badge magenta">{d.type}</span>
                    {d.active && <span className="badge cyan">active</span>}
                  </>
                }
              >
                <Stats
                  items={[
                    ['DR', d.deviceRating ?? ''],
                    ['ATT', d.attack ?? ''],
                    ['SLZ', d.sleaze ?? ''],
                    ['DP', d.dataProcessing ?? ''],
                    ['FW', d.firewall ?? ''],
                    [
                      'Matrix CM',
                      `${d.matrixDamage}/${matrixMonitor(c, `device.${d.id}.cm`, d.deviceRating, 'Matrix').value ?? '?'}`,
                    ],
                  ]}
                />
                <ModList mods={mods} />
              </Compact>
            ))}
            {lo.foci.map(({ item: f, mods }) => (
              <Compact
                key={f.id}
                summary={f.name || 'Unnamed focus'}
                value={`F${f.force ?? '—'}`}
                badges={
                  <>
                    {f.type && <span className="hint">{f.type}</span>}
                    {f.active && <span className="badge cyan">active</span>}
                  </>
                }
              >
                <Stats
                  items={[
                    ['Force', f.force ?? ''],
                    ['Bonded', f.bonded ? 'yes' : 'no'],
                  ]}
                />
                <ModList mods={mods} />
              </Compact>
            ))}
            {lo.rccCarried && (
              <Compact
                summary={c.rigger.rcc.name || 'Rigger Command Console'}
                value={`DR ${c.rigger.rcc.deviceRating ?? '—'}`}
                badges={<span className="badge magenta">RCC</span>}
              >
                <Stats
                  items={[
                    ['DR', c.rigger.rcc.deviceRating ?? ''],
                    ['DP', c.rigger.rcc.dataProcessing ?? ''],
                    ['FW', c.rigger.rcc.firewall ?? ''],
                    ['Noise Red.', c.rigger.rcc.noiseReduction ?? ''],
                    ['Sharing', c.rigger.rcc.sharing ?? ''],
                    [
                      'Matrix CM',
                      `${c.rigger.rcc.matrixDamage}/${matrixMonitor(c, 'rcc.cm', c.rigger.rcc.deviceRating, 'RCC').value ?? '?'}`,
                    ],
                  ]}
                />
              </Compact>
            )}
          </div>
        </ViewPanel>
      ) : null,
    vehicles:
      lo.vehicles.length > 0 ? (
        <ViewPanel
          tab="loadout"
          id="vehicles"
          title="Vehicles & drones"
          className="span-all"
          module
        >
          <div className="lines cols">
            {lo.vehicles.map((lv) => (
              <VehicleLine key={lv.vehicle.id} lv={lv} />
            ))}
          </div>
        </ViewPanel>
      ) : null,
  }

  return (
    <div className="grid loadout">
      <section className="panel span-all compact">
        <div className="panel-head">
          <h2>Current Loadout</h2>
          <span className="spacer" />
          <CustomizeView tab="loadout" defaults={{ defense: defaultDefense, pools: other }} />
          <button className="btn primary" disabled={busy} onClick={() => void exportPdf()}>
            {busy ? 'Generating…' : 'Export Current Loadout PDF'}
          </button>
        </div>
        <p className="hint" style={{ margin: 0 }}>
          {lo.count === 0
            ? 'Nothing is marked Carried yet — tick “Carried” on the Gear & Ware, Rigger, Matrix or Magic tabs. '
            : `${lo.count} carried item${lo.count === 1 ? '' : 's'}. `}
          Carried only lists gear here; it never equips armor, activates weapons or switches on
          bonuses. Tap a line for its calculation and manual override. The PDF always contains
          everything, whatever is hidden or collapsed here.
        </p>
        {msg && <div className={`banner ${msg.ok ? 'info' : ''}`}>{msg.text}</div>}
        {lo.warnings.length > 0 && (
          <div className="banner warn" style={{ marginTop: 8 }}>
            {lo.warnings.map((w, i) => (
              <div key={i}>{w}</div>
            ))}
          </div>
        )}
      </section>
      {visibleSectionIds('loadout', cfg).map((id) => (
        <Fragment key={id}>{sections[id]}</Fragment>
      ))}
    </div>
  )
}

function VehicleLine(props: { lv: LoadoutVehicle }) {
  const { lv } = props
  const v = lv.vehicle
  return (
    <Compact
      className="vehicle-line"
      summary={v.name || 'Unnamed'}
      value={`${v.damage}/${lv.conditionMonitor.value ?? '?'}`}
      badges={
        <>
          <span className="badge magenta">{v.kind === 'drone' ? 'Drone' : 'Vehicle'}</span>
          <span className="hint">
            Hand. {v.handling || '—'} · Speed {v.speed || '—'} · Body {v.body ?? '—'} · Armor{' '}
            {v.armor ?? '—'}
          </span>
        </>
      }
    >
      <div className="stack">
        <Stats
          items={[
            ['Handling', v.handling],
            ['Speed', v.speed],
            ['Accel', v.acceleration],
            ['Body', v.body ?? ''],
            ['Armor', v.armor ?? ''],
            ['Pilot', v.pilot ?? ''],
            ['Sensor', v.sensor ?? ''],
            ['Seats', v.seats ?? ''],
            ['Device Rating', v.deviceRating ?? ''],
            ['Condition', `${v.damage} / ${lv.conditionMonitor.value ?? '?'}`],
            ['Matrix', `${v.matrixDamage} / ${lv.matrixMonitor.value ?? '?'}`],
          ]}
        />
        {lv.warnings.length > 0 && (
          <div className="banner warn">
            {lv.warnings.map((w, i) => (
              <div key={i}>{w}</div>
            ))}
          </div>
        )}
        <div className="grid">
          <div className="stack" style={{ gap: 6 }}>
            <b>Mounted weapons</b>
            {lv.weapons.length === 0 && (
              <div className="empty">
                None linked — set “Mounted on vehicle/drone” on a ranged weapon (Gear & Ware).
              </div>
            )}
            {lv.weapons.map((w) => (
              <div key={w.id}>
                <b>{w.name || 'Unnamed weapon'}</b>
                <Stats
                  items={[
                    ['DV', w.damage],
                    ['AP', w.ap],
                    ['Acc', w.accuracy ?? ''],
                    ['Mode', w.mode],
                    ['RC', w.rc],
                    [
                      'Ammo',
                      `${w.ammoCurrent ?? '—'}/${w.ammoCapacity ?? '—'}${w.ammoType ? ` ${w.ammoType}` : ''}`,
                    ],
                    ['Spare', w.ammoSpare],
                  ]}
                />
              </div>
            ))}
            {v.weapons && <div className="hint">Weapon notes: {v.weapons}</div>}
            {v.ammo && <div className="hint">Ammunition: {v.ammo}</div>}
          </div>
          <div className="stack" style={{ gap: 6 }}>
            <b>
              Autosofts{' '}
              {lv.autosoftSource && (
                <span className="hint">
                  ({lv.autosoftSource === 'drone' ? 'installed on this unit' : 'shared via RCC'})
                </span>
              )}
            </b>
            {lv.autosofts.length === 0 && <div className="empty">None.</div>}
            {lv.autosofts.map((a) => (
              <div key={a.id}>
                {a.name || 'Unnamed autosoft'} <b className="num">{a.rating ?? '—'}</b>
                {a.kind === 'other' && (
                  <span className="hint"> · type not set (not used in pools)</span>
                )}
              </div>
            ))}
            {v.sensors && <div className="hint">Sensors: {v.sensors}</div>}
            {v.mods && <div className="hint">Mods: {v.mods}</div>}
          </div>
        </div>
        <div className="lines cols">
          <PoolLine pool={lv.damageResistance} />
        </div>
        {lv.modes.map((m) => (
          <section key={m.mode} className="mode-block">
            <h3>{m.title}</h3>
            {m.message ? (
              <div className="hint">{m.message}</div>
            ) : (
              <>
                {m.initiative.length > 0 && (
                  <div className="readouts">
                    {m.initiative.map((i) => (
                      <Readout
                        key={i.label}
                        d={i.score}
                        label={i.label}
                        display={initDisplay(i.score, i.diceText)}
                      />
                    ))}
                  </div>
                )}
                <div className="lines cols">
                  {m.pools.map((p) => (
                    <PoolLine key={p.id} pool={p} />
                  ))}
                </div>
                {m.notes.map((n, i) => (
                  <div key={i} className="hint">
                    {n}
                  </div>
                ))}
              </>
            )}
          </section>
        ))}
        {v.notes && <div className="hint">Notes: {v.notes}</div>}
      </div>
    </Compact>
  )
}
