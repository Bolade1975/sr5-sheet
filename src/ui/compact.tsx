import { useState, type ReactNode } from 'react'
import type { Pool } from '../rules/pools'
import { Breakdown } from './components'
import { fmtSigned } from './format'

/** One compact, tappable line that expands in place. Long text wraps instead of being cut. */
export function Compact(props: {
  summary: ReactNode
  /** Short key values shown on the right of the collapsed line. */
  value?: ReactNode
  badges?: ReactNode
  children?: ReactNode
  defaultOpen?: boolean
  className?: string
}) {
  const [open, setOpen] = useState(props.defaultOpen ?? false)
  const hasBody =
    props.children !== undefined && props.children !== null && props.children !== false
  return (
    <div className={`line ${open ? 'open' : ''} ${props.className ?? ''}`}>
      <button
        type="button"
        className="line-head"
        aria-expanded={hasBody ? open : undefined}
        onClick={() => hasBody && setOpen(!open)}
      >
        <span className="line-chev" aria-hidden="true">
          {hasBody ? (open ? '▾' : '▸') : ''}
        </span>
        <span className="line-name">{props.summary}</span>
        {props.value !== undefined && <span className="line-value num">{props.value}</span>}
        {props.badges && <span className="line-badges">{props.badges}</span>}
      </button>
      {open && hasBody && <div className="line-body">{props.children}</div>}
    </div>
  )
}

/**
 * Compact dice-pool line: name, total and limit; tap for the calculation (which
 * parts are included, what is only conditional) and the manual override.
 */
export function PoolLine(props: { pool: Pool; extra?: ReactNode; details?: ReactNode }) {
  const p = props.pool
  const limitText = p.limit ? (p.limit.value !== null ? `${p.limit.value}` : p.limit.label) : null
  const included = p.parts.filter((x) => x.kind === 'wound' || x.kind === 'situational')
  return (
    <Compact
      summary={
        <>
          {p.label} {p.overridden && <span className="badge">OVERRIDE</span>}
        </>
      }
      value={
        <>
          {p.value ?? '—'}
          {p.limit && p.limit.value !== null && <small>[{limitText}]</small>}
        </>
      }
      badges={
        <>
          {p.limit && p.limit.value === null && <span className="hint">limit: {limitText}</span>}
          {p.missing.length > 0 && <span className="badge red">needs: {p.missing.join(', ')}</span>}
          {included.length > 0 && (
            <span className="hint">
              incl.{' '}
              {included
                .map(
                  (x) => `${fmtSigned(x.value)} ${x.kind === 'wound' ? 'wounds' : 'situational'}`,
                )
                .join(', ')}
            </span>
          )}
          {p.conditional.length > 0 && (
            <span className="badge magenta">{p.conditional.length} conditional</span>
          )}
          {props.extra}
        </>
      }
    >
      <Breakdown d={p} limit={p.limit} specs={p.specializations} conditions={p.conditions} />
      {props.details}
    </Compact>
  )
}
