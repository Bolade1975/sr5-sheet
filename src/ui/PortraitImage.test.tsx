import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { PortraitImage } from './PortraitImage'

const SRC = 'data:image/jpeg;base64,AAAA'

describe('PortraitImage', () => {
  it('opens the full image and closes via button, backdrop and Escape', () => {
    render(<PortraitImage src={SRC} alt="Portrait" />)
    expect(screen.queryByRole('dialog')).toBeNull()
    const open = () => fireEvent.click(screen.getByRole('button', { name: 'Enlarge Portrait' }))

    open()
    expect(screen.getByRole('dialog')).toBeTruthy()
    expect(screen.getByAltText('Portrait').getAttribute('src')).toBe(SRC)
    fireEvent.click(screen.getByRole('button', { name: 'Close portrait' }))
    expect(screen.queryByRole('dialog')).toBeNull()

    open()
    fireEvent.click(screen.getByAltText('Portrait')) // tapping the image keeps it open
    expect(screen.getByRole('dialog')).toBeTruthy()
    fireEvent.click(screen.getByRole('dialog')) // backdrop
    expect(screen.queryByRole('dialog')).toBeNull()

    open()
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})
