import { useEffect, useState } from 'react'

/** Full-size, uncropped view of a stored image. Closes via button, backdrop tap or Escape. */
export function Lightbox(props: { src: string; title: string; onClose: () => void }) {
  const { onClose } = props
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div
      className="lightbox"
      role="dialog"
      aria-modal="true"
      aria-label={props.title}
      onClick={onClose}
    >
      <button
        type="button"
        className="btn primary lightbox-close"
        aria-label="Close portrait"
        onClick={onClose}
      >
        ✕ Close
      </button>
      <img src={props.src} alt={props.title} onClick={(e) => e.stopPropagation()} />
    </div>
  )
}

/** Cropped thumbnail portrait; tapping it opens the whole image. Editing lives elsewhere. */
export function PortraitImage(props: { src: string; alt: string }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button
        type="button"
        className="portrait-btn"
        aria-label={`Enlarge ${props.alt}`}
        onClick={() => setOpen(true)}
      >
        <img className="portrait" src={props.src} alt="" />
      </button>
      {open && <Lightbox src={props.src} title={props.alt} onClose={() => setOpen(false)} />}
    </>
  )
}
