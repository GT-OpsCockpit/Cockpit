# Client email confirmation & secure tracking link — feature request

Status: **Validated** (Cadrage, Maquette, Challenge UX all confirmed by the requester, Julien, on 2026-12-11). Ready to implement.

Mockup: https://claude.ai/artifact/R3duWRL1JzCpYcwXCm2DkQ (booking form, email received by the client contact, tracking page active / expired).

## 1. Problem

- New bookings have **WhatsApp tracking ticked by default**, so the on-site POC gets WhatsApp updates without the dispatcher deciding it.
- The client (the account that ordered the trip) has no confirmation of their booking, and no way to follow it.
- The client tracking page `/track/:ref` is public and its address is **guessable**: refs follow `R-<client>-<yy>-<seq>`, so anyone holding one link can open the next ones (passenger name, addresses, driver, live progress).

## 2. Outcome

- WhatsApp tracking is **unticked by default** on new bookings (still available; existing bookings unchanged).
- A new **"Booking confirmation"** checkbox on the booking form. When ticked, the client contact receives an email whose **subject is the trip ref**, with a short message and a **"Track this trip" link**.
- The link carries a **random, unguessable token** created per booking. It works **until 72 hours after the end of the service**, then shows "This tracking link has expired".
- The old guessable `/track/:ref` page is **closed**.

## 3. Scope

**In scope**
- `Trip.tracking` default → `false` (schema default + booking form default).
- New `Trip.emailConfirmation` flag, `Trip.clientTrackToken` (unique, random) and `Trip.clientConfirmationSentAt`.
- Emails to the client POC email (`Client.pocEmail`), sent from the existing partner mailer (same SMTP, From and BCC):
  - **Confirmation** — on save, once (create, or the first save where the box is ticked).
  - **Updated** — automatically when a client-relevant detail changes after the confirmation went out.
  - **Cancelled** — when the booking is cancelled.
- Public, token-based tracking page `/track/:token` + API `GET /api/client-track/:token`.
- Removal of the `/track/:ref` web route.

**Out of scope**
- The content/design of the tracking page itself (unchanged apart from the expired / cancelled states).
- SMS / WhatsApp delivery of the link; translations (emails in English like the rest of Cockpit).
- The driver page `/driver/:ref` and the public `GET /api/trips/:ref` it relies on: they stay as they are until the driver app replaces that page (the driver app authenticates each driver).

## 4. Decisions (from Cadrage + Challenge UX)

| Question | Decision |
|---|---|
| Who receives the email? | The client's **POC email** (`Client.pocEmail`, the booker on the client side). |
| When is the confirmation sent? | **On save** of the booking with the box ticked. |
| Client has no POC email | **No email** — the box is unticked and disabled, with a hint to complete the client record. |
| Box ticked by default? | **Ticked when the client has a POC email**, unticked otherwise. |
| Booking changed after the confirmation | **Automatic "Updated" email** (subject `<ref> – Updated`), same link. Client-relevant = pickup date/time, pickup, drop-off, service, pax, vehicle type, passenger name. |
| Booking cancelled | **Cancellation email** (subject `<ref> – Cancelled`); the link then shows "This trip has been cancelled". A free cancellation deletes the booking, so its link shows "no longer valid". |
| Link validity | Until **72 h after the end of the service** = the "Dropped off" time; if the trip was never marked dropped off, pickup time + booked hours. |
| Email language | English, like every other Cockpit email. |
| Sending failure (SMTP down) | Never blocks the save: the booking is saved and the dispatcher gets a warning, like the WhatsApp warnings. |
| Booking moved to another customer | The former customer gets the **Cancelled** email (with the old ref) and their link stops working; the new customer gets a **confirmation** with a new link. An open tracking page hears about it (the old ref is signalled too). |
| Cancelled with a fee, then given a driver again | The client gets the **confirmation** again and the same link works again (also from the planning, `/assign`). |

## 5. Data model

`Trip`:
- `tracking Boolean @default(false)` (was `true`).
- `emailConfirmation Boolean @default(false)`.
- `clientTrackToken String? @unique` — 32 random bytes, base64url; created with the first confirmation email, never derived from the ref.
- `clientConfirmationSentAt DateTime?` — tells "send the confirmation" from "send an update".
