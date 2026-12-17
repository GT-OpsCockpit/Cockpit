import { devices, expect, test, type Locator } from '@playwright/test'
import { API_BASE_URL } from './config'
import { createdTripRef, dateFromToday, fillAddress, fillArea, fillCountry, fillPaxName, stubGeocoder, showUpcomingBookings } from './helpers'

/**
 * What the app is used for on a phone: create a booking, find it, assign it.
 * Chromium at iPhone size — layout and touch, not Safari itself.
 */
const { viewport, userAgent, deviceScaleFactor, isMobile, hasTouch } = devices['iPhone 13']
test.use({ viewport, userAgent, deviceScaleFactor, isMobile, hasTouch })

/** Safari zooms the page in on a focused field whose text is under 16px. */
async function expectNoZoomOnFocus(scope: Locator) {
  const tooSmall = await scope
    .locator('input:visible:not([type=checkbox]):not([type=file]), textarea:visible')
    .evaluateAll((fields) => fields.filter((f) => parseFloat(getComputedStyle(f).fontSize) < 16).map((f) => f.outerHTML))
  expect(tooSmall).toEqual([])
}

test('create a booking on a phone, then open and assign it', async ({ page, request }) => {
  test.slow()
  await stubGeocoder(page)
  const stamp = Date.now()
  const client = await request.post(`${API_BASE_URL}/api/clients`, {
    data: { clientType: 'COMPANY', company: `E2E Phone ${stamp}`, acronym: 'PHO', countryCode: 'FR', email: 'phone@example.com' },
  })
  expect(client.ok()).toBe(true)
  const driver = await request.post(`${API_BASE_URL}/api/drivers`, {
    data: {
      countryCode: 'FR',
      firstName: 'Phone',
      lastName: `Driver${stamp}`,
      phone: `+33612${String(stamp).slice(-6)}`,
      email: `phone-${stamp}@example.com`,
    },
  })
  expect(driver.ok()).toBe(true)

  await page.goto('/bookings')
  // The filters wait behind a button, so the bookings come first.
  const search = page.getByPlaceholder('Search by ref., account, passenger or driver…')
  await expect(page.getByRole('button', { name: 'Filters', exact: true })).toBeVisible()
  await expect(search).toBeHidden()

  await page.getByRole('button', { name: 'New booking' }).click()
  const form = page.getByRole('dialog', { name: 'New booking' })
  const create = form.getByRole('button', { name: 'Create', exact: true })
  const title = form.getByRole('heading', { name: 'New booking' })
  await expectNoZoomOnFocus(form)

  // Only Cancel and Create stay at hand; the rest ends the form.
  await expect(create).toBeInViewport()
  await expect(form.getByRole('button', { name: 'Cancel' })).toBeInViewport()
  await expect(form.getByRole('button', { name: 'Duplicate / Return' })).not.toBeInViewport()

  await form.getByLabel('Customer', { exact: true }).click()
  await page.getByPlaceholder('Search customer…').fill(String(stamp))
  await expectNoZoomOnFocus(page.locator('body'))
  await page.getByRole('option', { name: String(stamp) }).click()
  await fillPaxName(page, form, `Phone Passenger ${stamp}`)
  await fillCountry(page, form, 'France', 'FR')
  await fillArea(page, form, 'Nice')
  await form.locator('input[type="date"]').fill(dateFromToday(3))
  const time = form.locator('input[type="time"]')
  await time.fill('14:30')
  // "02:30 PM" and its clock icon fit.
  expect((await time.boundingBox())!.width).toBeGreaterThanOrEqual(125)
  await fillAddress(page, form, 'PU', 'Hotel Negresco')
  await fillAddress(page, form, 'DO', 'Cannes')
  await form.getByRole('combobox', { name: 'Vehicle' }).click()
  await page.getByRole('option', { name: 'Business', exact: true }).click()

  // Submitting without a price jumps to that field: the window itself must not
  // slide away with its title and leave a blank below.
  await create.click()
  await expect(form.getByText('Retail price is required.')).toBeInViewport()
  await expect(title).toBeInViewport()
  await expect(create).toBeInViewport()
  expect(await form.evaluate((el) => [el.scrollTop, el.scrollHeight - el.clientHeight])).toEqual([0, 0])

  await form.getByRole('button', { name: 'Duplicate / Return' }).scrollIntoViewIfNeeded()
  await expect(form.getByRole('button', { name: 'Duplicate / Return' })).toBeInViewport()
  await form.getByRole('spinbutton', { name: 'Retail excl. VAT' }).fill('150')
  await create.click()
  const ref = await createdTripRef(page, form, /^Trip (R-[\w-]+) created \(account \w+\)\.$/)

  await page.getByRole('button', { name: 'Filters', exact: true }).click()
  await showUpcomingBookings(page)
  await search.fill(ref)
  const [details] = await Promise.all([
    page.waitForEvent('popup'),
    page.getByRole('link', { name: `View ${ref}`, exact: true }).click(),
  ])
  await details.getByRole('button', { name: 'Assign' }).click()
  const assign = details.getByRole('dialog', { name: `Booking ${ref}` })
  await assign.getByRole('combobox', { name: 'Driver' }).click()
  await details.getByPlaceholder('Search driver…').fill(String(stamp))
  await details.getByRole('option', { name: String(stamp) }).click()
  await assign.getByRole('button', { name: 'Confirm', exact: true }).click()
  await expect(assign).toBeHidden()
  await expect(details.getByText(`Driver${stamp}`)).toBeVisible()

  await page.goto('/planning')
  const filters = page.getByRole('button', { name: 'Filters', exact: true })
  await expect(filters).toBeVisible()
  await expect(page.getByLabel('Period', { exact: true })).toBeHidden()
  await filters.click()
  await expect(page.getByLabel('Period', { exact: true })).toBeVisible()

  // The timeline slides inside its own frame instead of widening the page.
  await page.getByRole('tab', { name: 'Timeline' }).click()
  await expect(page.getByRole('tab', { name: '3 days' })).toBeVisible()
  const card = (await page.locator('[data-slot="filter-card"]').boundingBox())!
  expect(card.x + card.width).toBeLessThanOrEqual(viewport.width)
  expect((await page.getByLabel('Date', { exact: true }).boundingBox())!.width).toBeGreaterThanOrEqual(130)
})
