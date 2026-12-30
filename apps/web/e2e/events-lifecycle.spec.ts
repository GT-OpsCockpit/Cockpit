import { expect, test, type Locator, type Page } from '@playwright/test'
import { API_BASE_URL } from './config'
import { completeTrip } from './driver-session'
import { createEvent, createEventBooking, createdTripRef, dateFromToday, fillAddress, fillArea, fillPaxName, stubGeocoder } from './helpers'

/**
 * Covers the /events vertical: create an event of a client, in two
 * countries, through "New event" (which locks the Customer field), create a
 * plain booking, then Create bulk
 * over a 3-day range and verify the chaining rule from bulk-create.ts (day 1
 * uses the typed PU/DO, middle days stay put at day 1's drop-off, the last
 * day is forced to ASD with no drop-off), plus the Event name filter.
 *
 * Runs against `cockpit_test` (see playwright.config.ts) — not truncated
 * between runs, so this test creates its own client and event and reads back
 * every ref from toasts rather than assuming fixed values.
 */

// `scope` is the trigger's container, not the page: the Events page carries a
// Country filter of its own (event-filters-bar.tsx's aria-label="Country"), so
// a page-wide lookup matches it as well as the dialog's field. The popover it
// opens is portalled to the body, so the search box and the options stay
// page-scoped.
async function selectSearchCombobox(
  page: Page,
  scope: Locator,
  label: string,
  query: string,
  optionText: string,
) {
  await scope.getByLabel(label, { exact: true }).click()
  await page.getByPlaceholder(`Search ${label.toLowerCase()}…`).fill(query)
  await page.getByRole('option', { name: optionText }).click()
}

// Scoped for the same reason as above, and `name` is a substring match: the
// page's own "Vehicle type" filter answers to "Vehicle" just as the dialog's
// field does.
async function selectFromDropdown(page: Page, scope: Locator, name: string, optionText: string) {
  await scope.getByRole('combobox', { name }).click()
  await page.getByRole('option', { name: optionText, exact: true }).click()
}

// Strict on purpose — see client-lifecycle.spec.ts: one toast, one node.
function toast(page: Page, textOrPattern: string | RegExp) {
  return page.getByText(textOrPattern)
}

/** The New booking dialog's form, filled the same way for the single and the bulk run. */
async function fillBookingForm(page: Page, dialog: Locator, passengerName: string) {
  await selectSearchCombobox(page, dialog, 'Country', 'Fra', 'France (FR)')
  // Choosing a Country clears the Area (resetAreaField, common.js:871), so it
  // is always filled after the Country, never before.
  await fillArea(page, dialog, 'Nice')
  await dialog.locator('input[type="date"]').fill('2027-06-01')
  await dialog.locator('input[type="time"]').fill('10:00')
  await selectFromDropdown(page, dialog, 'Vehicle', 'Business')
  await fillPaxName(page, dialog, passengerName)
  // A town address, not an airport: what these specs check is how an event's
  // days chain, and an airport pickup would bring its flight details along.
  await fillAddress(page, dialog, 'PU', 'Place Masséna')
  await fillAddress(page, dialog, 'DO', 'Hotel Negresco')
  await dialog.getByLabel('POC Mobile').fill('+33612345678')
  // The client price must be on the booking (no route rate to propose here).
  await dialog.getByRole('spinbutton', { name: 'Retail excl. VAT' }).fill('120')
}

test.describe('Events — select/create event, bulk-create bookings', () => {
  test.beforeEach(async ({ page }) => stubGeocoder(page))

  test('creates an event in two countries, creates a booking, then bulk-creates a chained range', async ({
    page,
    request,
  }) => {
    const stamp = Date.now()
    const eventName = `E2E Gala ${stamp}`
    const clientName = `E2E Luxe Agency ${stamp}`
    const client = await request.post(`${API_BASE_URL}/api/clients`, { data: { clientType: 'COMPANY', company: clientName } })
    expect(client.ok()).toBe(true)
    const { ref: clientRef } = (await client.json()) as { ref: string }
    await page.goto('/events')

    // --- "New event": attached to a client, one line per country ---
    await page.getByRole('button', { name: 'New event' }).click()
    const newDialog = page.getByRole('dialog', { name: 'New event' })
    await newDialog.getByLabel('Event name', { exact: true }).fill(eventName)
    await selectSearchCombobox(page, newDialog, 'Client', clientRef, `${clientName} (${clientRef})`)
    const first = newDialog.getByRole('group', { name: 'Place 1' })
    await selectSearchCombobox(page, first, 'Country', 'Fra', 'France (FR)')
    await fillArea(page, first, 'Nice')
    await first.getByLabel('Start date', { exact: true }).fill('2027-06-01')
    await first.getByLabel('End date', { exact: true }).fill('2027-06-03')
    await newDialog.getByRole('button', { name: 'Add', exact: true }).click()
    const second = newDialog.getByRole('group', { name: 'Place 2' })
    await selectSearchCombobox(page, second, 'Country', 'Ita', 'Italy (IT)')
    await fillArea(page, second, 'Milan')
    await second.getByLabel('Start date', { exact: true }).fill('2027-06-10')
    await second.getByLabel('End date', { exact: true }).fill('2027-06-11')
    await newDialog.getByRole('button', { name: 'Create', exact: true }).click()

    // Numbered from its client's own count.
    const eventRef = `${clientRef}-E001`
    await expect(toast(page, `Event ${eventRef} created.`)).toBeVisible()
    await expect(page.getByRole('row').filter({ hasText: eventRef })).toContainText('Upcoming')

    // Chosen for the next bookings at once, at its first place; the other one can be picked.
    await expect(page.getByLabel('Event', { exact: true })).toHaveText(`${eventName} (${eventRef})`)
    const placeField = page.getByRole('combobox', { name: 'Place and dates' })
    await expect(placeField).toHaveText('Nice (FR) · 01/06/2027 → 03/06/2027')

    // Since the UI refresh the creation bar is a dialog (EventCreateDialog),
    // so the booking form only exists while it is open.
    const bookingDialog = page.getByRole('dialog', { name: `New booking — ${eventName}` })
    await page.getByRole('button', { name: 'New booking' }).click()
    const customerField = bookingDialog.getByLabel('Customer', { exact: true })
    await expect(customerField).toBeDisabled()
    await expect(customerField).toHaveText(`${clientName} (${clientRef})`)
    // The place comes with the event.
    await expect(bookingDialog.getByLabel('Country', { exact: true })).toHaveText('France (FR)')
    await expect(bookingDialog.locator('input[type="date"]')).toHaveValue('2027-06-01')

    // --- Plain "Create": a single booking tied to the confirmed event ---
    await fillBookingForm(page, bookingDialog, 'E2E Playwright Passenger')
    // Which car the agency is looking at (docs/feature-requests/event-sticker.md): 12 characters at most.
    await bookingDialog.getByLabel('Sticker', { exact: true }).fill('A12')
    await expect(bookingDialog.getByLabel('Sticker', { exact: true })).toHaveAttribute('maxlength', '12')
    await bookingDialog.getByRole('button', { name: 'Create', exact: true }).click()
    const singleRef = await createdTripRef(page, bookingDialog, /^Trip (R-[\w-]+) created \(account \w+\)\.$/)
    // Counted from 1 within the event; the year is the one it is booked in, as for any booking.
    expect(singleRef).toBe(`R-${eventRef}-${dateFromToday(0).slice(2, 4)}-1`)
    await expect(page.getByRole('row').filter({ hasText: singleRef }).getByLabel('Sticker A12')).toBeVisible()

    // --- "Create bulk": reopen the dialog, refill it, then a 3-day chained range ---
    await page.getByRole('button', { name: 'New booking' }).click()
    // The form resets after Create, but the Customer lock survives (re-set from confirmedEvent).
    await expect(customerField).toHaveText(`${clientName} (${clientRef})`)
    await fillBookingForm(page, bookingDialog, 'E2E Bulk Passenger')
    await expect(bookingDialog.getByLabel('Sticker', { exact: true })).toHaveValue('')
    await bookingDialog.getByLabel('Sticker', { exact: true }).fill('B7')

    const bulkButton = bookingDialog.getByRole('button', { name: 'Create bulk' })
    await expect(bulkButton).toBeEnabled()
    await bulkButton.click()

    const bulkDialog = page.getByRole('dialog', { name: `Create bulk — ${eventName}` })
    await expect(bulkDialog.getByLabel('Date start', { exact: true })).toHaveValue('2027-06-01')
    await expect(bulkDialog.getByLabel('Date end', { exact: true })).toHaveValue('2027-06-03')
    await bulkDialog.getByLabel('Booking reference', { exact: true }).fill('PO-E2E-001')
    await bulkDialog.getByRole('button', { name: 'Create bulk' }).click()

    await expect(toast(page, '3 booking(s) created.')).toBeVisible()

    // --- Event name filter: narrow to just this run's trips before asserting on
    // itinerary text — the test DB isn't truncated between runs (see this file's
    // module comment), so unscoped text like "Place Masséna → Hotel Negresco" would
    // also match earlier runs' leftover trips.
    await page.getByPlaceholder('Search event name…').fill(eventName)

    // --- Chaining rule: day 1 as typed, day 2 stays put, last day forced to ASD ---
    // Matched loosely on purpose: what this test is about is the chaining
    // rule, not the label format.
    await expect(page.getByText(/Place Masséna → .*Hotel Negresco/)).toHaveCount(2) // the single trip + bulk day 1
    await expect(page.getByText(/Hotel Negresco → .*Hotel Negresco/)).toBeVisible() // bulk day 2
    await expect(page.getByText(/Hotel Negresco → ASD \(4h\)/)).toBeVisible() // bulk day 3 (last)

    // Every bulk leg carries the same sticker.
    await expect(page.getByLabel('Sticker B7')).toHaveCount(3)

    // One of the bulk legs carries the reference in its Info field — spot-check via the edit dialog.
    const bulkDay2Row = page.getByRole('row').filter({ hasText: /Hotel Negresco → .*Hotel Negresco/ })
    await bulkDay2Row.getByRole('button', { name: 'Edit' }).click()
    const editDialog = page.getByRole('dialog', { name: /^Edit booking/ })
    await expect(editDialog.getByLabel('Info', { exact: true })).toHaveValue('Ref: PO-E2E-001')
    await expect(editDialog.getByLabel('Sticker', { exact: true })).toHaveValue('B7')
    await expect(editDialog.getByRole('combobox', { name: 'Event', exact: true })).toHaveText(`${eventName} (${eventRef})`)
    await editDialog.getByRole('button', { name: 'Cancel', exact: true }).click()

    // --- A non-matching event name filters everything out ---
    await page.getByPlaceholder('Search event name…').fill('definitely not a real event name')
    await expect(page.getByText('No results for these filters')).toBeVisible()

    // --- The other country: its own dates follow ---
    await placeField.click()
    await page.getByRole('option', { name: /^Milan \(IT\)/ }).click()
    await page.getByRole('button', { name: 'Confirm', exact: true }).click()
    await page.getByRole('button', { name: 'New booking' }).click()
    await expect(bookingDialog.getByLabel('Country', { exact: true })).toHaveText('Italy (IT)')
    await expect(bookingDialog.locator('input[type="date"]')).toHaveValue('2027-06-10')
    await page.keyboard.press('Escape')

    // --- No sticker outside Events ---
    await page.goto('/bookings')
    await page.getByRole('button', { name: 'New booking' }).click()
    const plain = page.getByRole('dialog', { name: 'New booking' })
    await expect(plain.getByLabel('Pax nb', { exact: true })).toBeVisible()
    await expect(plain.getByLabel('Sticker', { exact: true })).toHaveCount(0)
  })
  test('an event that is over is validated, and only then are its bookings in Invoicing', async ({ page, request }) => {
    const stamp = Date.now()
    const name = `E2E Over ${stamp}`
    const day = dateFromToday(-3)
    const { eventRef, clientRef } = await createEvent(request, name, { countryCode: 'FR', area: 'Nice', startDate: day, endDate: day })
    const tripRef = await createEventBooking(request, { clientRef, eventRef, day })
    await completeTrip(request, tripRef)

    const pendingIn = async () => {
      // Waited for: an empty table could just as well be one still loading.
      const loaded = page.waitForResponse((r) => r.url().includes('/api/trips?') && r.url().includes('unbilled=true') && r.ok())
      await page.goto('/invoicing')
      await loaded
      return page.getByRole('row').filter({ hasText: tripRef })
    }
    await expect(await pendingIn()).toHaveCount(0)

    await page.goto('/events')
    const row = page.getByRole('row').filter({ hasText: eventRef }).first()
    await expect(row).toContainText('To validate')
    await row.getByRole('button', { name: 'Overview' }).click()
    const overview = page.getByRole('dialog', { name: `${name} — ${eventRef}` })
    await expect(overview.getByText('110.00 €')).toBeVisible()
    await expect(overview.getByText(tripRef)).toBeVisible()
    await overview.getByRole('button', { name: 'Validate for Invoicing' }).click()
    await expect(toast(page, /validated: its bookings are now in Invoicing/)).toBeVisible()
    await expect(overview.getByRole('link', { name: 'Open Invoicing' })).toBeVisible()

    await expect(await pendingIn()).toHaveCount(1)
  })
})
