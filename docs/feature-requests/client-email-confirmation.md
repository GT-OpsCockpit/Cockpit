# Client email confirmation & secure tracking link — feature request

Status: **Validated** (Cadrage, Maquette, Challenge UX all confirmed by the requester, Julien, on 2026-12-11). Ready to implement.

**Revised 2026-12-14** by Julien after the first release (section 6): the recipients, the boxes' default state and a separate accounting email. The sections below are up to date with it.

Mockup: https://claude.ai/artifact/R3duWRL1JzCpYcwXCm2DkQ (booking form, email received by the client contact, tracking page active / expired).

## 1. Problem

- New bookings have **WhatsApp tracking ticked by default**, so the on-site POC gets WhatsApp updates without the dispatcher deciding it.
- The client (the account that ordered the trip) has no confirmation of their booking, and no way to follow it.
- The client tracking page `/track/:ref` is public and its address is **guessable**: refs follow `R-<client>-<yy>-<seq>`, so anyone holding one link can open the next ones (passenger name, addresses, driver, live progress).

## 2. Outcome

- WhatsApp tracking is **unticked by default** on new bookings (still available; existing bookings unchanged).
- A new **"Booking confirmation"** checkbox on the booking form. When ticked, the client receives an email whose **subject is the trip ref**, with a short message and a **"Track this trip" link**.
- The link carries a **random, unguessable token** created per booking. It works **until 72 hours after the end of the service**, then shows "This tracking link has expired".
- The old guessable `/track/:ref` page is **closed**.

## 3. Scope

**In scope**
- `Trip.tracking` default → `false` (schema default + booking form default).
- New `Trip.emailConfirmation` flag, `Trip.clientTrackToken` (unique, random) and `Trip.clientConfirmationSentAt`.
- Emails to the account's main email (`Client.email`) and to the POC picked on the booking (`Trip.pocEmail`), sent from the existing partner mailer (same SMTP, From and BCC):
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
| Who receives the email? | The account's **main email** (`Client.email`), **and the POC** when one of the customer's points of contact is picked on the booking and has an email (`Trip.pocEmail`). The POC is optional. One separate email each; a single one when both are the same address. Never the accounting email. |
| When is the confirmation sent? | **On save** of the booking with the box ticked. |
| No address at all (no main email, no POC with an email) | **No email** — the box is unticked and disabled, with a hint to complete the customer record. With a POC email only, the POC alone is emailed. |
| Box ticked by default? | **Never**, like the WhatsApp tracking box: the dispatcher ticks it. Picking another customer unticks it. |
| Booking changed after the confirmation | **Automatic "Updated" email** (subject `<ref> – Updated`), same link. Client-relevant = pickup date/time, pickup, drop-off, service, pax, vehicle type, passenger name. |
| POC changed after the confirmation | The new POC gets the **confirmation** (same link); the former one gets nothing more. |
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

`Trip.pocEmail` (existing column): the email of the contact picked in "POC Name", stored with the booking like `pocPhone`; empty when no contact was picked.

`Client.accountingEmail String?`: see below.

## 6. Revision of 2026-12-14

Why: the first release emailed `Client.pocEmail`, a legacy field the customer form no longer shows, so the box stayed disabled for customers whose contacts were filled in properly.

Asked by Julien:
- the confirmation goes to the account's main email, and also to the POC if one is picked on the booking (it may stay empty);
- a new **"Accounting email"** on the customer account, used for accounting only;
- both boxes (WhatsApp tracking, Booking confirmation) start unticked.

Design decisions taken with it:
- The invoice email draft goes to the accounting email when there is one, else to the main email as before.
- No mockup: one more field on an existing form, and the hint under the box now lists the addresses.
- A POC left empty is saved under a default name (the account's or the passenger's). That name is never used to find an address: only a contact actually picked is emailed.
- The POC being optional, a POC phone is now required only when WhatsApp tracking is ticked (it used to be required on every booking).
- Bookings made from Events follow the same boxes. "Create" used to ignore Booking confirmation, and "Create bulk" forced WhatsApp tracking on (a legacy rule, dropped here).
