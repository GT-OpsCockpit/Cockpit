# Flight or train on the tracking links

Status: validated by Julien (2026-12-17).

## Goal

The tracking pages show only the pickup date and time. Nobody reading them can
tell which flight or train the trip is tied to. Add a block under the time
that says whether it is a flight or a train and whether it is an arrival or a
departure. For a private jet, the block also shows the tail number and the FBO.

## Scope

All three tracking pages:

1. the client tracking link (`/track/<token>`, `track-page.tsx`);
2. the driver link (`/driver/<ref>`, `driver-page.tsx`);
3. the partner tracking page (`/api/partner-links/<ref>/track`, `chauffeur-page.util.ts`).

What the block says:

| Booking | Block |
|---|---|
| Pickup at an airport, commercial flight | ✈ Arrival · Flight — `AF 1234 · CDG` |
| Drop-off at an airport, private jet | ✈ Departure · Private jet — `Tail F-HXYZ · LBG`, then `FBO: <address>` |
| Pickup at a train station | 🚆 Arrival · Train — `TGV 6201`, then the train remark (`Coach 12`) |
| No airport and no train | no block, page unchanged |

Rules:

- The direction is worked out from the booking. A pickup airport code means
  Arrival; otherwise a drop-off airport code means Departure. An
  airport-to-airport trip counts as an arrival, like the VIP email
  (`vipDirection`).
- With no airport code (an address the geocoder could not name), the block
  shows no direction rather than a guess: `✈ Flight — AF 1234`.
- The train block only exists for a pickup at a station (see
  `trip-form-rules.ts`), so a train is always an Arrival.
- A private jet is a booking with a tail number and no flight number. Flight
  number and tail are mutually exclusive in the form.
- Everyone sees everything, the client included: the flight number or tail,
  the FBO, and the train number and its remark (Julien's choice).

## Out of scope

- Live flight status (delays, landing).
- Emails: the partner email already lists the flight, tail and FBO.
- The booking form.

## Design

- Mockup: https://claude.ai/artifact/4ZP3AQcTGzDpqKxmxK51XZ
- The block is a gold-edged box right under the date and time, so the driver
  reads "14:35 – arrival of AF 1234" in one go.
- The pages stay in English, like the rest of them.

### Decisions

| Question | Answer |
|---|---|
| Which pages | All three: client, driver, partner |
| Tail and FBO visible to the client | Yes, everything |
| Train remark | Shown everywhere |
| Mockup | Approved as is |

## Implementation notes

- One source: `apps/api/src/trips/travel-info.util.ts` builds the block's
  text, `{ label, main, detail }`.
- The web pages read it from `PublicTripEntity.travel`. The partner page reads
  it from `ChauffeurView.travel`.
