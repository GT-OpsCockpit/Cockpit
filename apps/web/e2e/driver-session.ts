import { expect, type APIRequestContext } from '@playwright/test'
import { API_BASE_URL } from './config'

/** Signs a driver in as their web link does, and returns the header their calls carry. */
export async function driverHeaders(request: APIRequestContext, email: string): Promise<Record<string, string>> {
  const asked = await request.post(`${API_BASE_URL}/api/driver-auth/request-code`, { data: { email } })
  expect(asked.ok()).toBe(true)
  const { devCode } = (await asked.json()) as { devCode: string }
  const verified = await request.post(`${API_BASE_URL}/api/driver-auth/verify`, { data: { email, code: devCode, viaLink: true } })
  expect(verified.ok()).toBe(true)
  return { Authorization: `Bearer ${((await verified.json()) as { token: string }).token}` }
}

/** A driver of the test's own, with the email they sign in with. */
export async function createDriver(request: APIRequestContext): Promise<{ ref: string; name: string; email: string }> {
  const stamp = Date.now()
  const email = `driver.e2e.${stamp}@example.test`
  const res = await request.post(`${API_BASE_URL}/api/drivers`, {
    data: {
      countryCode: 'FR',
      firstName: 'Julien',
      lastName: `Driver${stamp}`,
      // 061…: always an allocated block, where 06 and the clock alone is sometimes not (0697…).
      phone: `+3361${String(stamp).slice(-7)}`,
      email,
    },
  })
  expect(res.ok()).toBe(true)
  const driver = (await res.json()) as { ref: string; firstName: string; lastName: string }
  return { ref: driver.ref, name: `${driver.firstName} ${driver.lastName}`, email }
}

/** Takes a booking to Completed (billable) from the dispatch side, one status after the other. */
export async function completeTrip(request: APIRequestContext, ref: string): Promise<void> {
  let completed = false
  while (!completed) {
    const res = await request.post(`${API_BASE_URL}/api/trips/${ref}/advance-step`)
    expect(res.ok()).toBe(true)
    const { trip } = (await res.json()) as { trip: { steps: { step: string }[] } }
    completed = trip.steps.some((s) => s.step === 'DROPPED')
  }
}
