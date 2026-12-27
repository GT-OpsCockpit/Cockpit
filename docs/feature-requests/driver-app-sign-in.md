# Driver app: sign-in and "My trips" — feature request

Status: **Validated** by Julien on 2026-12-14 (plan answered "ok"; colours of the app changed to Cockpit's gold and grey on 2026-12-15).

**Revised 2026-12-15** by Julien after the first version: 3 tries and 3 codes an hour (instead of 5), and cancelled trips of today and tomorrow shown in the list, greyed out and not openable. The same day, for partners (section 6): the partner's chauffeur link gets the "On the way" step and a red "Cancelled" banner, and the partner email marks the job Sent. The sections below are up to date with it.

The iPhone/Android app lives in its own repository (`GT-OpsCockpit/Cockpit-Driver`, folder `~/Cockpit Driver`). It already exists and runs against a demo server (`mock/server.mjs`). This feature adds to Cockpit the API that the app calls, so the app can run against real data.

## 1. Problem

- Drivers receive each mission as a WhatsApp link to `/driver/:ref`. Nothing identifies the driver: anyone holding a ref, or guessing the next one, sees that trip.
- The app needs a way for a driver to sign in and see **their own** missions, and only those.

## 2. Outcome ("done" looks like)

1. A driver types their email in the app, receives a **6-digit code** by email, types it, and stays signed in on that phone.
2. The app lists the driver's missions: ongoing, upcoming and completed (last 30 days), whether the driver is in-house (`Trip.driverId`) or a partner's driver on a sub-contracted trip (`Trip.partnerId`).
2b. A mission **cancelled** after it was sent to the driver stays in the list, marked "Cancelled", when its pickup is **today or tomorrow** (in the trip's time zone). Tapping it does nothing. This holds for a free cancellation (booking deleted) as for a paid one (kept as a stopped booking).
3. A mission appears **once it has been sent** to the driver (status "Transmitted": Send button in Bookings, WhatsApp to the driver, or marked by hand), not on assignment alone.
4. When the driver sees the mission in the app, it moves to **"Received"** in Cockpit, as with the WhatsApp link.
5. The driver moves the mission through Accepted → En route → Arrived → On board → Dropped, with the existing step endpoint (unchanged).
6. Access stops **at once** when the driver is deactivated in Cockpit, or the trip is reassigned to someone else (it disappears). A cancelled trip only shows its card (2b), with none of its details.
7. The app never receives prices, VAT, billing or another driver's trips.

## 3. Scope

**In scope (Cockpit API)**
- `POST /api/driver-auth/request-code {email}` → sends the code by email (`{}`), or returns `{devCode}` in development only (same rule as staff sign-in: `AUTH_DEV_OTP`, never in production).
- `POST /api/driver-auth/verify {email, code}` → `{token, driver: {id, ref, firstName, lastName, email}}`.
- `POST /api/driver-auth/logout` (Bearer token) → ends that phone's session.
- `GET /api/driver-app/trips` (Bearer token) → the driver's missions, in the same shape as the public driver view (`PublicTripEntity`, driver view), plus the flight/train/nameboard fields the app shows: `pickupIata`, `flightNumber`, `tailNbr`, `trainNumber`, `nameboard`, `nameboardUrl`. These extra fields are filled for the driver view only, never on the public client view.
- Three new tables: driver sign-in codes and driver sessions (separate from staff `OtpCode`/`Session`, which point at staff users), and the cancelled missions shown to a driver (2b). A cancellation deletes the trip's steps and its driver link, or the whole booking when free, so the card the driver sees is copied at cancellation time: ref, pickup time and time zone, addresses, passenger, pax, vehicle type, client name. In the list it comes back as a trip with `assignmentCancelled: true`, no steps, and no contact or instructions.

**In scope (app)**
- Sign out calls the logout endpoint, then forgets the session on the phone.
- Point the app at the Cockpit API instead of the demo server, and try it in the iPhone simulator.

**Out of scope**
- Android build, push notifications, live GPS, App Store / TestFlight publication (needs the paid Apple Developer account).
- Any change to Cockpit's screens.
- The WhatsApp driver link `/driver/:ref` and the public `/api/trips/:ref`, `/api/trips/:ref/notify` keep working unchanged in parallel. Closing them is a later decision, once all drivers use the app.

## 4. Decisions

| Topic | Decision | Why |
|---|---|---|
| Who can sign in | Any **active** driver with an email on file, in-house or a partner's driver | Plan validated by Julien; the 3 current drivers all have one |
| Email matching | Trimmed, case-insensitive | Driver emails were typed by hand over time |
| Unknown or inactive email | Clear message: "No active driver with this email address. Contact dispatch." (404) | Drivers aren't technical; a silent "code sent" on a typo would leave them waiting. Trade-off: it tells a stranger whether an email is a driver's. **For Romain's review.** |
| Same email on two active drivers | Refused with "contact dispatch" (409) | The email is not unique in the database; none today |
| Code | 6 digits, valid 5 minutes (same as staff sign-in, one shared definition); **3 wrong tries** then a new code is needed (staff sign-in keeps 5) | Julien, 2026-12-15 |
| Code requests | At most **3 codes per driver per hour** (429 beyond) | Julien, 2026-12-15; no password in front of the code, so this caps guessing |
| Session | Random 256-bit token, kept on the phone, valid 90 days, checked on every call against the driver still being active | Drivers shouldn't retype a code each shift |
| Which trips | Assigned to that driver (`Trip.driverId`, or `Trip.partnerId` for a partner's driver), status Transmitted reached, not cancelled (Stop), pickup from 30 days ago onwards | Plan validated by Julien |
| Cancelled trips | Shown only if the driver had been sent the trip (Transmitted), pickup today or tomorrow in the trip's time zone (UTC when it has none, as in the WhatsApp messages); greyed "Cancelled" card, not openable; copies older than a few days are cleaned up | Julien, 2026-12-15 |
| Reassigned trips | Disappear from the first driver's list (not shown as cancelled) | Plan validated by Julien; reassigning is not cancelling the booking |
| "Received" | Stamped when the trip list is fetched (the app only reads the list) | Same meaning as opening the WhatsApp link |

No mockup: no Cockpit screen changes, and the app's screens already exist.

## 6. Partners: the chauffeur link

Partners don't all use the app, and Julien doesn't want to register every partner driver. The partner email already carries a **"Chauffeur booking status tracking"** link (signed, unguessable, forwardable to whoever drives, no account needed): a web page with the trip, Google Maps buttons, the steps, and the live position. Decided by Julien on 2026-12-15:

- **Same steps as the app**: Confirmed → **On the way** (added) → In position → Pax on board → Job completed.
- **Reassigned** to another partner: the link stops working ("no longer valid"), as before.
- **Cancelled** (free or paid): the link shows the trip under a **red "Cancelled" banner**, with no buttons. The card is the copy kept at cancellation (section 3), found by the ref and the key the link was signed with; it is cleaned up two days after the pickup, after which the link reads "no longer valid".
- **Partner's driver registered in Cockpit**: sending the partner email (assigned or updated) marks the job **Sent**, so that driver also gets the mission in the app; otherwise only the link. Before, an assignment email left the status to be set by hand (an update email already marked it Sent).

## 5. Tests

- API e2e (`apps/api/test/driver-app.e2e-spec.ts`): sign-in happy path; unknown / inactive email; wrong code, 3 tries; code request limit of 3; trips list shows only sent, own, non-cancelled trips without price fields and stamps Received; a partner's driver sees their sub-contracted trip; cancelled trips (free and paid) of today and tomorrow come back as cards, not those of later days nor those never sent; access cut after deactivation and after reassignment; logout; staff session cookie does not open driver routes and the driver token does not open staff routes.
- Unit (`public-trip.mapper.spec.ts`): the new flight/nameboard fields only in the driver view.
- API e2e (`apps/api/test/partner-chauffeur-link.e2e-spec.ts`): the five steps, On the way included; the red Cancelled banner after a paid or free cancellation, and no step accepted; "no longer valid" after reassignment; the partner email marks the job Sent and puts it in a registered partner driver's app.
- App: a cancelled card shows "Cancelled" and opens nothing (checked in the simulator).
