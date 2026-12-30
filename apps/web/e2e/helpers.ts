import { expect, type APIRequestContext, type Locator, type Page } from '@playwright/test'
import { API_BASE_URL } from './config'

/**
 * A local yyyy-MM-dd date `days` from today, for <input type="date">. Use it
 * instead of a literal date wherever the test needs a *future* booking: a
 * hard-coded one becomes past one day and drops out of the default
 * "Upcoming" bookings list.
 */
export function dateFromToday(days: number): string {
  const d = new Date()
  d.setDate(d.getDate() + days)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/**
 * Answers the address lookups (`/api/geocode-tz`, `/api/geocode-search`) in
 * the page itself, so a spec never depends on what OpenStreetMap answers today
 * — or whether it is reachable at all. It is not here and is in CI: there
 * "Nice Airport" resolved to the airport, which makes the flight details
 * mandatory, and every create of a spec that did not expect it stood still.
 *
 * Searches return nothing (the typed text is committed as is, through the
 * "Use “…”" row); a committed address resolves to Nice, and to Nice airport
 * (NCE) when it names an airport — as the real lookup does.
 */
export async function stubGeocoder(page: Page) {
  await page.route(/\/api\/geocode-(tz|search)\?/, (route) => {
    const url = new URL(route.request().url())
    const q = url.searchParams.get('q') ?? ''
    const isAirport = /airport/i.test(q)
    const json = url.pathname.endsWith('geocode-search')
      ? { results: [] }
      : {
          tz: 'Europe/Paris',
          lat: isAirport ? 43.6584 : 43.6951,
          lon: isAirport ? 7.2159 : 7.2654,
          displayName: q,
          fullAddress: `${q}, Nice, France`,
          placeId: null,
          countryCode: 'FR',
          postalCode: '06000',
          isAirport,
          isTrainStation: false,
          iata: isAirport ? 'NCE' : null,
        }
    return route.fulfill({
      // The API is on another origin than the page: answer the way it does.
      headers: {
        'access-control-allow-origin': route.request().headers()['origin'] ?? '*',
        'access-control-allow-credentials': 'true',
      },
      json,
    })
  })
}

/**
 * Fills an Area field ("Area" or "Event area").
 *
 * Since the §8.5 port these are constrained comboboxes (AreaField over
 * search-combobox's `allowCustomValue`), not plain inputs: they suggest the
 * chosen country's major cities and only offer "Local" in France, while still
 * accepting a city that isn't catalogued — exactly as the legacy's field did.
 * So a value is committed by picking either the matching suggestion or the
 * "Use “…”" row, never by typing alone.
 *
 * Goes through fillCombobox like the other free-text fields, so it waits for
 * the cities to have loaded (the list is aria-busy until then) rather than
 * racing them: picking "Use “Nice”" while "Nice" was about to land as an
 * option is what made it flaky (issue #6).
 */
export async function fillArea(page: Page, scope: Locator, value: string, label = 'Area') {
  await fillCombobox(page, scope, label, value, 'Search or type an area…')
}

/**
 * Picks a Country ("Country" or "Event country").
 *
 * A SearchCombobox like the Area field, so `fill()` on it fails the same way —
 * the value is committed by clicking the option, whose label carries the code
 * ("France (FR)").
 */
export async function fillCountry(page: Page, scope: Locator, name: string, code: string, label = 'Country') {
  await scope.getByLabel(label, { exact: true }).click()
  await page.getByPlaceholder('Search country…').fill(name)
  await page.getByRole('option', { name: `${name} (${code})` }).click()
}

/**
 * Fills a PU / DO address field.
 *
 * Since the address search was restored (2026-08-29, `0308256`) these are
 * comboboxes over `GET /geo/geocode-search`, not plain inputs — `fill()` on
 * them fails with "Element is not an <input>". The value is committed by
 * picking a row, and the "Use “…”" row is the one to pick: it commits exactly
 * what was typed, so the test does not depend on what the geocoder happens to
 * return today.
 */
export async function fillAddress(page: Page, scope: Locator, label: 'PU' | 'DO', value: string) {
  // PU and DO share a placeholder, and the popover unmounts a beat after a
  // selection commits — hence the count assertions either side: without them
  // the next field's click lands while both are mounted, and the locator is
  // ambiguous.
  await fillCombobox(page, scope, label, value, 'Search an address or airport…')
}

/**
 * Fills the "POC Name" field, a combobox over `GET /geo/poc-search` since
 * 2026-08-29 (`35fbf52`) — it suggests contacts already on file and fills in
 * their number, as the legacy's did (`common.js:1881-1889`). Free text is
 * still accepted, which is what this picks.
 */
export async function fillPocName(page: Page, scope: Locator, value: string) {
  await fillCombobox(page, scope, 'POC Name', value, 'Search a contact…')
}

/**
 * Fills the booking form's "Pax Name", a combobox over the customer's saved
 * passengers: free text is still accepted (a new, unregistered passenger), and
 * that free-text row is the one picked here.
 */
export async function fillPaxName(page: Page, scope: Locator, value: string) {
  await fillCombobox(page, scope, 'Pax Name', value, 'Search or type a name…')
}

/**
 * Fills the Vehicles form's "Partner" field with a company that need not exist
 * yet.
 *
 * Restored as a combobox over the partner directory on 2026-08-29 (`35fbf52`),
 * so `fill()` no longer applies — but it keeps `allowCustomValue`, exactly as
 * the legacy's free-text field did, and that is the row to pick here.
 */
export async function fillPartnerCompany(page: Page, scope: Locator, value: string) {
  await fillCombobox(page, scope, 'Partner', value, 'Search a partner company…')
}

/**
 * Commits a value into a free-text SearchCombobox (`allowCustomValue`).
 *
 * Two rows can carry the value and only ever one of them at a time: the
 * "Use “…”" row is suppressed when an option already reads exactly the same
 * (search-combobox.tsx's `showCustomValue`), which is why this matches either.
 *
 * The count assertions either side are not ceremony: the popover unmounts a
 * beat after a selection commits, and several of these fields share a search
 * placeholder — filling the next one while the previous is still mounted makes
 * the locator ambiguous.
 */
async function fillCombobox(
  page: Page,
  scope: Locator,
  label: string,
  value: string,
  searchPlaceholder: string,
) {
  const escaped = value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const search = page.getByPlaceholder(searchPlaceholder)
  await scope.getByLabel(label, { exact: true }).click()
  await expect(search).toHaveCount(1)
  await search.fill(value)
  // Rows are re-rendered as results land (remote, debounced searches; the
  // Area field's cities), which detaches the one being clicked. CommandList
  // marks the wait with aria-busy, so wait for it rather than racing it.
  await expect(page.locator('[data-slot="command-list"][aria-busy="true"]')).toHaveCount(0)
  // Matched on the start, not the whole name: an option renders its
  // description beside its label (a POC's phone number, an address's
  // timezone), and that is part of its accessible name. The free-text row is
  // rendered above the results, so `.first()` prefers it whenever it is there
  // — which is exactly when the typed value is not already an option.
  await page
    .getByRole('option', { name: new RegExp(`^(Use “${escaped}”|${escaped}\\b)`) })
    .first()
    .click()
  await expect(scope.getByLabel(label, { exact: true })).toHaveText(value)
  await expect(search).toHaveCount(0)
}

/**
 * Waits for a booking's "Trip R-… created…" toast and returns its ref.
 *
 * On failure it says what *was* on screen instead — every toast and every
 * form message — rather than a bare "element(s) not found": a create that
 * failed in CI only (refused by the API, or by a form rule) is then readable
 * from the PR's annotations.
 */
export async function createdTripRef(page: Page, form: Locator, pattern: RegExp): Promise<string> {
  // Polled as one string so a failure prints all of it ("Received string").
  const onScreen = async () =>
    JSON.stringify({
      toastTitles: await page.locator('[data-sonner-toast] [data-title]').allTextContents(),
      toasts: await page.locator('[data-sonner-toast]').allTextContents(),
      formMessages: await form.locator('[data-slot="form-message"]').allTextContents(),
      dialogOpen: await form.isVisible(),
      dialogs: await page.locator('[role="dialog"] h2, [role="alertdialog"] h2').allTextContents(),
      buttons: await form.getByRole('button', { name: /^(Create|Creating)/ }).evaluateAll((els) =>
        els.map((el) => `${el.textContent?.trim()}${(el as HTMLButtonElement).disabled ? ' (disabled)' : ''}`),
      ),
      invalid: await form.locator('[aria-invalid="true"]').evaluateAll((els) =>
        els.map((el) => el.getAttribute('aria-label') ?? el.id),
      ),
      api: await page.evaluate(() =>
        performance
          .getEntriesByType('resource')
          .filter((e) => new URL(e.name).pathname.startsWith('/api/'))
          .slice(-15)
          .map((e) => `${new URL(e.name).pathname} ${Math.round(e.duration)}ms`),
      ),
    })
  const titlePattern = new RegExp(`"${pattern.source.replace(/^\^|\$$/g, '')}"`)
  await expect.poll(onScreen, { timeout: 10_000 }).toMatch(titlePattern)
  const ref = (await onScreen()).match(/Trip (R-[\w-]+) created/)?.[1]
  if (!ref) throw new Error('Could not read the created trip ref off the toast.')
  return ref
}

/** A client with one event at one place, for the specs that only need it to exist. */
export async function createEvent(
  request: APIRequestContext,
  name: string,
  place: { countryCode: string; area: string; startDate: string; endDate: string },
): Promise<{ clientRef: string; eventRef: string }> {
  const client = await request.post(`${API_BASE_URL}/api/clients`, {
    data: { clientType: 'COMPANY', company: `${name} Agency` },
  })
  if (!client.ok()) throw new Error(`Client creation failed: ${client.status()} ${await client.text()}`)
  const clientRef = ((await client.json()) as { ref: string }).ref
  const event = await request.post(`${API_BASE_URL}/api/client-events`, { data: { clientRef, name, places: [place] } })
  if (!event.ok()) throw new Error(`Event creation failed: ${event.status()} ${await event.text()}`)
  return { clientRef, eventRef: ((await event.json()) as { ref: string }).ref }
}

/** A booking of that event at 100 € net, on `day` (yyyy-MM-dd) in Nice. */
export async function createEventBooking(
  request: APIRequestContext,
  { clientRef, eventRef, day }: { clientRef: string; eventRef: string; day: string },
): Promise<string> {
  const created = await request.post(`${API_BASE_URL}/api/trips`, {
    data: {
      clientRef,
      eventRef,
      countryCode: 'FR',
      area: 'Nice',
      pickupAt: `${day}T10:00:00.000Z`,
      pickupTimezone: 'Europe/Paris',
      pickupLocation: 'Place Masséna',
      dropoffLocation: 'Hotel Negresco',
      service: 'TSF',
      passengerName: 'E2E Event Passenger',
      pocPhone: '+33612345678',
      paxCount: 1,
      vehicleType: 'Business',
      priceEur: 100,
    },
  })
  if (!created.ok()) throw new Error(`Trip creation failed: ${created.status()} ${await created.text()}`)
  return ((await created.json()) as { ref: string }).ref
}
