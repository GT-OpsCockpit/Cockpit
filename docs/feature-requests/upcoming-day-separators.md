# Upcoming covers the whole day, gold lines between days, partner jobs billed once completed

Status: validated by Julien (2026-12-17). This supersedes the default chosen
in `bookings-today-default.md`.

## Goal

1. **Upcoming** shows every trip of the day, completed ones included, and
   then every trip to come. Until now it started at the current time, so a
   trip vanished once its pickup time had passed. Upcoming is the Bookings
   board's default again. Today stays available in the Period filter.
2. **Gold line between days.** Between two days, a gold line carries the next
   day's date in its centre, e.g. `Friday 18 December`. It shows on every
   period that spans several days, on a computer and on a phone.
3. **Partner jobs are billed only once completed.** A job given to a partner
   company with no driver picked (`directPartnerId`) used to become billable,
   and impossible to cancel, one minute after its pickup time, whatever its
   status. That rule predates the partner tracking page, on which partners
   now record their own steps. Case found: R-CC1-26-29 went to Invoicing
   while "In position". Such a job is now billable only once Completed: the
   partner taps "Job completed", or an admin closes it by hand, as for any
   sub-contracted job.

## Details

- Days are cut at midnight, Paris time, the same zone that already bounds
  Today and Upcoming (`trip-window.ts`).
- There is no line before the first day shown: the line sits between two
  days.
- Upcoming's new start (midnight today) also applies to the Planning's
  Upcoming, which uses the same window.

## Decisions

| Question | Answer |
|---|---|
| Default period | Upcoming |
| Upcoming | Today from midnight, completed trips included, plus everything after |
| Partner job billable | Only once Completed |
| Mockup | Approved |

Mockup: https://claude.ai/artifact/GrfTEZeKLiqtoJTtSSzGsq
