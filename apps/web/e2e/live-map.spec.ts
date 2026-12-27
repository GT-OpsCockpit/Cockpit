import { expect, test } from '@playwright/test'
import { API_BASE_URL } from './config'

/**
 * The dispatch side of the driver GPS (docs/feature-requests/driver-gps-tracking.md):
 * a confirmed trip less than 2 h from pickup is on the Live map, and the step
 * the driver validated with a position links to it on the booking page.
 */
test.describe('Live map and step GPS', () => {
  test('lists a driver on a mission and links the step validated with a position', async ({ page, request }) => {
    const driversResponse = await request.get(`${API_BASE_URL}/api/drivers?search=Julien`)
    expect(driversResponse.ok()).toBe(true)
    const drivers = (await driversResponse.json()) as { data: { ref: string; firstName: string | null }[] }
    const julien = drivers.data.find((d) => d.firstName === 'Julien')
    if (!julien) throw new Error('Expected the "Julien Petit" seed driver (seedFixtures()) to exist.')

    const stamp = Date.now()
    const clientResponse = await request.post(`${API_BASE_URL}/api/clients`, {
      data: { clientType: 'INDIVIDUAL', contactFirstName: 'Live', contactLastName: `Map ${stamp}`, countryCode: 'FR' },
    })
    expect(clientResponse.ok()).toBe(true)
    const created = await request.post(`${API_BASE_URL}/api/trips`, {
      data: {
        countryCode: 'FR',
        pickupAt: new Date(stamp + 60 * 60_000).toISOString(),
        pickupLocation: 'Nice Airport',
        dropoffLocation: 'Monaco',
        service: 'TSF',
        clientRef: ((await clientResponse.json()) as { ref: string }).ref,
        driverRef: julien.ref,
        passengerName: `Live Map E2E ${stamp}`,
      },
    })
    expect(created.ok()).toBe(true)
    const { ref } = (await created.json()) as { ref: string }
    // The driver confirms from their phone, which sends where it is.
    const accepted = await request.post(`${API_BASE_URL}/api/trips/${ref}/notify`, {
      data: { step: 'ACCEPTED', lat: 43.6584, lng: 7.2159 },
    })
    expect(accepted.ok()).toBe(true)

    await page.goto('/live-map')
    await expect(page.getByRole('heading', { level: 1, name: 'Live map' })).toBeVisible()
    const card = page.getByRole('listitem').filter({ hasText: ref })
    await expect(card).toContainText('Julien')
    await expect(card).toContainText('Confirmed')
    // Not signed in to the app: shown as a tracking-link chauffeur, in grey, no alert.
    await expect(card).toContainText('No position yet · tracking link')

    await card.getByRole('link', { name: ref }).click()
    await expect(page).toHaveURL(new RegExp(`/bookings/${ref}$`))
    const onMap = page.getByRole('link', { name: 'Confirmed on the map' })
    await expect(onMap).toHaveAttribute('href', 'https://www.google.com/maps?q=43.6584,7.2159')
    await expect(page.getByRole('region', { name: 'Driver’s trail' })).toBeVisible()
  })
})
