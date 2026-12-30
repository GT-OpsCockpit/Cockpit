import { expect, test } from '@playwright/test'
import { API_BASE_URL } from './config'
import { fillArea, fillCountry } from './helpers'

test('an individual partner is created with the colour the form shows by default', async ({ page, request }) => {
  const stamp = String(Date.now()).slice(-7)
  const regNbr = `GE${stamp}`
  // "078 672": an allocated Swiss mobile block. Unique per run, like the plate:
  // the test database is never truncated.
  const mobile = `+4178672${String(Math.floor(Math.random() * 10_000)).padStart(4, '0')}`

  await page.goto('/drivers')
  await page.getByRole('button', { name: 'New partner' }).click()
  const dialog = page.getByRole('dialog', { name: 'New partner' })
  await dialog.getByLabel('This is an individual (not a company)').click()
  await dialog.getByLabel('First name').fill('Abdul')
  await dialog.getByLabel('Last name').fill(`E2E ${stamp}`)
  await fillCountry(page, dialog, 'Switzerland', 'CH')
  await fillArea(page, dialog, 'Geneva')
  await dialog.getByLabel('Mobile', { exact: true }).fill(mobile)
  await dialog.getByLabel('Email').fill(`partner-${stamp}@example.test`)
  await dialog.getByLabel('Category').click()
  await page.getByRole('option', { name: 'Van', exact: true }).click()
  await dialog.getByLabel('Reg Nbr').fill(regNbr)

  // Left as it is: what the field shows is what gets saved.
  await expect(dialog.getByLabel('Color')).toHaveText('Metallic Black')
  await dialog.getByRole('button', { name: 'Create partner' }).click()
  await expect(page.getByText('Partner created.')).toBeVisible()
  await expect(dialog).toBeHidden()

  const partners = (await (await request.get(`${API_BASE_URL}/api/partners`)).json()) as {
    mobile: string
    fleetVehicles: { regNbr: string; color: string }[]
  }[]
  const created = partners.find((p) => p.fleetVehicles.some((v) => v.regNbr === regNbr))
  expect(created?.mobile).toBe(mobile)
  expect(created?.fleetVehicles[0].color).toBe('Metallic Black')
})
