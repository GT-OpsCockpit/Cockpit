import { createBrowserRouter, Navigate, redirect } from 'react-router'
import { getAuthControllerMeQueryOptions } from '@cockpit/shared/api'
import { queryClient } from '@/lib/query-client'
import { LoginPage } from '@/features/auth/login-page'
import { AppShell } from '@/components/layout/app-shell'
import { BookingsPage } from '@/features/bookings/bookings-page'
import { BookingDetailPage } from '@/features/bookings/booking-detail-page'
import { ClientsPage } from '@/features/clients/clients-page'
import { PassengersPage } from '@/features/passengers/passengers-page'
import { DriversPage } from '@/features/drivers/drivers-page'
import { VehiclesPage } from '@/features/fleet/vehicles-page'
import { PlanningPage } from '@/features/planning/planning-page'
import { LiveMapPage } from '@/features/live-map/live-map-page'
import { EventsPage } from '@/features/events/events-page'
import { InvoicingPage } from '@/features/invoicing/invoicing-page'
import { QuotesPage } from '@/features/quotes/quotes-page'
import { FinancePage } from '@/features/finance/finance-page'
import { PriceListsPage } from '@/features/price-lists/price-lists-page'
import { VipProvidersPage } from '@/features/vip-providers/vip-providers-page'
import { SettingsPage } from '@/features/settings/settings-page'
import { NotFoundPage } from '@/features/not-found/not-found-page'
import { DriverPage } from '@/features/public-tracking/driver-page'
import { PrivacyPage } from '@/features/privacy/privacy-page'
import { TrackPage } from '@/features/public-tracking/track-page'
import { BookingTrackRedirect } from '@/features/bookings/booking-track-redirect'

/** Warms the /auth/me cache before rendering a protected route; a 401 sends the visitor to /login. */
async function requireAuth() {
  try {
    return await queryClient.ensureQueryData(getAuthControllerMeQueryOptions())
  } catch {
    throw redirect('/login')
  }
}

/** A visitor who is already logged in shouldn't see the login form again. */
async function redirectIfAuthenticated() {
  try {
    await queryClient.ensureQueryData(getAuthControllerMeQueryOptions())
    throw redirect('/bookings')
  } catch (error) {
    if (error instanceof Response) throw error
    return null
  }
}

export const router = createBrowserRouter([
  {
    path: '/login',
    element: <LoginPage />,
    loader: redirectIfAuthenticated,
  },
  // No staff session: the driver signs in on the page itself.
  { path: '/driver/:ref', element: <DriverPage /> },
  // The client link carries a random token, never the guessable ref.
  { path: '/track/:token', element: <TrackPage /> },
  // Public: the driver app's privacy policy, the address given to Apple.
  { path: '/privacy', element: <PrivacyPage /> },
  // Signed in: the Bookings board's ref, on its way to the client's page.
  { path: '/bookings/:ref/track', element: <BookingTrackRedirect />, loader: requireAuth },
  {
    path: '/',
    element: <AppShell />,
    loader: requireAuth,
    children: [
      { index: true, element: <Navigate to="/bookings" replace /> },
      { path: 'bookings', element: <BookingsPage /> },
      { path: 'bookings/:ref', element: <BookingDetailPage /> },
      { path: 'clients', element: <ClientsPage /> },
      { path: 'passengers', element: <PassengersPage /> },
      { path: 'drivers', element: <DriversPage /> },
      { path: 'vehicles', element: <VehiclesPage /> },
      { path: 'planning', element: <PlanningPage /> },
      { path: 'live-map', element: <LiveMapPage /> },
      { path: 'events', element: <EventsPage /> },
      { path: 'quotes', element: <QuotesPage /> },
      { path: 'invoicing', element: <InvoicingPage /> },
      { path: 'price-lists', element: <PriceListsPage /> },
      { path: 'vip-mg', element: <VipProvidersPage /> },
      { path: 'finance', element: <FinancePage /> },
      { path: 'settings', element: <SettingsPage /> },
      // Anything else, inside the shell so the nav and the way back survive.
      // Without it React Router renders its own developer error screen.
      { path: '*', element: <NotFoundPage /> },
    ],
  },
])
