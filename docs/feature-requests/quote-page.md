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
- **Number** Q1, Q2…, never reused, even once the quote is deleted.
- **Validity** 30 days by default, editable. Past it, the quote stays listed,
  marked "Expired".
- **PDF**: like the invoice, with the Cockpit logo and the company's details
  from Settings. A dispatcher makes quotes too but cannot read Settings, so the
  API hands out only what the PDF prints (`GET /quotes/issuer`).
- **Email**: a draft in the mail app, like an invoice; the PDF is attached by
  hand.
- **Rejected by Julien**: a tag on a booking that is already in a quote.
- **Out of scope**: a quote without a booking, online acceptance, turning a
  quote into an invoice.

## The clock

Moved from the left of the user's name to under it, smaller, with the date:
"Tue 22 Dec 2026 · 23:05 CET · Paris". Away from Paris time, the local line
stays above it. On a phone, under the initials, without year and zone.
