import { expect, test } from '@playwright/test'
import { DateTime } from 'luxon'
import { API_BASE_URL } from './config'
import { showUpcomingBookings } from './helpers'

/**
 * The Bookings board opens on Today: a trip of the day stays in view once its
 * pickup time has passed, which Upcoming used to hide (Julien, 2026-12-17).
 */
test('the board opens on Today and keeps a trip whose pickup has passed', async ({ page, request }) => {
  const driversResponse = await request.get(`${API_BASE_URL}/api/drivers?search=Julien`)
  expect(driversResponse.ok()).toBe(true)
  const drivers = (await driversResponse.json()) as { data: { ref: string; firstName: string | null }[] }
  const julien = drivers.data.find((d) => d.firstName === 'Julien')
  if (!julien) throw new Error('Expected the "Julien Petit" seed driver (seedFixtures()) to exist.')

  const stamp = Date.now()
  const client = await request.post(`${API_BASE_URL}/api/clients`, {
    data: { clientType: 'COMPANY', company: `E2E Today ${stamp}`, acronym: 'TDY', countryCode: 'FR', email: 'today@example.com' },
  })
  expect(client.ok()).toBe(true)
  const clientRef = ((await client.json()) as { ref: string }).ref
  // Midnight in Paris: always today on the board, always already past.
  const created = await request.post(`${API_BASE_URL}/api/trips`, {
    data: {
      clientRef,
      driverRef: julien.ref,
      passengerName: `Morning Pax ${stamp}`,
      countryCode: 'FR',
      pickupAt: DateTime.now().setZone('Europe/Paris').startOf('day').toUTC().toISO(),
      pickupLocation: 'Nice Airport',
      dropoffLocation: 'Cannes',
      service: 'TSF',
      priceEur: 100,
    },
  })
  expect(created.ok()).toBe(true)
  const ref = ((await created.json()) as { ref: string }).ref
  const row = page.getByRole('row').filter({ hasText: ref })

  await page.goto('/bookings')
  await expect(page.getByLabel('Period', { exact: true })).toHaveText('Today')
  await expect(row).toBeVisible()

  await showUpcomingBookings(page)
  await expect(row).toBeHidden()
})
