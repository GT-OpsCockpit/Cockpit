import { expect, test } from '@playwright/test'
import { API_BASE_URL } from './config'
import { createDriver } from './driver-session'
import { clientTrackToken } from './client-track-token'

/**
 * /driver/:ref and /track/:token (ex-chauffeur.html/dashboard.html) are the
 * only two pages outside the dispatch team's app: the driver signs in with
 * their own email and code (docs/feature-requests/driver-app-sign-in.md), the
 * client holds the secret token emailed with the booking confirmation
 * (docs/feature-requests/client-email-confirmation.md). That makes the redacted public projection
 * (PublicTripEntity, see apps/api/src/trips/public-trip.mapper.ts) the whole
 * ballgame: unlike every other trip read in this app, this one must never
 * put price/VAT/the raw client-driver records on the wire. This spec proves
 * both pages work without a staff session (clears the admin's before
 * navigating to either) and that the network response behind
 * each page never carries the redacted fields, not just that the UI doesn't
 * render them.
 */
test.describe('Public driver/track pages', () => {
  test('a driver signs in and steps through their trip; track mirrors it live via SSE; neither leaks price/PII', async ({
    page,
    context,
    request,
  }) => {
    const driver = await createDriver(request)
    const stamp = Date.now()
    // The tracking link goes to the customer's main email: to keep Marc
    // Dubois's out of it, this booking is made for a customer of its own.
    const clientResponse = await request.post(`${API_BASE_URL}/api/clients`, {
      data: {
        clientType: 'INDIVIDUAL',
        contactFirstName: 'Track',
        contactLastName: `E2E ${stamp}`,
        countryCode: 'FR',
        email: `track.e2e.${stamp}@example.com`,
      },
    })
    expect(clientResponse.ok()).toBe(true)
    const trackClient = (await clientResponse.json()) as { ref: string }
    const created = await request.post(`${API_BASE_URL}/api/trips`, {
      data: {
        countryCode: 'FR',
        pickupAt: '2027-03-01T14:30:00.000Z',
        pickupLocation: 'Nice Airport',
        pickupIata: 'NCE',
        flightNumber: 'AF 7700',
        dropoffLocation: 'Cannes',
        service: 'TSF',
        clientRef: trackClient.ref,
        driverRef: driver.ref,
        passengerName: `Public Page E2E ${stamp}`,
        pocName: 'Sophie Durand',
        pocPhone: '+33611112222',
        instructions: 'Meet at Terminal 2 arrivals',
        priceEur: 275,
        partnerRateEur: 120,
        emailConfirmation: true,
        // WhatsApp tracking is opt-in: on here, so the driver page's buttons
        // notify the POC ("Notify — …") rather than just mark progress.
        tracking: true,
      },
    })
    expect(created.ok()).toBe(true)
    const { ref } = (await created.json()) as { ref: string }
    // No SMTP here: the email itself fails (and says so), the link exists.
    const token = await clientTrackToken(ref)

    // The whole point of these two pages: someone with no staff session
    // at all must still be able to use them.
    await context.clearCookies()

    // --- /driver/:ref ---
    // Not signed in: the sign-in, and nothing of the trip.
    await page.goto(`/driver/${ref}`)
    await expect(page.getByRole('heading', { name: 'Driver sign-in' })).toBeVisible()
    await expect(page.getByText(`Public Page E2E ${stamp}`)).toHaveCount(0)
    await page.getByLabel('Email').fill('nobody@example.test')
    await page.getByRole('button', { name: 'Send me a code' }).click()
    await expect(page.getByText('No active driver with this email address. Contact dispatch.')).toBeVisible()
    await page.getByLabel('Email').fill(driver.email)
    await page.getByRole('button', { name: 'Send me a code' }).click()
    // Matched on res.ok(): DriverPage overrides the app-wide retry: false
    // (see driver-page.tsx) for exactly this kind of transient hiccup, so
    // capture the response the page itself ends up rendering from, not
    // necessarily the very first one.
    const [driverViewResponse] = await Promise.all([
      page.waitForResponse((res) => res.url().includes(`/api/driver-app/trips/${ref}`) && res.ok()),
      page.getByRole('button', { name: 'Verify' }).click(),
    ])
    const driverViewBody = (await driverViewResponse.json()) as Record<string, unknown>
    expect(driverViewBody.priceEur).toBeUndefined()
    expect(driverViewBody.partnerRateEur).toBeUndefined()
    expect(driverViewBody.client).toBeUndefined()
    expect(driverViewBody.driver).toBeUndefined()
    // pocPhone is stored digits-only (normalizePhone strips the '+') — see
    // apps/api/src/common/utils/normalize-phone.ts.
    expect(driverViewBody.pocPhone).toBe('+33611112222')
    expect(driverViewBody.instructions).toBe('Meet at Terminal 2 arrivals')
    // Cockpit's band on top: the framed steering-wheel photo and the gold lettering (branded-emails.md).
    const brand = page.getByRole('banner')
    await expect(brand.getByRole('img', { name: 'Cockpit' })).toBeVisible()
    await expect(brand.getByRole('img', { name: 'GT-Ops' })).toBeVisible()
    await expect(brand).toHaveCSS('background-color', 'rgb(77, 77, 88)')

    await expect(page.getByRole('heading', { name: `Hello ${driver.name}` })).toBeVisible()
    // The flight under the pickup time (travel-info-on-tracking-links.md).
    await expect(page.getByRole('group', { name: '✈ Arrival · Flight' })).toContainText('NCE · AF 7700')
    await expect(page.getByText('Sent to driver')).toBeVisible()
    await expect(page.getByText('Received by driver')).toBeVisible()

    for (const label of ['Accepted by driver', 'On the way', 'In position'] as const) {
      await page.getByRole('button', { name: `Notify — ${label}` }).click()
      await expect(page.getByRole('button', { name: `Resend — ${label}` })).toBeVisible()
    }

    // --- /track/:token, opened in a second, equally cookie-less tab ---
    const trackPage = await context.newPage()
    const [trackViewResponse] = await Promise.all([
      trackPage.waitForResponse((res) => res.url().includes(`/api/client-track/${token}`) && res.ok()),
      trackPage.goto(`/track/${token}`),
    ])
    const trackView = (await trackViewResponse.json()) as { status: string; trip: Record<string, unknown> }
    expect(trackView.status).toBe('ACTIVE')
    expect(trackView.trip.priceEur).toBeUndefined()
    expect(trackView.trip.client).toBeUndefined()
    expect(trackView.trip.pocPhone).toBeNull()
    expect(trackView.trip.instructions).toBeNull()

    await expect(trackPage.getByText(`Public Page E2E ${stamp}`)).toBeVisible()
    await expect(trackPage.getByRole('group', { name: '✈ Arrival · Flight' })).toContainText('NCE · AF 7700')
    await expect(trackPage.getByText('Trip accepted')).toBeVisible()
    await expect(trackPage.getByText('In position').first()).toBeVisible()

    // --- live update: advance from the driver tab, confirm the track tab
    //     picks it up on its own (SSE), no reload ---
    await page.getByRole('button', { name: 'Notify — Passenger on board' }).click()
    await expect(page.getByRole('button', { name: 'Resend — Passenger on board' })).toBeVisible()
    await expect(trackPage.getByText('Passenger picked up')).toBeVisible()

    // --- the guessable ref never opens the client page; unknown ref on the
    //     driver page: a not-found state, not a crash ---
    await trackPage.goto(`/track/${ref}`)
    await expect(trackPage.getByText('This tracking link is not valid.')).toBeVisible()
    await page.goto('/driver/NOT-A-REAL-REF')
    await expect(page.getByText('Trip NOT-A-REAL-REF is not assigned to you.')).toBeVisible()

    // --- signing out closes the link on this phone ---
    await page.getByRole('button', { name: 'Sign out' }).click()
    await expect(page.getByRole('heading', { name: 'Driver sign-in' })).toBeVisible()
    await page.goto(`/driver/${ref}`)
    await expect(page.getByRole('heading', { name: 'Driver sign-in' })).toBeVisible()
  })
})
