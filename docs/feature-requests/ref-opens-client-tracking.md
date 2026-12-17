# The booking ref opens the client tracking page

Status: validated by Julien (2026-12-17).

## Goal

On the Bookings board, clicking a trip's ref opens the client tracking link
(`/track/<token>`) in a new tab. It is the same page the client gets with the
confirmation email: flight or train, ETA, and live steps.

## Scope

- **Desktop:** the ref column links to the tracking page. Before, it opened
  the booking page.
- **Phone:** the ref under the pickup time becomes the same link. It used to
  be plain text.
- **Booking page:** the eye button that opens it, until now phone-only, shows
  on desktop too, at the end of the row.
- **Trip never confirmed by email:** it has no link yet. Clicking the ref
  creates the link without emailing anyone, the same token a later
  confirmation email reuses.

## How

- `POST /api/trips/:ref/client-track-token` returns the trip's tracking
  token, creating it if needed. Any signed-in user can call it, the same as
  reading the board; there is no new permission. The token logic is shared
  with the confirmation email (`ensureClientTrackToken`).
- The ref is a plain link to `/bookings/<ref>/track`, a signed-in page that
  fetches the token and replaces itself with `/track/<token>`. It stays a
  real link (new tab, middle-click), with no popup blocker in the way.
- A cancelled or expired link shows the tracking page's own message, as it
  does for the client.

## Decisions

| Question | Answer |
|---|---|
| Which link | The client's (`/track`), not the driver's |
| Booking page on desktop | Eye button on every row |
| Phone | The ref opens the tracking page too |

There is no mockup: it reuses the phone's existing eye button and changes
link targets only.
