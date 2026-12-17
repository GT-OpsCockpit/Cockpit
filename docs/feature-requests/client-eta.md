# ETA at destination for the client

Status: validated by Julien (2026-12-17).

## Goal

The client's tracking email and tracking page show when the passenger is
expected at the destination. The time is given in the trip's local time.
When the client's own clock differs, their time follows in brackets.

## What it shows

- **A transfer:**
  - label `ETA at destination`;
  - value `15:40 local time (09:40 New York time)`.
- **A disposal (ASD):** no ETA. Transfers only: a disposal has no
  destination to arrive at (Julien, 2026-12-17, after the first release).
- **Same clock:** when the client's time equals the local time, only one
  time is shown: `15:40 local time`.
- **Different day:** when the client is on another calendar day, their time
  carries the date: `(01:40 19/12 Tokyo time)`.
- **No estimate:** with no drop-off, or no answer from Google, there is no
  line at all.

The estimate is the one Cockpit already computes and shows in the Bookings
list (`Trip.estimatedEndAt`): pickup, plus Google's driving time, plus a
margin.

## The client's time zone: deduced, nothing to type

Julien's call: no new field on the client card. City and country must be
enough.

1. With a city and a country, the city is geocoded (the same `GeoService`
   that finds a pickup's time zone). This tells New York from Los Angeles.
2. With no city, or a city that cannot be found, the country's default time
   zone applies (`Country.defaultTimezone`).
3. With no country either, there is no bracket: local time only.

A resolved zone is cached in memory by city and country, so Google is not
asked again for every email or page view.

## Where

1. The client confirmation email, and its Updated version: under the route
   and the flight or train block, in the text and the HTML.
2. The client tracking page (`/track/<token>`): a row under the date and
   time. It updates live with the trip.

Not on the driver or partner pages: they are for the people doing the job.

## Fixed on the way

The Updated email to the client went out before the estimate was refreshed
after an edit, so it would have carried the previous ETA. The estimate is now
refreshed first.

## Decisions

| Question | Answer |
|---|---|
| Where | The email and the client tracking page |
| Client time zone | Deduced from city and country, no new field |
| Same time as the trip | A single time, no brackets |
| Disposals | No ETA: transfers only |

Mockup: https://claude.ai/artifact/YEpLcQpxJNJ7nuieEBy29c
