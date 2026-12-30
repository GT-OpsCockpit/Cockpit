# Email and WhatsApp in one click

Status: **validated** by Julien on 2026-12-30, from the mockup:
https://claude.ai/artifact/5svLV4jw2dwSNVMveJyxdg

## Outcome

Twilio is off, so nothing reaches drivers by WhatsApp. The dispatcher's own
WhatsApp takes over: Cockpit sends the email and opens WhatsApp on the computer,
on the right conversation, with the message written. The dispatcher presses Enter.
Having both channels is the point (safety).

- **New job, update** (partner): one button, "Send email + WhatsApp", in the review
  window. Both carry the Confirm, Decline and tracking links.
- **Own driver**: the same review window, instead of "Dispatch to the driver?". The
  driver now gets an email too. It also opens after editing a job already sent.
- **Cancellation**, or job given to someone else: the email leaves on its own, as
  before (new for own drivers, once the job had been sent to them). A small window
  then offers to open WhatsApp.

## Decisions

- **No partner rate on WhatsApp.** It goes to the chauffeur; the email goes to the
  partner's office and keeps the rate. (Julien's correction to the mockup.)
- Cockpit cannot know whether Enter was pressed: it says "WhatsApp opened", never
  "sent", and the window stays until "Done", with "Open WhatsApp again".
- The booking is "Sent" once the email is out. If the email fails, WhatsApp does not
  open by itself: the error shows, and it can be opened by hand.
- Only a chauffeur's number or a company's **mobile** is used, never its landline.
  Without one: email only, and the window says so.
- With Twilio switched back on, the server sends the WhatsApp and none of this shows.

## Out of scope

Messages to clients and to VIP Meet & Greet companies.
