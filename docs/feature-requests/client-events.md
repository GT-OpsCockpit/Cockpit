# Events attached to a client

Asked by Julien on 2026-12-30. Framing presented the same day; Julien corrected the booking number, added the
overview before invoicing, then said "fais le job".

## Goal

An event used to *be* a client account (type "Events"): one account per event, one country, one period. An event is
now a record of its own, attached to an ordinary client, which can have several.

## Decisions

1. **Client account**: the type is Individual or Company only. What kind of agency it is stays in "Customer type"
   (Luxury Event Agency…).
2. **"New event"** on the Events page: name, client, and one or more places. A place is a country, an area, a start
   date and an end date. "Add" adds a place; each has its own dates.
3. **Numbers** (Julien): each client counts its own events (`CC8-E001`, `CC8-E002`), and each event counts its own
   bookings: `R-CC8-E001-26-1`, `R-CC8-E001-26-2`. The usual `R-` in front is kept, like every booking.
   A number is never reused for another event.
4. **Bookings** (Julien, on seeing the first screens): one event is ticked in the list of the Events page, and "New
   booking" takes over its client, place and dates. It replaces the "choose an event, then Confirm" row. With several
   places, the place is chosen at the top of the booking; it proposes the country, the area and the dates (Create bulk included).
   "Event" in Planning and in the filters now means: attached to an event. Another booking of that client is Daily.
5. **Overview** (Julien): once its last date is over, an event waits "To validate" on the Events page. Its overview
   shows its places, its bookings, what is unfinished, and the total. **Only once validated do its bookings appear in
   Invoicing**, under Pending, where the invoice is made as usual, in the client's name. Its "Events" tick turns the
   Client filter into an Event one, which offers the validated events.
   - Unfinished bookings are pointed out, not blocking: they reach Invoicing when completed.
   - A validated event takes no new booking. "Reopen" takes it back, as long as nothing in it is invoiced.
6. Drivers and vehicles reserved for an event are linked to the event place where they are based.
7. An event can be edited; it can be deleted (Admin) only without bookings, drivers or vehicles.
8. A start date in the past still needs the Admin role.

## Out of scope

One invoice or quote per event made automatically.

## Skipped, and by whose call

- **Mockup**: Julien asked for the job to be done directly; the real screens are shown to him before going live.
- He did not answer whether validating should create the invoice at once. The recommended option was built: it makes
  the bookings ready to invoice.

## Existing data

Production had no Events account on 2026-12-30. The migration turns any that exists elsewhere into a Company account
with one event; the numbers of its bookings do not change.
