# Privacy policy of the driver app — feature request

Status: asked for by Julien on 2026-12-29 ("Oui, commence"); **wording to be validated by Julien before going online**.

## Why

Apple refuses an app without a public privacy policy, linked from its App Store page and from the app itself.

## What

- `/privacy`, public, no session: the policy in English, and in French with a button (or `/privacy?lang=fr`).
- The driver app links to it from the sign-in page and from My trips.

## Who is responsible

Julien, 2026-12-29: the trips come from the companies that use Cockpit; GT-Ops is Cockpit's creator and also one of its users. The policy therefore names the company that sends the trips as responsible for the data, GT-Ops as acting on its behalf, and GT-Ops as responsible for its own trips. Each company gets its own Cockpit on a dedicated server, fully separate from GT-Ops' (Julien, 2026-12-29), which the policy states. Each client company then needs a data processing agreement with GT-Ops (GDPR, article 28).

## Where each statement comes from

| Statement | Source |
|---|---|
| Location from 2 h before pickup until drop-off, 12 h at most, every 2 min, trail kept 30 days | `packages/shared/src/business/driver-tracking.js` (checked by `privacy-page.test.tsx`) |
| Steps keep their time and point with the booking | `TripStep`, `driver-gps-tracking.md` |
| Client sees the driver's name and progress, not the position | `public-trip.mapper.ts` |
| Code valid 5 min, session 90 days | `driver-app-sign-in.md` |
| Backups kept 14 days | `deploy/backup.sh` |
| OVH, IONOS | the production server and its `SMTP_HOST` |

Changing one of these means updating the policy and its date.

## To confirm

- No automatic deletion exists for old bookings or former drivers: the policy says they are kept as long as legal obligations require, so someone has to delete them by hand.
