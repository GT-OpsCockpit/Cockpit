import { expect, test } from '@playwright/test'
import { API_BASE_URL } from './config'
import { markVipRequestSent } from './client-track-token'
import { dateFromToday } from './helpers'

/**
 * Taking the VIP Meet & Greet off a booking: a confirmation, then the
 * cancellation to review once saved. The test server has no mail account, so
 * the sending itself is stood in for (covered by the API's own e2e suite).
 */
test('unticking VIP M&G asks first, then opens the cancellation email', async ({ page, request }) => {
  const stamp = Date.now()
  const post = async (path: string, data: object) => {
    const res = await request.post(`${API_BASE_URL}/api/${path}`, { data })
    expect(res.ok(), await res.text()).toBe(true)
    return (await res.json()) as { ref: string; id: string }
  }
  const client = await post('clients', {
    clientType: 'COMPANY', company: `E2E Vip ${stamp}`, acronym: 'VIP', countryCode: 'FR', email: 'vip-client@example.com',
  })
  const provider = await post('vip-providers', {
    name: `E2E Welcome ${stamp}`, countryCode: 'FR', email: 'welcome@example.com', phone: '+33611111111', pricesIncludeVat: false,
    rates: [{
      airportIata: 'CDG', baseRate: 100, paxIncluded: 2, luggageIncluded: 2, extraPaxRate: 10, extraLuggageRate: 5, markUpPercent: 10, sameForDepartures: true,
    }],
  })
  try {
    const { ref } = await post('trips', {
      clientRef: client.ref, passengerName: `Vip Pax ${stamp}`, countryCode: 'FR', area: 'Paris', vehicleType: 'Business', paxCount: 1,
      pickupAt: `${dateFromToday(2)}T10:00:00.000Z`, pickupTimezone: 'Europe/Paris', pickupIata: 'CDG', flightNumber: 'AF1234',
      pickupLocation: 'Paris CDG Airport', dropoffLocation: 'Paris', service: 'TSF', priceEur: 150,
      vipProviderId: provider.id, luggageCount: 2,
    })
    await markVipRequestSent(ref)

    await page.goto('/bookings')
    await page.getByRole('row').filter({ hasText: ref }).getByRole('button', { name: 'Edit', exact: true }).click()
    const form = page.getByRole('dialog', { name: `Edit booking — ${ref}` })
    const box = form.getByRole('checkbox', { name: 'VIP M&G Service' })
    await expect(box).toBeChecked()

    const popup = page.getByRole('alertdialog', { name: 'Cancel the VIP M&G service?' })
    await box.click()
    await popup.getByRole('button', { name: 'No, keep it' }).click()
    await expect(box).toBeChecked()
    await box.click()
    await popup.getByRole('button', { name: 'Yes, cancel M&G' }).click()
    await expect(box).not.toBeChecked()
    await form.getByRole('button', { name: 'Confirm' }).click()

    const review = page.getByRole('dialog', { name: 'VIP Meet & Greet — cancellation to the provider' })
    await expect(review.getByLabel('To')).toHaveValue('welcome@example.com')
    await expect(review.getByLabel('Subject')).toHaveValue(`CANCELLED - VIP MEET & GREET - ${ref} - CDG`)
    await expect(review.getByLabel('Message')).toHaveValue(new RegExp(`Lead passenger: Vip Pax ${stamp}`))

    let sent: unknown
    await page.route(`**/api/trips/${ref}/vip-cancellation`, (route) => {
      sent = route.request().postDataJSON()
      return route.fulfill({ status: 201, json: { ok: true, to: 'welcome@example.com', attached: false } })
    })
    await review.getByRole('button', { name: 'Send' }).click()
    await expect(page.getByText('Cancellation sent to welcome@example.com.')).toBeVisible()
    await expect(review).toHaveCount(0)
    expect(sent).toMatchObject({ providerId: provider.id })
  } finally {
    // Left behind, it would be offered on every CDG booking of the other specs.
    await request.delete(`${API_BASE_URL}/api/vip-providers/${provider.id}`)
  }
})
