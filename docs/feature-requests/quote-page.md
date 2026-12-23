# Quote page, and the clock under the user's name

Status: validated by Julien (2026-12-22). Mockup:
https://claude.ai/artifact/2wU8MUVpSiZfNDiY9nyPf8

## Goal

Turn bookings already in Cockpit into a quote for the customer: tick them,
create the quote, get its PDF, open an email draft.

## Decisions

- **Bookings offered**: neither cancelled nor invoiced, from today on by
  default; the dates can be changed. Events accounts included. One without a
  price is listed as "No price" and cannot be ticked.
- **One quote, one account**: a customer or an Event, never a mix. The API
  refuses it too, and refuses a quote rather than dropping a booking from it.
- **Same calculation as an invoice**: VAT, VIP Meet & Greet, extras.
- **Frozen**: lines and totals are stored on the quote. A later change to a
  booking, or its deletion, does not touch it.
- **No effect on the bookings**: they stay editable and billable.
- **Number** `Q-<account>-Q001` (2026-12-23), counted per account: Q-CC11-Q001,
  Q-CC11-Q002… Never reused, even once the quote is deleted. The one quote made
  before that, Q1, keeps the number it may have been sent under.
- **Net or gross** (2026-12-23), chosen when creating, gross by default. Gross
  prints net, VAT and gross. Net prints net amounts with each line's VAT rate and
  "Prices excluding VAT". No choice when no line has VAT: both are the same.
- **VAT follows the place** (Julien, 2026-12-23): French VAT on a service in
  France (Monaco included), none abroad — the rule bookings already follow, so
  nothing is asked. "No VAT" ticked on a booking still holds.
- **Validity** 30 days by default, editable. Past it, the quote stays listed,
  marked "Expired".
- **PDF**: like the invoice, with the Cockpit logo and the company's details
  from Settings. A dispatcher makes quotes too but cannot read Settings, so the
  API hands out only what the PDF prints (`GET /quotes/issuer`).
- **Email**: a draft in the mail app, like an invoice; the PDF is attached by
  hand.
- **Rejected by Julien**: a tag on a booking that is already in a quote.
- **English only** (2026-12-23): the legal VAT mention, and Net / Gross instead of
  HT / TTC, on invoices, quotes, Excel, emails and screens.
- **Out of scope**: a quote without a booking, online acceptance, turning a
  quote into an invoice.

## The clock

Moved from the left of the user's name to under it, smaller, with the date:
"Tue 22 Dec 2026 · 23:05 CET · Paris". Away from Paris time, the local line
stays above it. On a phone, under the initials, without year and zone.
