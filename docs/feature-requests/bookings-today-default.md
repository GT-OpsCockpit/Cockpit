# Bookings board opens on Today

Status: validated by Julien (2026-12-17), then superseded the same day by
`upcoming-day-separators.md`: Upcoming now covers the whole of today and is
the default again.

## Goal

The Bookings board opened on "Upcoming", which hides a trip as soon as its
pickup time has passed. A morning trip vanished from the list while still
in progress, or just completed. The board now opens on **Today**: every trip
of the day, from midnight to midnight Paris time. **Upcoming** remains
available in the Period filter.

## Scope

- Bookings board only: its default period, with Today first in the list.
- The Planning keeps its own Upcoming default, and its filter is unchanged.

## Decisions

| Question | Answer |
|---|---|
| Change Upcoming, or a new default? | "Faire un filtre (qui est le filtre de base) Today, et Upcoming devient un autre filtre" (Julien) |

## Tests

- `apps/web/src/features/bookings/trip-views.test.ts`: the untouched bar asks
  for `today`.
- `apps/web/e2e/bookings-today.spec.ts`: a trip booked for midnight today,
  with a driver, shows by default and leaves under Upcoming.
- Specs that book days ahead now switch to Upcoming
  (`showUpcomingBookings` in `e2e/helpers.ts`).
