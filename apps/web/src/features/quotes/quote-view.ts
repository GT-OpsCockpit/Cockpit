import { DateTime } from 'luxon'
import type { QuoteEntity } from '@cockpit/shared/api'
import { PARIS_ZONE } from '../bookings/trip-display'

// docs/feature-requests/quote-page.md

export interface QuoteFilters {
  /** A customer or an Event: both are accounts. */
  clientRef: string
  dateStart: string
  dateEnd: string
}

const VALIDITY_DAYS = 30

const todayParis = () => DateTime.now().setZone(PARIS_ZONE)

/** From today on: a quote is mostly for rides to come. */
export const defaultQuoteFilters = (): QuoteFilters => ({ clientRef: '', dateStart: todayParis().toISODate()!, dateEnd: '' })

export const defaultValidUntil = () => todayParis().plus({ days: VALIDITY_DAYS }).toISODate()!

/** The quote still holds on its last day. */
export const isExpired = (quote: Pick<QuoteEntity, 'validUntil'>) => quote.validUntil.slice(0, 10) < todayParis().toISODate()!

/** A stored instant or day as a quote prints it: "21 Jan 2027". */
export const quoteDay = (iso: string) =>
  // A bare day is stored at midnight UTC, which is the same day in Paris.
  DateTime.fromISO(iso).setZone(PARIS_ZONE).setLocale('en-GB').toFormat('dd LLL yyyy')

/** How many bookings it covers — a booking makes several lines with a VIP M&G or an extra. */
export const bookingCount = (quote: Pick<QuoteEntity, 'lines'>) => new Set(quote.lines.map((l) => l.ref)).size
