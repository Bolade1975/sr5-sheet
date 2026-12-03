import { useLayoutEffect, useRef, useState } from 'react'
import { putImage } from '../db/db'
import type { Contact } from '../domain/schema'
import { ConfirmButton, Sheet } from './components'
import { prepareImage } from './image'
import { profileId, useImages } from './imageStore'

export function Thumb(props: { contact: Contact }) {
  const id = profileId(props.contact)
  const images = useImages(id ? [id] : [])
  return id && images[id] ? <img className="thumb" src={images[id]} alt="" /> : null
}

export function Viewer(props: { src: string; title: string; onClose: () => void }) {
  const [zoomed, setZoomed] = useState(false)
  return (
    <Sheet title={props.title} onClose={props.onClose}>
      <div className="row" style={{ marginBottom: 8 }}>
        <button className="btn small" aria-pressed={zoomed} onClick={() => setZoomed(!zoomed)}>
          {zoomed ? 'Fit to width' : 'Zoom in'}
        </button>
      </div>
      <div className={`viewer ${zoomed ? 'zoomed' : ''}`}>
        <img src={props.src} alt={props.title} />
      </div>
    </Sheet>
  )
}

/** View, add, replace and remove a contact's pictures. */
export function ContactPictures(props: {
  contact: Contact
  onChange: (patch: Pick<Contact, 'imageIds' | 'profileImageId'>) => void
}) {
  const k = props.contact
  const images = useImages(k.imageIds)
  const profile = profileId(k)
  const [viewing, setViewing] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const replacing = useRef<string | null>(null)
  const replaceInput = useRef<HTMLInputElement>(null)
  const name = k.name || 'Unnamed contact'
  // Reading pictures takes a moment; patches must build on the newest contact.
  const latest = useRef(k)
  useLayoutEffect(() => {
    latest.current = k
  })

  const store = async (files: File[]) => {
    setBusy(true)
    setError(null)
    const ids: string[] = []
    try {
      for (const f of files) ids.push(await putImage(await prepareImage(f)))
    } catch (e) {
      setError(`Could not add a picture: ${e instanceof Error ? e.message : String(e)}`)
    }
    setBusy(false)
    return ids
  }

  const add = async (files: File[]) => {
    const ids = await store(files)
    if (!ids.length) return
    const now = latest.current
    const imageIds = [...now.imageIds, ...ids]
    props.onChange({ imageIds, profileImageId: now.profileImageId ?? imageIds[0]! })
  }

  const replace = async (file: File, old: string) => {
    const [id] = await store([file])
    if (!id) return
    const now = latest.current
    props.onChange({
      imageIds: now.imageIds.map((x) => (x === old ? id : x)),
      profileImageId: now.profileImageId === old ? id : now.profileImageId,
    })
  }

  const remove = (old: string) => {
    const imageIds = k.imageIds.filter((x) => x !== old)
    props.onChange({
      imageIds,
      profileImageId: profile === old ? (imageIds[0] ?? null) : profile,
    })
  }

  return (
    <div className="stack" style={{ gap: 8 }}>
      <b>Pictures</b>
      <div className="pictures">
        {k.imageIds.map((id, i) => (
          <div className={`picture ${id === profile ? 'profile' : ''}`} key={id}>
            <button
              type="button"
              className="shot"
              aria-label={`View picture ${i + 1} of ${name}`}
              onClick={() => images[id] && setViewing(images[id]!)}
            >
              {images[id] ? <img src={images[id]} alt="" /> : <span>Picture missing</span>}
            </button>
            {id === profile ? (
              <span className="badge cyan">profile picture</span>
            ) : (
              <button
                type="button"
                className="btn small"
                onClick={() => props.onChange({ imageIds: k.imageIds, profileImageId: id })}
              >
                Set as profile
              </button>
            )}
            <button
              type="button"
              className="btn small"
              disabled={busy}
              onClick={() => {
                replacing.current = id
                replaceInput.current?.click()
              }}
            >
              Replace
            </button>
            <ConfirmButton className="small" label="Remove" onConfirm={() => remove(id)} />
          </div>
        ))}
      </div>
      <div className="row">
        <label className="btn">
          {busy ? 'Adding…' : '+ Add pictures'}
          <input
            type="file"
            accept="image/*"
            multiple
            hidden
            disabled={busy}
            onChange={(e) => {
              const files = [...(e.target.files ?? [])]
              e.target.value = ''
              if (files.length) void add(files)
            }}
          />
        </label>
        <input
          ref={replaceInput}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (f && replacing.current) void replace(f, replacing.current)
          }}
        />
      </div>
      {error && <div className="banner">{error}</div>}
      {viewing && <Viewer src={viewing} title={name} onClose={() => setViewing(null)} />}
    </div>
  )
}

/** Read-only contact card, opened from a campaign note. */
export function ContactCard(props: { contact: Contact; onClose: () => void }) {
  const k = props.contact
  const images = useImages(k.imageIds)
  return (
    <Sheet title={k.name || 'Unnamed contact'} onClose={props.onClose}>
      <div className="stack">
        <div className="hint">
          {[
            k.archetype,
            k.connection !== null ? `Connection ${k.connection}` : '',
            k.loyalty !== null ? `Loyalty ${k.loyalty}` : '',
          ]
            .filter(Boolean)
            .join(' · ')}
        </div>
        {k.description && <div className="longtext">{k.description}</div>}
        {k.notes && (
          <div>
            <b>Notes</b>
            <div className="longtext">{k.notes}</div>
          </div>
        )}
        {k.imageIds.map(
          (id) =>
            images[id] && <img key={id} src={images[id]} alt="" style={{ maxWidth: '100%' }} />,
        )}
      </div>
    </Sheet>
  )
}
