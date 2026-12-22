import { expect, test } from '@playwright/test'

/**
 * A quick user types a few letters of a customer, picks a row before the search
 * has started, and opens the next field. The customer list, still fading out,
 * then lost its rows to that search and took the focus back (cmdk focuses its
 * search box whenever the highlighted row changes): the field just opened
 * closed again.
 */
test('the next field stays open while the customer list is closing', async ({ page }) => {
  await page.goto('/bookings')
  await page.getByRole('button', { name: 'New booking' }).click()
  const form = page.getByRole('dialog', { name: 'New booking' })
  await form.getByLabel('Customer', { exact: true }).click()
  // The last row: cmdk only reacts to losing the highlighted row when it is that one.
  const customer = page.getByRole('option').last()
  await customer.hover()

  // Fade-outs last seconds instead of 100 ms: the search always starts during one.
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Animation.enable')
  await cdp.send('Animation.setPlaybackRate', { playbackRate: 0.03 })

  const searched = page.waitForResponse(/\/api\/clients.*Marc/)
  await page.getByPlaceholder('Search customer…').fill('Marc')
  // Dispatched, not clicked: both have to land within the search's 300 ms debounce.
  await customer.dispatchEvent('click')
  const pax = form.getByLabel('Pax Name', { exact: true })
  await pax.dispatchEvent('click')
  const search = page.getByPlaceholder('Search or type a name…')
  await search.fill('Zed')

  await searched
  await expect(page.getByRole('option', { name: 'Use “Zed”' })).toBeVisible()
  await expect(pax).toHaveAttribute('aria-expanded', 'true')
  await expect(search).toBeFocused()
})
