import { expect, test, type APIRequestContext } from '@playwright/test'
import { API_BASE_URL } from './config'

/**
 * docs/feature-requests/email-and-whatsapp.md, from the screens that start it.
 * This server has no SMTP and sends WhatsApp itself, so the answers it would
 * give in production are completed on the way back; what they contain is
 * covered by apps/api/test/email-and-whatsapp.e2e-spec.ts.
 */

const tomorrow = () => new Date(Date.now() + 24 * 3600 * 1000).toISOString().slice(0, 10)

async function sentTrip(request: APIRequestContext, hour: string): Promise<string> {
  const drivers = await request.get(`${API_BASE_URL}/api/drivers?search=Julien`)
  const julien = ((await drivers.json()) as { data: { ref: string }[] }).data[0]
  const created = await request.post(`${API_BASE_URL}/api/trips`, {
    data: {
      countryCode: 'FR',
      area: 'Nice',
      pickupAt: `${tomorrow()}T${hour}:00:00.000Z`,
      pickupLocation: 'Hotel Negresco',
      dropoffLocation: 'Cannes',
      service: 'TSF',
      passengerName: `E2E WhatsApp ${Date.now()}`,
      clientRef: 'CI1',
      vehicleType: 'Business',
      priceEur: 300,
      driverRef: julien.ref,
      fleetRegNbr: 'AA-001-BC',
    },
  })
  expect(created.ok()).toBe(true)
  const { ref } = (await created.json()) as { ref: string }
  expect((await request.post(`${API_BASE_URL}/api/trips/${ref}/dispatch-driver`)).ok()).toBe(true)
  return ref
}

const cancel = (request: APIRequestContext, ref: string) =>
  request.post(`${API_BASE_URL}/api/trips/${ref}/cancel-assignment`, { data: { cancellationFee: 'FREE' } })

test('Editing a job its driver already has offers to send it again', async ({ page, request }) => {
  const ref = await sentTrip(request, '08')
  try {
    await page.goto('/bookings')
    await page.getByRole('row').filter({ hasText: ref }).getByRole('button', { name: /edit/i }).first().click()
    const edit = page.getByRole('dialog', { name: `Edit booking — ${ref}` })
    await edit.getByLabel(/^(Info|Instructions)/).first().fill('Child seat')
    await edit.getByRole('button', { name: 'Confirm and send' }).click()

    const review = page.getByRole('dialog', { name: 'Send updated booking to the driver' })
    await expect(review.getByLabel('Subject')).toHaveValue(`UPDATED BOOKING - ${ref}`)
    await expect(review.getByLabel('Message')).toHaveValue(/Child seat/)
  } finally {
    await cancel(request, ref)
  }
})

test('A job moved to another driver on the Planning offers the WhatsApp to the one who lost it', async ({
  page,
  request,
}) => {
  const ref = await sentTrip(request, '06')
  try {
    await page.route(`**/api/trips/${ref}/assign`, async (route) => {
      const response = await route.fetch()
      const body = (await response.json()) as object
      const cancelNotice = { name: 'Julien Petit', email: 'julien@example.com', phone: '+33698765432', text: 'Cancelled' }
      await route.fulfill({ response, json: { ...body, cancelNotice } })
    })
    const drivers = await request.get(`${API_BASE_URL}/api/drivers?search=Karim`)
    const karim = ((await drivers.json()) as { data: { ref: string }[] }).data[0]

    await page.goto('/planning')
    await page.getByRole('tab', { name: 'Timeline' }).click()
    await page.getByLabel('Date', { exact: true }).fill(tomorrow())
    const dataTransfer = await page.evaluateHandle(() => new DataTransfer())
    const card = page.locator(`[data-ref="${ref}"]`)
    const row = page.locator(`[data-row-key="${karim.ref}"]`)
    await card.dispatchEvent('dragstart', { dataTransfer })
    await row.dispatchEvent('dragover', { dataTransfer })
    await row.dispatchEvent('drop', { dataTransfer })

    const notice = page.getByRole('dialog', { name: `Julien Petit no longer has booking ${ref}` })
    await expect(notice.getByText('Email sent')).toBeVisible()
    await notice.getByRole('button', { name: 'Skip' }).click()
    await expect(notice).toBeHidden()
  } finally {
    await cancel(request, ref)
  }
})
