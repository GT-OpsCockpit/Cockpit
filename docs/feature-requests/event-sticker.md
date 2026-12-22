# Sticker on an Event booking

Validated with Julien on 2026-12-22. Mockup: https://claude.ai/artifact/5s6QiQdjVHcKFHph1AUi6e

## Goal
An Event client is an agency following many cars at once. Each car carries a
sticker; the booking has to show it so the agency matches a tracking link or an
email with the right car.

## What is included
- A free-text, optional **Sticker** (12 characters at most) on bookings of an
  **Event** client only, right after Pax Name and Pax nb.
- Shown on: the bookings list, next to the passenger; the driver's page and
  message; the partner's email; the client tracking page (first line); the
  client's emails, in the text **and in the subject** ("R-EV4-26-7 – Sticker A12").
- Bookings created in bulk all get the same sticker. A duplicate or a return keeps it.
- Changing it offers to notify the driver, the partner and the client, like a
  change of passenger.
- On the invoice (PDF and Excel detail), next to the passenger (added by Julien during the build).

## Vehicle type
Asked by Julien in the same change, for every booking: the vehicle type booked is
shown wherever the booking is. It was missing from the client's emails, the VIP
Meet & Greet email and the bookings list on a phone.

## Decisions
- No warning on a sticker used twice: one car can do several jobs.
- The client sees it: first planned as internal, changed at Julien's request.
