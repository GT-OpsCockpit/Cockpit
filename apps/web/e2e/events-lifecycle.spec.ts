import { expect, test, type Locator, type Page } from '@playwright/test'
import { createdTripRef, fillAddress, fillArea, fillPaxName, stubGeocoder } from './helpers'

/**
 * Covers the /events vertical: create an Events-type client via the page's
 * own "New" flow, confirm it
 * (locking the Customer field), create a plain booking, then Create bulk
 * over a 3-day range and verify the chaining rule from bulk-create.ts (day 1
 * uses the typed PU/DO, middle days stay put at day 1's drop-off, the last
 * day is forced to ASD with no drop-off), plus the Event name filter.
 *
 * Runs against `cockpit_test` (see playwright.config.ts) — not truncated
 * between runs, so this test creates its own Events client and reads back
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

  test('creates an Events account, confirms it, creates a booking, then bulk-creates a chained range', async ({
    page,
  }) => {
    const stamp = Date.now()
    const eventName = `E2E Gala ${stamp}`
    await page.goto('/events')

    // --- "New": create a brand-new Events account without leaving the page ---
    await page.getByRole('button', { name: 'New', exact: true }).click()
    const newDialog = page.getByRole('dialog', { name: 'New Events account' })
    await expect(newDialog.getByLabel('Account type', { exact: true })).toHaveText('Events')
    await newDialog.getByLabel('Event name', { exact: true }).fill(eventName)
    await newDialog.getByLabel('Event country', { exact: true }).click()
    await page.getByPlaceholder('Search country…').fill('Fra')
    await page.getByRole('option', { name: 'France (FR)' }).click()
    await fillArea(page, newDialog, 'Monte-Carlo', 'Event area')
    await newDialog.getByLabel('Start date', { exact: true }).fill('2027-06-01')
    await newDialog.getByLabel('End date', { exact: true }).fill('2027-06-03')
    await newDialog.getByRole('button', { name: 'Create' }).click()

    const createdToast = toast(page, /^Event account (\w+) created\.$/)
    await expect(createdToast).toBeVisible()
    const eventRef = (await createdToast.textContent())?.match(/Event account (\w+) created/)?.[1]
    if (!eventRef) throw new Error('Could not read the created event account ref off the toast.')

    // Auto-selected (not auto-confirmed) — mirrors the legacy's "New" flow.
    await expect(page.getByLabel('Client', { exact: true })).toHaveText(eventName)
    await expect(page.getByLabel('Dates', { exact: true })).toHaveValue('2027-06-01 → 2027-06-03')

    // --- Confirm: locks the Customer field in the New booking dialog ---
    await page.getByRole('button', { name: 'Confirm' }).click()

    // Since the UI refresh the creation bar is a dialog (EventCreateDialog),
    // so the booking form only exists while it is open.
    const bookingDialog = page.getByRole('dialog', { name: `New booking — ${eventName}` })
    await page.getByRole('button', { name: 'New booking' }).click()
    const customerField = bookingDialog.getByLabel('Customer', { exact: true })
    await expect(customerField).toBeDisabled()
    await expect(customerField).toHaveText(eventName)

    // --- Plain "Create": a single booking tied to the confirmed event ---
    await fillBookingForm(page, bookingDialog, 'E2E Playwright Passenger')
    // Which car the agency is looking at (docs/feature-requests/event-sticker.md): 12 characters at most.
    await bookingDialog.getByLabel('Sticker', { exact: true }).fill('A12')
    await expect(bookingDialog.getByLabel('Sticker', { exact: true })).toHaveAttribute('maxlength', '12')
    await bookingDialog.getByRole('button', { name: 'Create', exact: true }).click()
    const singleRef = await createdTripRef(page, bookingDialog, /^Trip (R-[\w-]+) created \(account \w+\)\.$/)
    await expect(page.getByRole('row').filter({ hasText: singleRef }).getByLabel('Sticker A12')).toBeVisible()

    // --- "Create bulk": reopen the dialog, refill it, then a 3-day chained range ---
    await page.getByRole('button', { name: 'New booking' }).click()
    // The form resets after Create, but the Customer lock survives (re-set from confirmedEvent).
    await expect(customerField).toHaveText(eventName)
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
    // Matched loosely on purpose: since shortPlaceLabel was restored
    // (2026-08-29, §15 of the parity audit) a single-segment address is
    // prefixed with its timezone city — "Paris, Place Masséna". What this test
    // is about is the chaining rule, not the label format.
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
    await editDialog.getByRole('button', { name: 'Cancel', exact: true }).click()

    // --- A non-matching event name filters everything out ---
    await page.getByPlaceholder('Search event name…').fill('definitely not a real event name')
    await expect(page.getByText('No results for these filters')).toBeVisible()

    // --- No sticker outside Events ---
    await page.goto('/bookings')
    await page.getByRole('button', { name: 'New booking' }).click()
    const plain = page.getByRole('dialog', { name: 'New booking' })
    await expect(plain.getByLabel('Pax nb', { exact: true })).toBeVisible()
    await expect(plain.getByLabel('Sticker', { exact: true })).toHaveCount(0)
  })
})
