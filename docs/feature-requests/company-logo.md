# The company's logo under Cockpit's

Status: **validated** by Julien on 2026-12-23, from the mockup:
https://claude.ai/artifact/Urx1YcdZfzt6LnF1Su6NJL

## Outcome

- The GT-Ops logo sits under the Cockpit logo on the website (header, phone menu,
  sign-in page), in every email, on every link page (client tracking, chauffeur,
  partner, VIP), on the quote PDF, and in the Cockpit Driver app.
- **White on the grey band** (Julien's choice over gold), as drawn on white.
- **Another company** using Cockpit shows its own name, and its logo if it has one.
  One place to change: `packages/shared/src/brand/company.js` and the two logo
  files beside it. The app is a separate project, with its own `src/company.ts`.

## Out of scope

- Invoices: they carry no logo today.
- Choosing the logo from Settings: it is set once per installation.
- Phones get the logo with the next version of the app.
