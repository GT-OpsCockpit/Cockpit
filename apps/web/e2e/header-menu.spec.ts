import { expect, test } from '@playwright/test'

/**
 * Every section is reachable without scrolling the menu sideways: the header
 * shows them all, or, when it is too narrow, the menu button does.
 */
for (const width of [768, 1024, 1279, 1280, 1360, 1599, 1600, 1920]) {
  test(`the whole menu is visible on a ${width} px wide screen`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 })
    await page.goto('/bookings')
    await expect(page.getByRole('heading', { level: 1, name: 'Bookings' })).toBeVisible()
    const burger = page.getByRole('button', { name: 'Open the menu' })
    if (await burger.isVisible()) await burger.click()

    await expect(page.getByRole('navigation').getByRole('link')).toHaveCount(14)
    const menu = page.getByRole('navigation')
    expect(await menu.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0)
    await expect(menu.getByRole('link', { name: 'Settings' })).toBeInViewport({ ratio: 1 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  })
}
