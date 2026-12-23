import { readFile } from 'node:fs/promises'
import { expect, test, type APIRequestContext, type Page } from '@playwright/test'
import { API_BASE_URL } from './config'

// docs/feature-requests/quote-page.md

async function post(request: APIRequestContext, path: string, data: object) {
  const res = await request.post(`${API_BASE_URL}/api/${path}`, { data })
  expect(res.ok(), await res.text()).toBe(true)
  return (await res.json()) as { ref: string }
}

const IN_10_DAYS = new Date(Date.now() + 10 * 24 * 3600 * 1000).toISOString()

const booking = (request: APIRequestContext, clientRef: string, priceEur?: number) =>
  post(request, 'trips', {
    clientRef,
    countryCode: 'FR',
    pickupAt: IN_10_DAYS,
    pickupLocation: 'Nice Airport',
    dropoffLocation: 'Cannes',
    service: 'TSF',
    passengerName: 'Quote Passenger',
    priceExVat: true,
    priceEur,
  })

const client = (request: APIRequestContext, contactLastName: string) =>
  post(request, 'clients', { clientType: 'INDIVIDUAL', contactFirstName: 'E2E', contactLastName, pocPhone: '+33611111111' })

const tick = (page: Page, ref: string) => page.getByRole('checkbox', { name: `Select booking ${ref}` })

test('bookings are turned into a quote, with its PDF, its email and its deletion', async ({ page, request }) => {
  const stamp = Date.now()
  const mine = await client(request, `Quote ${stamp}`)
  const other = await client(request, `Other ${stamp}`)
  const first = await booking(request, mine.ref, 100)
  const second = await booking(request, mine.ref, 50)
  const unpriced = await booking(request, mine.ref)
  const theirs = await booking(request, other.ref, 80)

  await page.goto('/quotes')
  await expect(page.getByRole('heading', { level: 1, name: 'Quote' })).toBeVisible()
  const create = page.getByRole('button', { name: /^Create quote/ })
  await expect(create).toBeDisabled()
  await expect(tick(page, unpriced.ref)).toBeDisabled()

  // One quote, one account.
  await tick(page, first.ref).click()
  await tick(page, theirs.ref).click()
  await expect(create).toBeDisabled()
  await expect(page.getByText('Tick bookings of a single customer or event')).toBeVisible()
  await tick(page, theirs.ref).click()
  await tick(page, second.ref).click()
  await create.click()

  const dialog = page.getByRole('dialog', { name: 'Create quote' })
  await expect(dialog.getByText('165.00 €')).toBeVisible()
  await dialog.getByRole('button', { name: 'Prices on the quote net' }).click()
  await expect(dialog.getByText('Total Gross')).toHaveCount(0)
  await expect(dialog.getByText('150.00 €')).toBeVisible()
  await dialog.getByLabel('Ref/PO (optional)').fill('PO-9')
  const downloading = page.waitForEvent('download')
  await dialog.getByRole('button', { name: 'Create quote' }).click()
  const download = await downloading
  expect(download.suggestedFilename()).toBe(`Quote_Q-${mine.ref}-Q001.pdf`)
  expect((await readFile(await download.path())).subarray(0, 5).toString()).toBe('%PDF-')

  const row = page.getByRole('row').filter({ hasText: `Quote ${stamp}` }).filter({ hasText: 'PO-9' })
  await expect(row).toContainText('150.00 €')
  await expect(row).toContainText('165.00 €')
  await expect(row.getByRole('link', { name: 'Email' })).toHaveAttribute('href', new RegExp(`^mailto:.*Quote%20Q-${mine.ref}-Q001`))

  // The bookings are still there, to be quoted again or invoiced.
  await expect(tick(page, first.ref)).toBeEnabled()
  await expect(tick(page, first.ref)).not.toBeChecked()

  await row.getByRole('button', { name: 'Delete' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click()
  await expect(row).toHaveCount(0)
})
