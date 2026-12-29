import { expect, test } from '@playwright/test'

/** Apple and the drivers open it without a Cockpit account. */
test.use({ storageState: { cookies: [], origins: [] } })

test('the privacy policy opens without signing in', async ({ page }) => {
  await page.goto('/privacy')
  await expect(page.getByRole('heading', { name: 'Cockpit Driver: privacy policy' })).toBeVisible()
  await expect(page).toHaveURL(/\/privacy$/)
})
