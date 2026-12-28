# Driver GPS: a position with each step, and drivers on a mission on a live map — feature request

Status: **Validated** by Julien on 2026-12-15 ("Oui, code-le"), implemented the same day on branch `feature/driver-gps-tracking`.

Mockup: https://claude.ai/artifact/MktEyeYvb78ufpHqB6baZe (two screens: Live map, booking steps with GPS; Cockpit's menu and layout are indicative only).

Builds on `driver-app-sign-in.md` (driver app sign-in, the partner chauffeur link). The iPhone app lives in `GT-OpsCockpit/Cockpit-Driver`.

## 1. Problem

- Dispatch only knows **when** a driver validated each step, not **where** they were: no proof in a dispute ("I was at the terminal at 10:21"), nothing to check a doubtful step.
- Dispatch cannot see where drivers on a mission are, so a late or lost driver is noticed only when the client calls.
- The partner chauffeur page already tells the chauffeur that their position "is shared with the dispatch team" and sends it to Cockpit every 10 s, but Cockpit keeps it only in memory, loses it on restart and **shows it nowhere**.

## 2. Outcome ("done" looks like)

1. **A point with each step.** When the driver validates a step (Accepted, On the way, In position, Pax on board, Job completed), in the app or on the partner chauffeur page, the phone's position is sent with it and stored on that step. No position (refused, no signal, older phone) → the step is recorded anyway, marked "No GPS".
2. **On the booking page**, each step shows its time as today plus a map emoji link (🗺️) to its point, or "No GPS"; beside it, the driver's **trail** on a map, with the step points.
3. **Tracking during the mission.** The app sends the driver's position, **even in the background**, while a mission is in progress: the trip is **Accepted** and pickup is **less than 2 hours away**, until **Job completed** or the trip is cancelled or reassigned. Then it stops by itself. Never outside a mission. (Julien, 2026-12-15: "pendant la mission dès que la course est accepted", with the 2 h window to avoid tracking a driver at home the evening before.)
4. **Partner chauffeur page:** same window and same rate (every 2 minutes, instead of every 10 s today), but a web page can only send while it is open on screen (no background tracking in a browser). Its positions are now stored and shown like the app's.
5. **Live map**, a new page in Cockpit's menu: every driver on a mission (as in 3) on a map, and beside it the list with booking ref, current step, pickup, and the age of the last position. Refreshes on its own (every 30 s).
6. **Alerts on the Live map:**
   - App driver with no position for **10 minutes** → orange, "No position for N min".
   - App driver whose phone refuses location → red, "Location turned off on the phone · call driver" (the app reports it).
   - Partner chauffeur (web link): **last position in grey, never an alert** (they are not required to keep the page open).
7. **Retention:** the step points stay with the booking (like the step times); the full trail is **deleted after 30 days**.
8. **In the app,** when location is refused or turned off during a mission, a red banner explains why it is needed and opens the phone's settings. Steps still work (Apple refuses apps that block their main use on a permission).

## 3. Scope

**In scope**
- Cockpit API: position on the step endpoints (`POST /api/trips/:ref/notify`, the partner `…/track/step`), a position endpoint for the app (driver session), storing positions, the Live map data, the 30-day clean-up.
- Cockpit web: Live map page (menu entry), 🗺️/"No GPS" and trail on the booking page.
- Driver app (iOS): location permission ("While using", then "Always" for the background), sending positions during the mission window, the red banner, the step position.
- Partner chauffeur page: position with each step, the 2 h window, positions stored.

**Out of scope (for now)**
- Tracking outside a mission; Android (the app is iOS first); automatic lateness alerts (ETA vs pickup); showing the position to the client (the client tracking page `/track` is unchanged); history beyond 30 days.

## 4. Decisions

| Question | Decision | By |
|---|---|---|
| When tracking starts | Accepted **and** < 2 h before pickup | Julien |
| Where to see drivers | Both: Live map page and the booking page | Julien |
| Retention | Step points kept with the booking; trail 30 days | Julien |
| Partner chauffeurs on the map | Last position in grey, no alert | Julien |
| Alert delay (app drivers) | 10 minutes without a position | Julien |
| Forcing location | Not possible on iPhone; banner in the app + red on the Live map instead | Julien (2026-12-15, after explanation) |
| Map in Cockpit | Leaflet with OpenStreetMap tiles, the same free fallback Cockpit already uses for addresses (no new key, no cost at dispatch volumes) | Claude (technical default) |
| Background location in the app | `@capacitor-community/background-geolocation` 2.x (free, Capacitor 9) | Claude (technical default) |
| Sending rate | One position every **2 minutes** at most (battery) | Julien |
| Map link on each step | A 🗺️ emoji, not the word "Map" | Julien |

## 4b. Details settled while coding

- **A mission never completed** stops being tracked 12 h after pickup (`MISSION_MAX_AFTER_PICKUP_MS`), so a forgotten "Job completed" does not track a driver for ever.
- **APP or LINK on the Live map:** a driver is shown as an app driver (orange/red alerts) when their last position came from the app or they are signed in to it; otherwise as a tracking-link chauffeur (grey). An in-house driver on the WhatsApp link is therefore grey too, including once signed in there (`DriverSession.viaLink`).
- **iPhone limit:** an app cannot wake itself at a given time. Tracking starts when the driver opens the app inside the window, or validates a step there (both usual); if neither happens, the Live map shows them orange after 10 minutes, so dispatch can call.
- The partner page used to keep positions in memory only and show them nowhere; they are now stored like the app's. Its error message also showed "Error 400" instead of the API's message (it read the wrong field): fixed.
- Rules in one place: `packages/shared/src/business/driver-tracking.js` (window, 2 min, 10 min, 30 days). The app, in its own repository, receives the window with each trip (`trackingFrom`, `trackingUntil`) and keeps a copy of the 2-minute rate.

## 5. Points for Romain's review

- Positions are personal data of the drivers: stored only during the mission window, trail deleted after 30 days, visible only to signed-in staff.
- The app's position endpoint uses the driver session (`DriverSessionGuard`), and only for a trip of that driver in its mission window.
- The partner page's position endpoint keeps its signed-link check.

## 6. Tests (to write first)

- API e2e: a step with a position stores it; without, "No GPS"; a position outside the window or for another driver's trip is refused; Live map lists only drivers on a mission, with the 10-min alert, location-off and partner-grey states; the trail is gone after 30 days; staff only.
- Web (Playwright): the Live map shows the drivers and alerts; the booking page shows 🗺️/"No GPS" and the trail.
- App: the mission window rule (unit), the banner when location is refused.
