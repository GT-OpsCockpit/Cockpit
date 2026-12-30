/**
 * Where an event stands (docs/feature-requests/client-events.md). It lasts from
 * the first day of its first place to the last day of its last one; once over it
 * waits for its overview to be validated, which lets its bookings be invoiced.
 *
 * Plain JS (not .ts) for the same reason as validation/email.js.
 */

/** First and last day over every place, as YYYY-MM-DD. */
export function eventDates(event) {
  const days = (key) => event.places.map((p) => new Date(p[key]).toISOString().slice(0, 10)).sort();
  return { start: days('startDate')[0], end: days('endDate').at(-1) };
}

/** `today` is the reference day, as YYYY-MM-DD. */
export function eventStatus(event, today) {
  if (event.validatedAt) return 'VALIDATED';
  const { start, end } = eventDates(event);
  if (end < today) return 'TO_VALIDATE';
  return start > today ? 'UPCOMING' : 'ONGOING';
}
