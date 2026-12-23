import { expect, test } from '@playwright/test'
import { fillAddress, fillCountry, stubGeocoder } from './helpers'

/**
 * An address is looked up after it is committed, and the answer brings its
 * postcode and country. That is still the same route: a price typed while the
 * lookup was running must not be cleared by its answer.
 */
test('a price typed before the address lookup answers is kept', async ({ page }) => {
  await stubGeocoder(page)
  let answer = () => {}
  const held = new Promise<void>((resolve) => (answer = resolve))
  await page.route(/\/api\/geocode-tz\?.*Palais/, async (route) => {
    await held
    await route.fallback()
  })

  await page.goto('/bookings')
  await page.getByRole('button', { name: 'New booking' }).click()
  const form = page.getByRole('dialog', { name: 'New booking' })
  await fillCountry(page, form, 'France', 'FR')
  await fillAddress(page, form, 'PU', 'Hotel Negresco')
  const lookup = page.waitForResponse(/\/api\/geocode-tz\?.*Palais/)
  await fillAddress(page, form, 'DO', 'Palais des Festivals')
  const price = form.getByRole('spinbutton', { name: 'Retail excl. VAT' })
  await price.fill('150')
  answer()
  await (await lookup).finished()
  // The answer reaches the form a render later: give it the time to do harm.
  await page.waitForTimeout(500)
  await expect(price).toHaveValue('150')

  // Another address is another route: its price has to be typed again.
  await fillAddress(page, form, 'DO', 'Hotel Martinez')
  await expect(price).toHaveValue('')
})
