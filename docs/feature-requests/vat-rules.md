# VAT rules by country — feature request

Status: **Draft — Stage 1 (Cadrage) awaiting the requester's confirmation.** Nothing here is implemented yet. Mockup / Challenge UX / Implementation stages have not started.

Requester: Julien. Compiled: 2026-12-02.

Machine-readable rule table: [`vat-rules-by-country.json`](vat-rules-by-country.json) (same data as §6, ready to seed a table or a shared constant).

> Not legal advice. Every rate below comes from a cited source (mostly the EU Commission's TEDB database, situation 2026-07-01). Rows marked **to verify** must be confirmed by an accountant before Cockpit uses them to issue an invoice.

## 1. Problem

Cockpit bills every trip as if it were taxed in France: the retail price is treated as VAT-included at `DEFAULT_VAT_RATE_PERCENT` (10 %) and split net / VAT on the invoice.

That is wrong for any trip driven outside France. French VAT law locates a passenger-transport service **where the kilometres are driven** (CGI art. 259 A, 4°; EU VAT Directive art. 48), whoever the client is (company or individual, French or foreign). So a Rome → Fiumicino trip carries **no French VAT**, but it usually carries **Italian VAT** instead.

The in-progress `noVat` work on `feature/partners-whatsapp-assign` (uncommitted: `Trip.noVat`, `PassengerRoute.noVat`, `PriceListEntry.noVat`, migration `20261202000000_no_vat`, `invoiceNet` / `NO_VAT_MENTION` in `pricing.js`) solves half of this: it stops French VAT being shown. **It does not handle the foreign VAT that is still due on most foreign trips sold to individuals.** For example, a VTC trip in Italy sold to a private client owes 10 % Italian VAT; a bare "No VAT" flag would under-declare it.

## 2. Outcome (what "done" looks like)

- Each trip's VAT treatment is derived from **where it is driven** (`Trip.countryCode`, already in the schema) and, where it matters, **who the client is** (business with a VAT number vs individual: `Client.vatNumber`, already in the schema).
- The invoice shows the right rate (French 10 %, or the foreign country's rate, or exempt) and the right legal mention.
- Trips whose country rule is still **to verify** are flagged to the dispatcher rather than silently billed.
- A report lists the foreign VAT collected per country and quarter, to feed the OSS return (EU) or the local returns (UK, Switzerland…).

## 3. Scope (proposed — to confirm)

**In scope**
- A per-country VAT rule table (§6), seeded from the JSON file.
- Automatic selection of rate + legal mention on each trip from its country, with a manual override (the in-progress `noVat` flag becomes one of the override values instead of a standalone boolean).
- Invoice: per-line rate and mention; totals split by rate.
- A "foreign VAT collected" export per country / quarter.

**Out of scope (proposed)**
- Cockpit filing anything with any tax authority (OSS, HMRC, Swiss AFC…): it only produces the figures.
- Multi-currency (ADR-0003 stands: everything stays in EUR).
- Proration of a single cross-border trip by kilometres (rare; handled by manual override in v1).
- Travel-agency margin scheme (CGI art. 266, 1-e), only relevant if the company is legally a travel agency.
- US sales tax (state-by-state, mostly not applicable; see §5).

## 4. Assumptions

1. The company issuing Cockpit invoices is **established in France** and sells trips **in its own name** (principal), including sub-contracted ones (CGI art. 256, V: it is then treated as supplying the transport itself).
2. Trip prices in Cockpit are **VAT-included retail prices** (current behaviour of `retailNet`).
3. `Trip.countryCode` is the country where the trip is driven, and a trip is driven in one country only.
4. Monaco is part of the French VAT territory, so a Monaco trip is billed exactly like a French one.

## 5. The rules, compiled

### 5.1 Where is the trip taxed? (French side, applies to every country)

| Situation | Rule | Legal basis |
|---|---|---|
| Trip driven entirely in France or Monaco | French VAT, 10 % | CGI art. 279, b quater |
| Trip driven entirely abroad | **No French VAT**. The other country's rules apply | CGI art. 259 A, 4° (Directive 2006/112/EC art. 48) |
| Cross-border trip | French VAT only on the French kilometres, pro rata | CGI art. 259 A, 4° |
| Road transport of foreign travellers in transit through France (abroad → abroad) | Exempt in France, strict conditions | CGI art. 262, II-10° |
| Driver / company under the small-business scheme | No VAT at all, mention "TVA non applicable, art. 293 B du CGI" | CGI art. 293 B |

Client status (company or individual, French or foreign) does **not** change the place of taxation for passenger transport. This differs from most other services, which follow the B2B "customer's country" rule of CGI art. 259, 1°.

### 5.2 Who pays the foreign VAT?

| Trip country | Client = individual, or business without a local VAT number | Client = business registered for VAT in that country |
|---|---|---|
| Other EU country | **The company does**, via the **OSS one-stop shop (Union scheme)**, declared quarterly from impots.gouv.fr. No local registration needed. Once registered, *all* EU B2C sales taxable abroad must go through OSS | Often the client, by reverse charge, but **it depends on each country's option** (Directive art. 194). To verify per country |
| United Kingdom | The company, with a UK VAT registration **from the first £** (non-established taxable person, no threshold). No OSS | Same unless HMRC reverse charge applies; to verify |
| Switzerland | The company, with a Swiss VAT registration as soon as its **worldwide** taxable turnover reaches CHF 100,000 (+ Swiss fiscal representative) | Same |
| UAE (Dubai) | Nothing: local passenger transport is **exempt** (Federal Decree-Law 8/2017 art. 46). Exception: transport reserved to a closed group (employees, hotel guests) is 5 % | Same |
| Israel | The company, with a local registration + local representative, 18 %. **Treatment for a foreign VTC operator not confirmed**: to verify with a local adviser | To verify |
| United States | No VAT. State sales tax only where the state taxes chauffeured transport (e.g. New York taxes limousines / black cars, not taxis; New Jersey repealed its limousine tax in 2017). Plus local per-trip fees in some cities | Same |

### 5.3 Invoice mentions (proposed wording)

| Case | Mention on the invoice line |
|---|---|
| France / Monaco | Normal French invoice, VAT 10 % |
| Foreign trip, foreign VAT charged by the company (OSS or local registration) | "Prestation située en {pays} – art. 259 A, 4° du CGI – TVA {pays} {taux} %" |
| Foreign trip, exempt in that country | "Prestation située hors de France – art. 259 A, 4° du CGI – exonérée de TVA en {pays}" |
| Foreign trip, reverse charge by the business client | "Autoliquidation" + client's local VAT number |
| Small-business scheme | "TVA non applicable, art. 293 B du CGI" |

The in-progress `NO_VAT_MENTION` ("VAT not applicable – article 259 A, 4° of the CGI") is only correct when no VAT is due anywhere (exempt country, or the client self-accounts). It must not be used on a B2C trip in a country that taxes it.

## 6. Per-country table (VTC trip sold to an individual)

Source: EU Commission TEDB, category "Transport of passengers and their accompanying luggage", situation 2026-07-01 (2026-01-01 for CY, EL, PT), queried 2026-12-02, unless stated. TEDB itself warns that AT, BE, CZ, DE, HR, IT, MT, NL, PL, SE, SI have not filled in all their service codes, so for those countries **the absence of a reduced rate in TEDB is not proof there is none.** TEDB rarely distinguishes taxi from VTC, so where a reduced rate is listed for taxis only, the VTC rate is marked to verify.

| Code | Country | Standard | VTC | Confidence | Note |
|---|---|---|---|---|---|
| FR | France | 20 | 10 | confirmed | CGI 279 b quater |
| MC | Monaco | 20 | 10 | confirmed | French VAT territory |
| AT | Austria | 20 | ? | **to verify** | TEDB lists only rail (exempt) and domestic air (13 %) |
| BE | Belgium | 21 | 6 | confirmed | Royal Decree 20, table A, XXV |
| BG | Bulgaria | 20 | 20 | confirmed | No reduced rate |
| CY | Cyprus | 19 | 9 | to verify | Reduced rate listed for taxis; VTC assumed same |
| CZ | Czechia | 21 | 21 | to verify | 12 % only for mass transport |
| DE | Germany | 19 | 19 | **to verify** | 7 % reduced rate is for taxis only; VTC (Mietwagen) believed 19 % |
| DK | Denmark | 25 | ? | **to verify** | Taxis exempt; VTC not stated |
| EE | Estonia | 24 | 24 | confirmed | No reduced rate |
| EL | Greece | 24 | 13 | confirmed | Passenger transport incl. taxi |
| ES | Spain | 21 | 10 | confirmed | |
| FI | Finland | 25.5 | 13.5 | confirmed | Domestic transport |
| HR | Croatia | 25 | 25 | to verify | No reduced rate in TEDB (codes incomplete) |
| HU | Hungary | 27 | 27 | confirmed | 5 % only for hop-on-hop-off buses |
| IE | Ireland | 23 | exempt | confirmed | Revenue.ie: passenger transport exempt (VATCA 2010 Sch. 1 §14) |
| IT | Italy | 22 | 10 | confirmed | DPR 633/72, Tab. A III n. 127-novies |
| LT | Lithuania | 21 | 21 | confirmed | 12 % only for regular routes |
| LU | Luxembourg | 17 | 3 | confirmed | Domestic transport |
| LV | Latvia | 21 | 21 | confirmed | 12 % only for scheduled routes |
| MT | Malta | 18 | 18 | to verify | Exemption only for scheduled public transport |
| NL | Netherlands | 21 | 9 | confirmed | Wet personenvervoer 2000 taxi transport |
| PL | Poland | 23 | 8 | confirmed | |
| PT | Portugal | 23 | 6 | confirmed | Mainland. Azores / Madeira differ |
| RO | Romania | 21 | 21 | confirmed | No reduced rate |
| SE | Sweden | 25 | 6 | confirmed | Domestic transport |
| SI | Slovenia | 22 | 9.5 | confirmed | |
| SK | Slovakia | 23 | 23 | confirmed | No reduced rate |
| GB | United Kingdom | 20 | 20 | confirmed | Zero rate only for vehicles of 10+ seats; PHV agent rules change Jan 2028 |
| CH | Switzerland | 8.1 | 8.1 | confirmed | Registration if worldwide turnover ≥ CHF 100k |
| AE | UAE | 5 | exempt | confirmed | Art. 46; closed-group transport 5 % |
| IL | Israel | 18 | ? | **to verify** | Standard rate confirmed; treatment of this case not |
| US | United States | — | state sales tax | **to verify** | Per state; out of scope v1 |

## 7. Data model (sketch — to refine at implementation)

- New `VatRule` table (or a shared constant seeded from the JSON): `countryCode`, `vtcRate` (0 = exempt, null = unknown), `collection` (`FR` | `OSS` | `LOCAL_REGISTRATION` | `NONE` | `TO_VERIFY`), `confidence`, `note`, `source`, `checkedAt`.
- `Trip`: replace the in-progress `noVat: Boolean` by a `vatTreatment` enum (`AUTO` default | `FR` | `FOREIGN` | `EXEMPT` | `REVERSE_CHARGE` | `NONE_293B`) plus a resolved `vatRate` / `vatCountry` frozen at invoicing time. Same change on `PassengerRoute` and `PriceListEntry`.
- `Invoice`: today one `vatRate` per invoice. It needs per-line rates (or one total per rate) once a single invoice can mix French and foreign trips.

## 8. Decisions so far (requester, 2026-12-02)

| Question | Decision |
|---|---|
| Principal or agent on sub-contracted foreign trips? | **Principal**: the company resells foreign trips in its own name, so the trip country's VAT applies to it (assumption 1 confirmed). |
| Taxi or VTC? | **VTC only**: taxi rates removed from the table. |
| In-progress `noVat` branch | **Fold it into this feature**: do not ship the bare boolean on its own; it becomes one value of `vatTreatment` (§7). |
| Mixed invoices (France + abroad) | **Allowed**: per-line VAT rate, totals per rate. |
| OSS registration | **Not registered yet**. Registering (impots.gouv.fr, OSS Union scheme) is a prerequisite before billing foreign VAT on EU B2C trips. |

## 9. Open questions (must be answered before Stage 2)

1. **Legal seller**: which company issues Cockpit invoices, and is it established in France? Is it under the small-business scheme (art. 293 B), or registered for VAT? Any UK / Swiss VAT registration?
2. **Countries actually served**: which countries appear in `Trip.countryCode` today, and which are expected? The "to verify" rows only need checking for those.
