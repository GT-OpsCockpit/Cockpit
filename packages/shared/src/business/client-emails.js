/**
 * Who a customer's emails go to — the API sends the booking confirmation with
 * this, the web form announces the same addresses before saving, so they can't
 * disagree. See docs/feature-requests/client-email-confirmation.md.
 *
 * Plain JS (not .ts) on purpose, for the same reason as validation/email.js:
 * this is loaded raw by Vite, through ts-jest, and by Node itself at api
 * runtime, and only a real .js file satisfies all three.
 */
import { normalizeEmail } from '../validation/email.js';

/** The account's main email, plus the POC picked on the booking (optional); the same address once. */
export function confirmationRecipients(clientEmail, pocEmail) {
  const addresses = [clientEmail, pocEmail]
    .map((email) => normalizeEmail(email ?? ''))
    .filter(Boolean);
  return [...new Set(addresses)];
}

/** The accounting email when the account has one — the only thing it is used for — else the main one. */
export function invoiceRecipient(client) {
  return client.accountingEmail || client.email || client.pocEmail || '';
}
