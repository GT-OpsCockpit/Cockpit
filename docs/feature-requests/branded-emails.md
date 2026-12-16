# Cockpit's logo and colours on every email and link page

Status: **validated** by Julien on 2026-12-16 (answers below).

Mockup: https://claude.ai/artifact/NrNGbf9AJw5onbhwHNatLT

## 1. Problem and outcome

Emails from Cockpit look plain or generic: a block of text with green, red and blue buttons, and no sign of who sent them. The pages a partner or a chauffeur opens from those emails look the same. Julien wants them all to carry Cockpit's identity, the same as the website.

Done looks like:

1. **Every email Cockpit sends** opens with a dark grey band (`#4d4d58`), holding the website's steering-wheel photo in a thin gold frame and the handwritten "Cockpit" lettering in gold (`#dfbd69`). A grey footer closes it. That covers:
   - the partner's mission email (assigned / updated), with its Confirm / Decline / chauffeur tracking buttons;
   - the partner's cancellation email (plain text today);
   - the cancellation email sent to a partner's driver's company;
   - the VIP Meet & Greet email, with its Validate button;
   - the client's booking confirmation email;
   - the sign-in code email (staff, and later drivers).
2. The **wording does not change**. Only the layout around it does.
3. **Buttons keep their meaning colours**: Confirm and Validate stay green, and Decline stays red. Other buttons (the chauffeur tracking link, the client's live tracking link) turn Cockpit grey.
4. A line that **changed** since the partner's last email is highlighted gold rather than yellow.
5. **The lettering and photo are attached to the email** (inline images), so they show at once, even in Outlook, which hides images loaded from the internet. Each email weighs about 60 KB more.
6. Every email keeps its **plain-text version** for mail apps that don't show HTML.
7. **Link pages** get the same header and greys:
   - the partner pages reached from the email (Confirm, Decline, "already confirmed", VIP validation);
   - the partner chauffeur's tracking page;
   - the in-house driver's page `/driver/…`, which is green today.

   The same grey band with the framed photo and the gold lettering heads each page. On the two chauffeur pages, the main step button stays green.

## 2. Out of scope

- Any change to what the emails say, to who gets them or to when they are sent.
- The driver app (it already has Cockpit's grey and gold).
- A French version of the emails.

## 3. Decisions

| Question | Choice | By |
|---|---|---|
| Which emails | All the emails Cockpit sends | Julien |
| Images | Attached to the email (shown at once, about +60 KB) | Julien |
| Buttons | Keep Confirm green and Decline red | Julien |
| Link pages | Included: Julien's request named the "liens de chauffeur" | Julien's request |
| Header | Gold lettering on the dark grey band; the photo kept whole in a thin gold frame ("ne détoure pas la photo… mets-la avec un petit cadre fin doré") | Julien |

Considered and rejected: loading the images from the website. It makes each email lighter, but Outlook and sometimes Gmail hide such images until the reader clicks "Show images".

## 4. How

- One email layout, written once in the API (header, content, footer), and used by both mailers. The logo and photo are attached by the same code.
- The brand images live in `packages/shared/src/brand/`: the website's steering-wheel photo moves there (the website imports it from there, so there is one copy), next to a gold copy of the handwritten logo. The API attaches them to emails and serves them to its link pages.
- Colours: grey `#4d4d58`, mid grey `#7b7b89` and gold `#dfbd69`, the same as the website and the app.

## 5. Tests

- Unit tests for the layout: header, footer, images referenced and attached, text escaped, plain text kept.
- Unit tests on each email builder: every one goes through the layout, and the buttons keep their colours.
- API e2e tests on the partner link pages: the brand header is shown.
- Playwright: the `/driver/…` page shows the logo.
