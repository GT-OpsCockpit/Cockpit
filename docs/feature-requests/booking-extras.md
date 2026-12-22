# Extras on a booking, with a partner payout under each

Status: validated by Julien (2026-12-22).
Mockup: https://claude.ai/artifact/2CGdDM7YWzkVy6V4jvhezP

## Goal

Bill extras (waiting time, a child seat, any other service) on top of a
booking, and record what the partner is paid for each one.

## The form (Pricing section)

- An **Extra** checkbox opens a line: free-text description, Qty, Unit price,
  Net / Gross switch, VAT (10 %, 20 % or 0 %) and a ✓ that validates it. The ✓
  stays grey while the line is incomplete.
- Once every open line is validated, an **Add** button opens another line. A
  validated line can be edited or removed.
- Under each extra, when the booking is sub-contracted, a **Partner payout**
  checkbox opens the same line in italics. Description, Qty and VAT are copied
  from the extra; only the price is left to type.
- A line left open blocks the save: validate it or remove it.
- VAT starts at 10 %, or 0 % when the booking itself carries no VAT.

## Currency (validated by Julien, 2026-12-22)

- An extra is typed in the currency chosen for the booking's own price, and its
  payout in the one chosen for the Partner rate: in Japan, USD and JPY. The
  line shows its euro equivalent, at the rate of the day.
- As for the booking's price, only euros are stored: the invoice and the
  Partner log export stay in euros, and a reopened booking shows euros.
- No mockup: the line keeps its layout.

## Where the amounts go

| | Extra | Partner payout |
|---|---|---|
| Invoice (total, PDF, Excel) | its own line under the booking, as the VIP Meet & Greet | never |
| Invoicing tab, Customer export, Finance | added | — |
| Margin | added to the retail net | added to the partner net |
| Booking page, form and Partner log export | — | added to the partner rate, net or gross as that rate is quoted |
| Cash to collect, in our own driver's message | added, gross | — |
| Emails, tracking pages | not shown | not shown |

Saving an extra or a payout emails nobody, and the partner's mission email is
unchanged (Julien, 2026-12-22).

## Rules

- An extra or a payout is a price: changing one needs `trip:edit-price`, and
  the admin's password once the trip is Completed or invoiced.
- A PUT that leaves `extras` out keeps them, so older callers erase nothing.
- Duplicate / Return does not copy the extras: they belong to the job done.
- Not offered in the Events bulk creation; add them on the booking afterwards.
