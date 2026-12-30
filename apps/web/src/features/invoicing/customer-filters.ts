import type { InvoiceEntity } from '@cockpit/shared/api'

export interface CustomerFilters {
  /** Client and Event selects are mutually exclusive: an event already names its client. */
  eventsMode: boolean
  clientRef: string
  eventRef: string
  dateStart: string
  dateEnd: string
  refPo: string
  passenger: string
}

export function defaultCustomerFilters(period: { start: string; end: string }): CustomerFilters {
  return {
    eventsMode: false,
    clientRef: '',
    eventRef: '',
    dateStart: period.start,
    dateEnd: period.end,
    refPo: '',
    passenger: '',
  }
}

/**
 * Invoiced: NOT trip-level — one row per invoice, filtered by the same
 * Client/Event + Ref/PO, but by **period overlap** rather than strict
 * containment (an invoice spanning June-August still matches a July search)
 * — mirrors invoicing.html:306-322.
 */
export function applyInvoiceFilters(invoices: InvoiceEntity[], filters: CustomerFilters): InvoiceEntity[] {
  const refPo = filters.refPo.trim().toLowerCase()

  return invoices
    .filter((inv) =>
      filters.eventsMode
        ? !filters.eventRef || inv.trips.some(({ trip }) => trip.event?.ref === filters.eventRef)
        : !filters.clientRef || inv.client.ref === filters.clientRef,
    )
    .filter((inv) => !filters.dateStart || !inv.periodEnd || inv.periodEnd.slice(0, 10) >= filters.dateStart)
    .filter((inv) => !filters.dateEnd || !inv.periodStart || inv.periodStart.slice(0, 10) <= filters.dateEnd)
    .filter((inv) => !refPo || (inv.refPo ?? '').toLowerCase().includes(refPo))
}
