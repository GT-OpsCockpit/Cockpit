# VIP Meet & Greet: telling the companies when a booking changes

A VIP company was emailed the request, and never told when the service was no longer needed.

- **M&G unticked on a saved booking**: a popup asks to confirm. "No" keeps it ticked. "Yes" unticks it, and once the booking is saved the cancellation email opens as a draft to review and send. Discarding it warns that the company still expects the service.
- **Another VIP company chosen, or the airport changed so that the company no longer applies**: the same draft opens after the save, for the former company.
- **M&G ticked, or moved to another company, on an existing booking**: the request to the new company opens after the save, as on a new booking (after the former company's cancellation, when there is one).
- **Booking cancelled** (free or with a fee): the VIP company is emailed at once, like the partner. A failed email is reported; the cancellation goes through.
- Only a company that was **sent the request** is told. The former validation link stops working in every case.
- The address always comes from the VIP company's own record; dispatch is copied, as on the request.

API: `PUT /api/trips/:ref` returns `vipCancellation` (the draft) and `POST /api/trips/:ref/vip-cancellation` sends it.
