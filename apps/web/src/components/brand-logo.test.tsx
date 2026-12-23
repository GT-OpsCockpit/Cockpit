import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { BrandLogo } from './brand-logo'

afterEach(cleanup)

// docs/feature-requests/company-logo.md
describe('BrandLogo', () => {
  it('shows the company logo under Cockpit’s', () => {
    render(<BrandLogo size="bar" />)
    expect(screen.getAllByRole('img').map((i) => i.getAttribute('alt'))).toEqual(['Cockpit', 'GT-Ops'])
  })

  it('takes the white logo on the grey band', () => {
    render(<BrandLogo size="band" onGrey />)
    expect(screen.getByRole('img', { name: 'GT-Ops' }).getAttribute('src')).toMatch(/company-logo-white/)
  })

  it('writes the name of a company with no logo', () => {
    render(<BrandLogo size="bar" company={{ name: 'Another Company', hasLogo: false }} />)
    expect(screen.getByText('Another Company')).toBeInTheDocument()
    expect(screen.getAllByRole('img')).toHaveLength(1)
  })
})
