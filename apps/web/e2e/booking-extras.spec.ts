import { expect, test } from '@playwright/test'
import { API_BASE_URL } from './config'
import { dateFromToday } from './helpers'

/**
 * Extras on a booking, each with its partner payout: typed on the edit form,
 * validated with ✓, saved without emailing anyone and found again
 * (docs/feature-requests/booking-extras.md).
 */
test('adds an extra and its partner payout to a sub-contracted booking', async ({ page, request }) => {
  const stamp = Date.now()
  const post = async (path: string, data: object) => {
    const res = await request.post(`${API_BASE_URL}/api/${path}`, { data })
    expect(res.ok(), await res.text()).toBe(true)
    return (await res.json()) as { ref: string }
  }
  const client = await post('clients', {
    clientType: 'COMPANY', company: `E2E Extras ${stamp}`, acronym: 'EXT', countryCode: 'FR', email: 'extras@example.com',
  })
  const partner = await post('partners', {
    companyName: `E2E Extras Cars ${stamp}`, contactName: 'Dispatch', email: 'dispatch@example.com', phone: '+33611111111', countryCode: 'FR', area: 'Nice',
  })
  const { ref } = await post('trips', {
    clientRef: client.ref, passengerName: `Extras Pax ${stamp}`, countryCode: 'FR', area: 'Nice', vehicleType: 'Business', paxCount: 1,
    // On the minute: the form drops the seconds, which would read as a new time to tell the partner.
    pickupAt: `${dateFromToday(2)}T10:00:00.000Z`, pickupTimezone: 'Europe/Paris',
    pickupLocation: 'Hotel Negresco, Nice', dropoffLocation: 'Cannes', service: 'TSF', priceEur: 150,
    subContractor: true, directPartnerRef: partner.ref, partnerRateEur: 100, partnerRateIncVat: false,
  })

  const openForm = async () => {
    await page.goto('/bookings')
    await page.getByRole('row').filter({ hasText: ref }).getByRole('button', { name: 'Edit', exact: true }).click()
    return page.getByRole('dialog', { name: `Edit booking — ${ref}` })
  }
  let form = await openForm()
  await form.getByRole('checkbox', { name: 'Extra', exact: true }).click()
  const extra = form.getByRole('group', { name: 'Extra 1' })
  const validate = extra.getByRole('button', { name: 'Validate this extra' })
  await expect(validate).toBeDisabled()
  await extra.getByLabel('Description').fill('Waiting time')
  await extra.getByLabel('Qty').fill('2')
  await extra.getByLabel('Unit price €').fill('50')

  // Not validated yet: the save is refused, and says why.
  await form.getByRole('button', { name: 'Confirm' }).click()
  await expect(form.getByText('Validate the open extra line with ✓, or remove it.')).toBeVisible()
  await expect(form.getByRole('button', { name: 'Add', exact: true })).toHaveCount(0)
  await expect(extra.getByRole('checkbox', { name: 'Partner payout' })).toBeDisabled()
  await validate.click()
  await expect(form.getByText(/\+ 1 extra: 100\.00 € net \+ 10\.00 € VAT = 110\.00 € gross\./)).toBeVisible()

  // The payout is the same line; only its price is left to type.
  await extra.getByRole('checkbox', { name: 'Partner payout' }).click()
  await expect(extra.getByLabel('Description')).toHaveValue('Waiting time')
  await extra.getByLabel('Unit price €').fill('30')
  await extra.getByLabel('Unit price €').press('Enter')
  await expect(form.getByText('Partner total: 160.00 € net, incl. 1 payout')).toBeVisible()
  await expect(form.getByText('% Margin: 36.0 %')).toBeVisible()

  await form.getByRole('button', { name: 'Add', exact: true }).click()
  await expect(form.getByRole('group', { name: 'Extra 2' })).toBeVisible()
  await form.getByRole('group', { name: 'Extra 2' }).getByRole('button', { name: 'Remove this extra' }).click()

  await form.getByRole('button', { name: 'Confirm' }).click()
  await expect(page.getByText(`Trip ${ref} updated.`)).toBeVisible()
  // No email to review for the partner.
  await expect(page.getByRole('dialog')).toHaveCount(0)

  form = await openForm()
  await expect(form.getByRole('group', { name: 'Extra 1' }).getByText('Waiting time')).toHaveCount(2)
  await expect(form.getByText('Partner total: 160.00 € net, incl. 1 payout')).toBeVisible()
})

// The extras follow the currency of the booking's own prices; only euros are stored.
test('types an extra in the currency of the retail price, and its payout in the partner one', async ({ page, request }) => {
  await page.route('**/api/fx-rate?*', (route) => {
    const currency = new URL(route.request().url()).searchParams.get('currency')!
    return route.fulfill({ json: { currency, eurPerUnit: { USD: 0.9, JPY: 0.006 }[currency] } })
  })
  const stamp = Date.now()
  const post = async (path: string, data: object) => {
    const res = await request.post(`${API_BASE_URL}/api/${path}`, { data })
    expect(res.ok(), await res.text()).toBe(true)
    return (await res.json()) as { ref: string }
  }
  const client = await post('clients', {
    clientType: 'COMPANY', company: `E2E Yen ${stamp}`, acronym: 'YEN', countryCode: 'FR', email: 'yen@example.com',
  })
  const partner = await post('partners', {
    companyName: `E2E Yen Cars ${stamp}`, contactName: 'Dispatch', email: 'dispatch@example.com', phone: '+33611111111', countryCode: 'JP', area: 'Tokyo',
  })
  const { ref } = await post('trips', {
    clientRef: client.ref, passengerName: `Yen Pax ${stamp}`, countryCode: 'JP', area: 'Tokyo', vehicleType: 'Business', paxCount: 1,
    pickupAt: `${dateFromToday(2)}T10:00:00.000Z`, pickupTimezone: 'Asia/Tokyo',
    pickupLocation: 'Imperial Hotel, Tokyo', dropoffLocation: 'Ginza, Tokyo', service: 'TSF', priceEur: 180,
    subContractor: true, directPartnerRef: partner.ref, partnerRateEur: 60, partnerRateIncVat: false,
  })

  await page.goto('/bookings')
  await page.getByRole('row').filter({ hasText: ref }).getByRole('button', { name: 'Edit', exact: true }).click()
  const form = page.getByRole('dialog', { name: `Edit booking — ${ref}` })
  const choose = async (field: RegExp, currency: string) => {
    await form.getByRole('combobox', { name: field }).click()
    await page.getByRole('option', { name: currency, exact: true }).click()
  }
  await choose(/^Retail .* currency$/, 'USD')
  await choose(/^Partner rate .* currency$/, 'JPY')

  await form.getByRole('checkbox', { name: 'Extra', exact: true }).click()
  const extra = form.getByRole('group', { name: 'Extra 1' })
  await extra.getByLabel('Description').fill('Waiting time')
  await extra.getByLabel('Qty').fill('2')
  await extra.getByLabel('Unit price USD').fill('100')
  await extra.getByRole('button', { name: 'Validate this extra' }).click()
  await expect(extra.getByText('100.00 USD', { exact: true })).toBeVisible()
  await expect(extra.getByText('200.00 USD')).toBeVisible()
  await expect(extra.getByText('= 180.00 €')).toBeVisible()

  await extra.getByRole('checkbox', { name: 'Partner payout' }).click()
  await extra.getByLabel('Unit price JPY').fill('5000')
  await extra.getByLabel('Unit price JPY').press('Enter')
  await expect(extra.getByText('10000.00 JPY')).toBeVisible()
  await expect(extra.getByText('= 60.00 €')).toBeVisible()

  await form.getByRole('button', { name: 'Confirm' }).click()
  await expect(page.getByText(`Trip ${ref} updated.`)).toBeVisible()
  const [saved] = (await (await request.get(`${API_BASE_URL}/api/trips?search=${ref}`)).json()) as {
    extras: { unitPriceEur: string; payout: { unitPriceEur: string } }[]
  }[]
  expect(Number(saved.extras[0].unitPriceEur)).toBe(90)
  expect(Number(saved.extras[0].payout.unitPriceEur)).toBe(30)
})
