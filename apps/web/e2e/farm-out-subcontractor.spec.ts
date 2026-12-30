import { expect, test, type Locator } from '@playwright/test'
import { API_BASE_URL } from './config'

// Farm-out / sub-contractor path — never exercised end-to-end before (the
// main booking-lifecycle spec only covers a Local job with an own driver).
// Backed by trip-status.test.ts's isStatusLocked/isStatusAdvanceable unit
// coverage (session 9); this proves the same rule end to end: TripsService
// wires it identically on create (locks + auto-stamps TRANSMITTED when
// sub-contracted with no partner on file yet) and on advanceStep (rejects
// with a 400 while locked) — see trips.service.ts.
test.describe('Farm-out sub-contractor', () => {
  test('Sent, marked Confirmed by hand, then pinned with no partner; dispatched then confirmed with one', async ({
    page,
    request,
  }) => {
    // Searched, not scanned: /api/clients pages at DEFAULT_LIMIT and orders by
    // ref, so an unfiltered call only ever returns the first page — and
    // cockpit_test is never truncated between runs (playwright.config.ts), so
    // the seed client drops off that page as soon as enough accounts pile up.
    // `email` is one of the searched columns (ClientsService.list).
    const clientsResponse = await request.get(
      `${API_BASE_URL}/api/clients?search=marc.dubois@example.com`,
    )
    expect(clientsResponse.ok()).toBe(true)
    const clients = (await clientsResponse.json()) as { data: { ref: string; email: string | null }[] }
    const marcDubois = clients.data.find((c) => c.email === 'marc.dubois@example.com')
    if (!marcDubois) throw new Error('Expected the "Marc Dubois" seed client (seedFixtures()) to exist.')

    const driversResponse = await request.get(`${API_BASE_URL}/api/drivers?search=uberelite`)
    expect(driversResponse.ok()).toBe(true)
    const drivers = (await driversResponse.json()) as { data: { ref: string; email: string | null }[] }
    const uberElite = drivers.data.find((d) => d.email === 'james.whitfield@uberelite.example')
    if (!uberElite) throw new Error('Expected the "James Whitfield / Uber Elite London" seed driver (seedFixtures()) to exist.')

    const stamp = Date.now()
    const unassignedPassenger = `Farm-out No Partner ${stamp}`
    const assignedPassenger = `Farm-out With Partner ${stamp}`

    async function createTrip(passengerName: string, partnerRef?: string) {
      const res = await request.post(`${API_BASE_URL}/api/trips`, {
        data: {
          countryCode: 'GB',
          pickupAt: '2027-02-01T09:00:00.000Z',
          pickupLocation: 'Heathrow Airport',
          dropoffLocation: 'The Ritz London',
          service: 'TSF',
          clientRef: marcDubois.ref,
          passengerName,
          subContractor: true,
          ...(partnerRef ? { partnerRef } : {}),
        },
      })
      expect(res.ok()).toBe(true)
      return (await res.json()) as { ref: string }
    }

    const unassignedTrip = await createTrip(unassignedPassenger)
    const assignedTrip = await createTrip(assignedPassenger, uberElite.ref)

    await page.goto('/bookings')

    // A sub-contracted job's early statuses are recorded by hand (the partner
    // is told / confirms outside the app): the Sent badge offers "Confirmed".
    // The table also renders a phone-only copy of each badge, hence `visible`.
    async function markConfirmed(row: Locator, ref: string) {
      await row.getByTitle('Click to mark this trip Confirmed').filter({ visible: true }).click()
      await page.getByRole('alertdialog', { name: 'Valid step?' }).getByRole('button', { name: 'Valid step' }).click()
      await expect(page.getByText(`Trip ${ref} marked Confirmed.`).first()).toBeVisible()
      await expect(row.getByRole('button', { name: 'Confirmed', exact: true })).toBeVisible()
    }

    // --- Sub-contracted with no partner on file: Sent, can be marked Confirmed, then pinned ---
    const unassignedRow = page.getByRole('row').filter({ hasText: unassignedTrip.ref })
    await expect(unassignedRow.getByRole('button', { name: 'Sent', exact: true })).toBeVisible()
    await expect(unassignedRow.getByTitle('Click to validate the next step')).toHaveCount(0)
    await markConfirmed(unassignedRow, unassignedTrip.ref)

    const directAdvance = await request.post(`${API_BASE_URL}/api/trips/${unassignedTrip.ref}/advance-step`)
    expect(directAdvance.status()).toBe(400)
    expect(await directAdvance.text()).toContain('sub-contracted to a company with no driver on file')

    // --- Sub-contracted with a partner: dispatched, then marked Confirmed the same way ---
    const assignedRow = page.getByRole('row').filter({ hasText: assignedTrip.ref })
    await expect(assignedRow.getByRole('button', { name: 'Send ?', exact: true })).toBeVisible()

    await assignedRow.getByTitle('Dispatch to the driver').click()
    // The partner's email opens for review; this server has no SMTP, so it is marked Sent through the API.
    const review = page.getByRole('dialog', { name: 'Notify partner' })
    await expect(review.getByLabel('Subject')).toHaveValue(`NEW BOOKING - ${assignedTrip.ref}`)
    await review.getByRole('button', { name: 'Discard' }).click()
    await expect(assignedRow.getByRole('button', { name: 'Send ?', exact: true })).toBeVisible()
    expect((await request.post(`${API_BASE_URL}/api/trips/${assignedTrip.ref}/dispatch-driver`)).ok()).toBe(true)

    await expect(assignedRow.getByRole('button', { name: 'Sent', exact: true })).toBeVisible()
    await markConfirmed(assignedRow, assignedTrip.ref)
    // From Confirmed an admin ends the job (behind the admin code), no more steps by hand.
    await expect(assignedRow.getByTitle('Click to end this trip').filter({ visible: true })).toBeVisible()
  })
})
