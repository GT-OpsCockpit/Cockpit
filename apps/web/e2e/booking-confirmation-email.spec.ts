import { expect, test } from '@playwright/test'
import { API_BASE_URL } from './config'
import { createdTripRef, dateFromToday, fillAddress, fillArea, fillCountry, fillPaxName, fillPocName, stubGeocoder } from './helpers'

// docs/feature-requests/client-email-confirmation.md, section 6. The e2e API
// has no SMTP, so what is checked here is what the dispatcher is told and what
// is saved; who actually gets an email is the api e2e suite's
// (client-email.e2e-spec.ts).
test('booking confirmation: accounting email on the account, both boxes unticked, recipients listed', async ({ page, request }) => {
  await stubGeocoder(page)
  const stamp = Date.now()
  const company = `Confirm E2E ${stamp}`
  const main = `desk.${stamp}@example.com`
  const poc = `jay.${stamp}@example.com`

  // --- The account: a main email, an accounting one, a point of contact ---
  await page.goto('/clients')
  await page.getByRole('button', { name: 'New account' }).click()
  const account = page.getByRole('dialog')
  await account.getByRole('combobox', { name: 'Account type' }).click()
  await page.getByRole('option', { name: 'Company', exact: true }).click()
  await account.getByLabel('Company name', { exact: true }).fill(company)
  await account.getByLabel('Email', { exact: true }).fill(main)
  await account.getByLabel('Accounting email', { exact: true }).fill(`invoices.${stamp}@example.com`)
  await account.getByRole('button', { name: 'Create' }).click()
  const created = page.getByText(/^Account (\w+) created\.$/)
  await expect(created).toBeVisible()
  const clientRef = (await created.textContent())!.match(/Account (\w+) created/)![1]
  const saved = await request.get(`${API_BASE_URL}/api/clients?search=${clientRef}`)
  const accounts = (await saved.json()) as { data: { ref: string }[] }
  expect(accounts.data.find((c) => c.ref === clientRef)).toMatchObject({ email: main, accountingEmail: `invoices.${stamp}@example.com` })
  const contact = await request.post(`${API_BASE_URL}/api/clients/${clientRef}/contacts`, {
    data: { name: 'Jay Savic', phone: '+33612345678', email: poc },
  })
  expect(contact.ok()).toBe(true)
  const noPhone = await request.post(`${API_BASE_URL}/api/clients/${clientRef}/contacts`, { data: { name: 'Kim Martin' } })
  expect(noPhone.ok()).toBe(true)

  // --- The booking ---
  await page.goto('/bookings')
  await page.getByRole('button', { name: 'New booking' }).click()
  const form = page.getByRole('dialog', { name: 'New booking' })
  await fillCountry(page, form, 'France', 'FR')
  await fillArea(page, form, 'Nice')
  await form.locator('input[type="date"]').fill(dateFromToday(30))
  await form.locator('input[type="time"]').fill('14:30')
  await form.getByRole('combobox', { name: 'Vehicle' }).click()
  await page.getByRole('option', { name: 'Business', exact: true }).click()
  await form.getByLabel('Customer', { exact: true }).click()
  await page.getByPlaceholder('Search customer…').fill(company)
  await page.getByRole('option', { name: company }).click()

  const whatsapp = form.getByRole('checkbox', { name: 'Tracking (send WhatsApp updates)' })
  const confirmation = form.getByRole('checkbox', { name: 'Booking confirmation' })
  await expect(whatsapp).not.toBeChecked()
  await expect(confirmation).toBeEnabled()
  await expect(confirmation).not.toBeChecked()
  await expect(form.getByText(`Sent on save to ${main}, with`)).toBeVisible()

  await fillPocName(page, form, 'Jay Savic')
  await expect(form.getByText(`Sent on save to ${main} and ${poc}, with`)).toBeVisible()

  // The number goes with the contact: emptied with the name, and never left
  // over from the previous one.
  const pocMobile = form.getByLabel('POC Mobile')
  await expect(pocMobile).toHaveValue('+33 6 12 34 56 78')
  await form.getByLabel('POC Name', { exact: true }).getByRole('button', { name: 'Clear' }).click()
  await expect(pocMobile).toHaveValue('')
  await expect(form.getByText(`Sent on save to ${main}, with`)).toBeVisible()
  await fillPocName(page, form, 'Jay Savic')
  await expect(pocMobile).toHaveValue('+33 6 12 34 56 78')
  await fillPocName(page, form, 'Kim Martin')
  await expect(pocMobile).toHaveValue('')

  // A name typed by hand is nobody's address.
  await fillPocName(page, form, 'Someone Else')
  await expect(form.getByText(`Sent on save to ${main}, with`)).toBeVisible()
  await fillPocName(page, form, 'Jay Savic')
  await confirmation.click()
  await expect(confirmation).toBeChecked()

  await fillPaxName(page, form, 'Confirmation Passenger')
  await fillAddress(page, form, 'PU', 'Hotel Negresco')
  await fillAddress(page, form, 'DO', 'Palais des Festivals')
  await form.getByRole('spinbutton', { name: 'Retail excl. VAT' }).fill('150')
  await form.getByRole('button', { name: 'Create', exact: true }).click()
  const ref = await createdTripRef(page, form, /^Trip (R-[\w-]+) created \(account \w+\)\.$/)

  const trips = await request.get(`${API_BASE_URL}/api/trips?search=${ref}`)
  const found = (await trips.json()) as { ref: string }[]
  expect(found.find((t) => t.ref === ref)).toMatchObject({ pocEmail: poc, emailConfirmation: true, tracking: false })
})
