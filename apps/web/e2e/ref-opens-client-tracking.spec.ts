import { expect, test } from '@playwright/test'
import { API_BASE_URL } from './config'
import { showUpcomingBookings } from './helpers'

/**
 * On the Bookings board, the ref opens the client tracking page — created on
 * the spot for a booking never confirmed by email — and the eye button opens
 * the booking page, on a computer too
 * (docs/feature-requests/ref-opens-client-tracking.md).
 */
test('the ref opens the client tracking page, the eye the booking page', async ({ page, context, request }) => {
  const stamp = Date.now()
  const client = await request.post(`${API_BASE_URL}/api/clients`, {
    data: { clientType: 'COMPANY', company: `E2E RefLink ${stamp}`, acronym: 'RFL', countryCode: 'FR', email: 'reflink@example.com' },
  })
  expect(client.ok()).toBe(true)
  const clientRef = ((await client.json()) as { ref: string }).ref
  const created = await request.post(`${API_BASE_URL}/api/trips`, {
    data: {
      clientRef,
      passengerName: `RefLink Pax ${stamp}`,
      countryCode: 'FR',
      pickupAt: new Date(Date.now() + 2 * 86_400_000).toISOString(),
      pickupLocation: 'Nice Airport',
      dropoffLocation: 'Cannes',
      service: 'TSF',
      priceEur: 100,
    },
  })
  expect(created.ok()).toBe(true)
  const ref = ((await created.json()) as { ref: string }).ref

  await page.goto('/bookings')
  await showUpcomingBookings(page)
  const row = page.getByRole('row').filter({ hasText: ref })

  const [track] = await Promise.all([
    context.waitForEvent('page'),
    row.getByRole('link', { name: ref, exact: true }).click(),
  ])
  await expect(track).toHaveURL(/\/track\/[A-Za-z0-9_-]{43}$/)
  await expect(track.getByText(`RefLink Pax ${stamp}`)).toBeVisible()
  await expect(track.getByText(/live tracking/)).toBeVisible()

  const [details] = await Promise.all([
    context.waitForEvent('page'),
    row.getByRole('link', { name: `View ${ref}`, exact: true }).click(),
  ])
  await expect(details).toHaveURL(new RegExp(`/bookings/${ref}$`))
})
