import { expect, test } from '@playwright/test'
import { DateTime } from 'luxon'
import { API_BASE_URL } from './config'

/**
 * The Bookings board opens on Upcoming: the whole of today, a trip whose
 * pickup has passed and is completed included, then the days to come — with
 * a gold line carrying each new day's date between two days
 * (docs/feature-requests/upcoming-day-separators.md).
 */
test('Upcoming keeps today’s finished trips and marks each new day with a gold line', async ({ page, request }) => {
  const stamp = Date.now()
  const client = await request.post(`${API_BASE_URL}/api/clients`, {
    data: { clientType: 'COMPANY', company: `E2E Days ${stamp}`, acronym: 'DAY', countryCode: 'FR', email: 'days@example.com' },
  })
  expect(client.ok()).toBe(true)
  const clientRef = ((await client.json()) as { ref: string }).ref
  const midnight = DateTime.now().setZone('Europe/Paris').startOf('day')
  const book = async (pickup: DateTime, pax: string) => {
    const res = await request.post(`${API_BASE_URL}/api/trips`, {
      data: {
        clientRef,
        passengerName: `${pax} ${stamp}`,
        countryCode: 'FR',
        pickupAt: pickup.toUTC().toISO(),
        pickupLocation: 'Nice Airport',
        dropoffLocation: 'Cannes',
        service: 'TSF',
        priceEur: 100,
      },
    })
    expect(res.ok()).toBe(true)
    return ((await res.json()) as { ref: string }).ref
  }
  // Midnight today, Paris: always today, always already past — and Completed.
  const done = await book(midnight, 'Early Pax')
  const done1 = await request.post(`${API_BASE_URL}/api/trips/${done}/notify`, { data: { step: 'DROPPED' } })
  expect(done1.ok()).toBe(true)
  // Midnight again: the first of its day, whatever the other specs booked that day and whenever they ran.
  const later = await book(midnight.plus({ days: 2 }), 'Later Pax')

  await page.goto('/bookings')
  await expect(page.getByLabel('Period', { exact: true })).toHaveText('Upcoming')
  const doneRow = page.getByRole('row').filter({ hasText: done })
  const laterRow = page.getByRole('row').filter({ hasText: later })
  await expect(doneRow).toBeVisible()
  await expect(laterRow).toBeVisible()

  // The line naming the later trip's day sits right above it.
  const dayName = midnight.plus({ days: 2 }).setLocale('en-GB').toFormat('cccc d LLLL')
  const line = page.getByRole('separator', { name: dayName, exact: true })
  await expect(line).toBeVisible()
  await expect(line).toHaveText(dayName, { ignoreCase: true })
  await expect(page.getByRole('row').filter({ has: line }).locator('xpath=following-sibling::tr[1]')).toContainText(later)
  // None above the first day.
  await expect(page.getByRole('table').first().getByRole('row').nth(1).getByRole('separator')).toHaveCount(0)
})
