import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router'
import { DriverPage } from './driver-page'

// The live-update stream needs a server.
vi.mock('./use-public-trip-events', () => ({ usePublicTripEvents: () => undefined }))

afterEach(() => {
  cleanup()
  localStorage.clear()
  vi.unstubAllGlobals()
})

function open(status: number) {
  const fetchMock = vi.fn((_url: string, _init?: RequestInit) =>
    Promise.resolve(new Response(JSON.stringify({ error: 'refused' }), { status, headers: { 'content-type': 'application/json' } })),
  )
  vi.stubGlobal('fetch', fetchMock)
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={['/driver/R-CC1-26-31']}>
        <Routes>
          <Route path="/driver/:ref" element={<DriverPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return fetchMock
}

const signedIn = () => localStorage.setItem('cockpit-driver-session', JSON.stringify({ token: 'tok', name: 'Julien Petit' }))

it('asks to sign in first, without asking the API for the trip', () => {
  const fetchMock = open(200)
  expect(screen.getByRole('heading', { name: 'Driver sign-in' })).toBeInTheDocument()
  expect(fetchMock).not.toHaveBeenCalled()
})

it('goes back to the sign-in when the session is over or the driver deactivated', async () => {
  signedIn()
  const fetchMock = open(401)
  expect(await screen.findByRole('heading', { name: 'Driver sign-in' })).toBeInTheDocument()
  expect(new Headers(fetchMock.mock.calls[0][1]?.headers).get('Authorization')).toBe('Bearer tok')
  expect(localStorage.getItem('cockpit-driver-session')).toBeNull()
})

it('says so when the trip is not theirs, and keeps them signed in', async () => {
  signedIn()
  open(404)
  expect(await screen.findByText(/Trip R-CC1-26-31 is not assigned to you/)).toBeInTheDocument()
  expect(screen.getByText('Signed in as Julien Petit')).toBeInTheDocument()
})
