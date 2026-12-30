import path from 'node:path'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { createdTripRef, dateFromToday, fillAddress, fillArea, fillPaxName, fillPocName, stubGeocoder } from './helpers'

/**
 * Transcribes the manual browser walkthrough for the full booking lifecycle:
 * create & dispatch a trip, advance it through every status step to Completed,
 * upload a nameboard, then check it can no longer be cancelled. Runs against
 * `cockpit_test` (see playwright.config.ts) so the
 * fixtures below (Marc Dubois / CI1, driver Julien Petit, vehicle AA-001-BC)
 * come from apps/api/prisma/seed-data.ts's seedFixtures(), not hand-picked
 * dev data — but note `test:e2e:prepare` only ensures those baseline
 * fixtures exist (idempotently), it does NOT truncate the database, so trips
 * created by previous runs accumulate rather than reset. The test doesn't
 * assume a specific ref for that reason — it reads back whatever ref the
 * create toast reports and uses that throughout.
 */

const ADVANCE_STEP_COUNT = 6 // Sent -> Received -> Confirmed -> OTW -> IP -> POB -> Completed

// Country/Customer/Driver use a custom SearchCombobox (Popover + Command). Its trigger's
// accessible name now comes from the associated <FormLabel> (search-combobox.tsx forwards
// FormControl's id/aria-* the same way shadcn's <SelectTrigger> already did), so a plain
// accessible-name lookup works here now, same as selectFromDropdown below.
// `scope` is the dialog, not the page: the Bookings filter card behind it now labels its own
// Customer / Driver / Vehicle type / Service fields, so a page-wide lookup matches those too.
// The popover the trigger opens is portalled to <body>, so the search box and the options
// stay page-scoped.
// `optionText` is matched as a substring (not exact) on purpose: client/driver option labels
// are "Name (REF)", and REF is a sequential counter that isn't necessarily "1" — e.g. after
// prior local runs against the same DB (see the module comment above) — so matching just the
// name keeps this from being coupled to a specific ref.
async function selectSearchCombobox(page: Page, scope: Locator, label: string, query: string, optionText: string) {
  await scope.getByLabel(label, { exact: true }).click()
  await page.getByPlaceholder(`Search ${label.toLowerCase()}…`).fill(query)
  await page.getByRole('option', { name: optionText }).click()
}

// Service/Vehicle/Payment/Reg Nbr use shadcn's <Select>, which *is* properly
// wired to its FormLabel (FormControl forwards the id) — a plain accessible
// name lookup works. Scoped for the same reason as above; `name` is a
// substring match, so the filter card's "Vehicle type" would answer to
// "Vehicle" as readily as the dialog's own field.
async function selectFromDropdown(page: Page, scope: Locator, name: string, optionText: string) {
  await scope.getByRole('combobox', { name }).click()
  await page.getByRole('option', { name: optionText, exact: true }).click()
}

// Strict on purpose — see client-lifecycle.spec.ts: one toast, one node.
function toast(page: Page, textOrPattern: string | RegExp) {
  return page.getByText(textOrPattern)
}

test.describe('Booking lifecycle', () => {
  test.beforeEach(async ({ page }) => stubGeocoder(page))

  test('create & dispatch, advance every status to Completed, upload a nameboard; no cancelling it then', async ({ page }) => {
    await page.goto('/bookings')

    // Since the UI refresh the creation bar is a dialog (BookingCreateDialog),
    // so the form only exists while it is open.
    await page.getByRole('button', { name: 'New booking' }).click()
    const form = page.getByRole('dialog', { name: 'New booking' })

    await selectSearchCombobox(page, form, 'Country', 'Fra', 'France (FR)')
    // Choosing a Country clears the Area (resetAreaField, common.js:871), so it
    // is always filled after the Country, never before.
    await fillArea(page, form, 'Nice')
    await form.locator('input[type="date"]').fill(dateFromToday(30))
    await form.locator('input[type="time"]').fill('14:30')
    await selectFromDropdown(page, form, 'Vehicle', 'Business')
    await selectSearchCombobox(page, form, 'Customer', 'Marc', 'Marc Dubois')
    await fillPaxName(page, form, 'E2E Playwright Passenger')
    await fillAddress(page, form, 'PU', 'Nice Airport')
    await form.getByRole('textbox', { name: 'Flight number' }).fill('AF7700')
    await fillAddress(page, form, 'DO', 'Hotel Negresco')
    await fillPocName(page, form, 'Sophie Durand')
    await form.getByLabel('POC Mobile').fill('+33612345678')
    await selectSearchCombobox(page, form, 'Driver', 'Julien', 'Julien Petit')
    await selectFromDropdown(page, form, 'Reg Nbr', 'AA-001-BC — Business')
    await form.getByRole('spinbutton', { name: 'Retail excl. VAT' }).fill('150')

    const createAndDispatch = form.getByRole('button', { name: 'Create & Dispatch' })
    await expect(createAndDispatch).toBeEnabled()
    await createAndDispatch.click()

    const ref = await createdTripRef(page, form, /^Trip (R-[\w-]+) created \(account .+\)\.$/)

    // --- The message to the driver is reviewed before it leaves. ---
    const send = page.getByRole('dialog', { name: 'Send to the driver' })
    await expect(send.getByLabel('Message')).toHaveValue(new RegExp(`booking ${ref} details:[\\s\\S]*/driver/${ref}`))
    await send.getByRole('button', { name: 'Send', exact: true }).click()
    await expect(send).toBeHidden()

    const row = page.getByRole('row').filter({ hasText: ref })
    await expect(row).toBeVisible()
    await expect(row.getByText('Julien P.')).toBeVisible()

    // --- Advance through every status step to Completed ---
    const advanceButton = row.getByTitle('Click to validate the next step').filter({ visible: true })
    for (let i = 0; i < ADVANCE_STEP_COUNT; i++) {
      await advanceButton.click()
      await page.getByRole('alertdialog', { name: 'Valid step?' }).getByRole('button', { name: 'Valid step' }).click()
      // `.last()`, not the strict `toast()`: consecutive steps raise the same
      // sentence, and the previous one is still on screen when the next lands.
      await expect(page.getByText(`Trip ${ref} moved to the next step.`).last()).toBeVisible()
    }
    await expect(row.getByText('Completed', { exact: true }).filter({ visible: true })).toBeVisible()

    // --- Upload a nameboard ---
    await row.getByRole('button', { name: 'Upload nameboard' }).click()
    const nameboardDialog = page.getByRole('dialog', { name: `Upload nameboard — ${ref}` })
    await nameboardDialog
      .getByLabel('File (image or PDF, 10MB max)')
      .setInputFiles(path.join(import.meta.dirname, 'fixtures', 'nameboard-test.png'))
    await nameboardDialog.getByRole('button', { name: 'Upload' }).click()
    await expect(toast(page, `Nameboard uploaded for trip ${ref}.`)).toBeVisible()
    await expect(row.getByRole('button', { name: 'View / replace nameboard' })).toBeVisible()

    // --- A completed trip can no longer be cancelled from the list ---
    // (cancelling with a fee is covered on a live trip by the api e2e suite).
    await expect(row.getByTitle('A completed trip cannot be cancelled')).toBeDisabled()
  })
})
