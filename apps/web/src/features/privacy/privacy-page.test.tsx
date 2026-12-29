import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { MISSION_LEAD_MS, MISSION_MAX_AFTER_PICKUP_MS, POSITION_INTERVAL_MS, TRAIL_RETENTION_MS } from '@cockpit/shared'
import { PrivacyPage } from './privacy-page'
import { PRIVACY_POLICY } from './privacy-policy'

afterEach(cleanup)

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <PrivacyPage />
    </MemoryRouter>,
  )
}

describe('PrivacyPage', () => {
  it('opens in English and switches to French and back', () => {
    renderAt('/privacy')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(PRIVACY_POLICY.en.title)
    fireEvent.click(screen.getByRole('button', { name: 'Lire en français' }))
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(PRIVACY_POLICY.fr.title)
    fireEvent.click(screen.getByRole('button', { name: 'Read in English' }))
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(PRIVACY_POLICY.en.title)
  })

  it('opens in French from ?lang=fr', () => {
    renderAt('/privacy?lang=fr')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(PRIVACY_POLICY.fr.title)
  })

  // A change of rule in Cockpit must not leave the policy saying the old one.
  it('states the tracking rules Cockpit applies', () => {
    const HOUR = 3_600_000
    const en = JSON.stringify(PRIVACY_POLICY.en)
    const fr = JSON.stringify(PRIVACY_POLICY.fr)
    expect(en).toContain(`${MISSION_LEAD_MS / HOUR} hours before pickup`)
    expect(fr).toContain(`${MISSION_LEAD_MS / HOUR} heures avant la prise en charge`)
    expect(en).toContain(`${MISSION_MAX_AFTER_PICKUP_MS / HOUR} hours after pickup`)
    expect(fr).toContain(`${MISSION_MAX_AFTER_PICKUP_MS / HOUR} heures après la prise en charge`)
    expect(en).toContain(`every ${POSITION_INTERVAL_MS / 60_000} minutes`)
    expect(fr).toContain(`toutes les ${POSITION_INTERVAL_MS / 60_000} minutes`)
    expect(en).toContain(`${TRAIL_RETENTION_MS / HOUR / 24} days`)
    expect(fr).toContain(`${TRAIL_RETENTION_MS / HOUR / 24} jours`)
  })
})
