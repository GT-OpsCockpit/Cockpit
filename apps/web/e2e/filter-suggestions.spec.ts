import { expect, test, type Page } from '@playwright/test'
import { API_BASE_URL } from './config'
import { showUpcomingBookings } from './helpers'

/**
 * The Passenger and Ref/PO filter boxes suggest what earlier bookings already
 * hold. They used to be bare text inputs, which the browser filled with the
 * signed-in user's email.
 */
test('Passenger and Ref/PO filters suggest values from earlier bookings', async ({ page, request }) => {
  const stamp = Date.now()
  const passenger = `Suggested Pax ${stamp}`
  const refPo = `PO-${stamp}`
  const client = await request.post(`${API_BASE_URL}/api/clients`, {
    data: {
      clientType: 'COMPANY',
      company: `E2E Suggest ${stamp}`,
      acronym: 'SUG',
      countryCode: 'FR',
      email: 'suggest@example.com',
      refPoOther: refPo,
    },
  })
  expect(client.ok()).toBe(true)
  const clientRef = ((await client.json()) as { ref: string }).ref
  const book = async (passengerName: string, offsetDays: number) => {
    const res = await request.post(`${API_BASE_URL}/api/trips`, {
      data: {
        clientRef,
        passengerName,
        countryCode: 'FR',
        pickupAt: new Date(Date.now() + offsetDays * 86_400_000).toISOString(),
        pickupLocation: 'Nice Airport',
        dropoffLocation: 'Cannes',
        service: 'TSF',
        priceEur: 100,
      },
    })
    expect(res.ok()).toBe(true)
    return ((await res.json()) as { ref: string }).ref
  }
  const upcoming = await book(passenger, 2)
  const past = await book(passenger, -2)
  const other = await book(`Other Pax ${stamp}`, -2)
  for (const ref of [past, other]) {
    expect((await request.post(`${API_BASE_URL}/api/trips/${ref}/notify`, { data: { step: 'DROPPED' } })).ok()).toBe(true)
  }
  const row = (ref: string) => page.getByRole('row').filter({ hasText: ref })

  await page.goto('/bookings')
  await showUpcomingBookings(page)
  await pick(page, 'Passenger', 'Search passenger…', `pax ${stamp}`, passenger)
  await expect(row(upcoming)).toBeVisible()

  await page.goto('/invoicing')
  await pick(page, 'Ref/PO', 'Search ref/PO…', String(stamp), refPo)
  await expect(row(past)).toBeVisible()
  await expect(row(other)).toBeVisible()
  await pick(page, 'Passenger', 'Search passenger…', `pax ${stamp}`, passenger)
  await expect(row(other)).toHaveCount(0)
  await expect(row(past)).toBeVisible()

  // Part of a name still filters, as it did when the box was free text.
  await pick(page, 'Passenger', 'Search passenger…', `Pax ${stamp}`, `Use “Pax ${stamp}”`)
  await expect(row(other)).toBeVisible()
  await expect(row(past)).toBeVisible()

  await page.getByRole('tab', { name: 'Partner log' }).click()
  await pick(page, 'Ref/PO', 'Search ref/PO…', String(stamp), refPo)
  await expect(page.getByLabel('Ref/PO', { exact: true })).toContainText(refPo)
})

async function pick(page: Page, label: string, placeholder: string, typed: string, option: string) {
  await page.getByLabel(label, { exact: true }).click()
  await page.getByPlaceholder(placeholder).fill(typed)
  await page.getByRole('option', { name: option, exact: true }).click()
}
