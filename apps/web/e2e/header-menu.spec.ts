import { expect, test } from '@playwright/test'

// Headless Chromium hides the scrollbars by default.
test.use({ launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'] } })

/**
 * Every section is reachable without scrolling the menu sideways: the header
 * shows them all, or, when it is too narrow, the menu button does.
 */
for (const width of [768, 1024, 1279, 1280, 1360, 1470, 1599, 1600, 1920]) {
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

test.describe('when the menu overflows all the same', () => {
  test('the scrollbar is under the names of the pages, not over them', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.goto('/bookings')
    const menu = page.getByRole('navigation')
    await expect(menu.getByRole('link')).toHaveCount(14)
    await menu.evaluate((el) => (el.style.width = '600px'))
    const { overflow, bar, room } = await menu.evaluate((el) => ({
      overflow: el.scrollWidth - el.clientWidth,
      // Height the scrollbar takes for itself: 0 when it is laid over the content.
      bar: el.offsetHeight - el.clientHeight,
      room:
        el.getBoundingClientRect().top +
        el.clientHeight -
        Math.max(...[...el.querySelectorAll('a')].map((a) => a.getBoundingClientRect().bottom)),
    }))
    expect(overflow).toBeGreaterThan(0)
    expect(bar).toBeGreaterThan(0)
    expect(room).toBeGreaterThan(0)
    // Still inside the header.
    expect(await menu.evaluate((el) => el.offsetHeight - el.closest('header')!.offsetHeight)).toBeLessThan(0)
  })
})
