import type { DriverSignInEntity } from '@cockpit/shared/api'

/** The driver signed in on this phone, for their links (/driver/:ref). */
export interface DriverSession {
  token: string
  name: string
}

const KEY = 'cockpit-driver-session'

export function loadDriverSession(): DriverSession | null {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<DriverSession> | null
    return saved?.token ? { token: saved.token, name: saved.name ?? '' } : null
  } catch {
    return null
  }
}

export function saveDriverSession({ token, driver }: DriverSignInEntity): DriverSession {
  const session = { token, name: `${driver.firstName} ${driver.lastName}`.trim() }
  try {
    localStorage.setItem(KEY, JSON.stringify(session))
  } catch {
    // Private browsing with storage off: signed in until the page is closed.
  }
  return session
}

export function clearDriverSession(): void {
  try {
    localStorage.removeItem(KEY)
  } catch {
    // Nothing was kept.
  }
}

/** What each of the driver's calls carries. */
export function asDriver(session: DriverSession): RequestInit {
  return { headers: { Authorization: `Bearer ${session.token}` } }
}
