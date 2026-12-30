/** Label of the partner's price in the partner email: the line WhatsApp must not carry. */
export const PARTNER_RATE_LABEL = 'Partner rate';

const RATE_LINE = new RegExp(`^\\s*${PARTNER_RATE_LABEL}\\s*:`, 'i');

/**
 * An email's text as it goes on WhatsApp. That one is read by the chauffeur, not
 * by the partner's office: no partner rate. WhatsApp's bold is *one* asterisk.
 */
export function whatsappBody(body) {
  return body
    .split(/\r?\n/)
    .filter((line) => !RATE_LINE.test(line))
    .join('\n')
    .replace(/\*\*(.+?)\*\*/g, '*$1*');
}

/** The whole WhatsApp message: subject, text, then the links. */
export function whatsappText(subject, body, linksText = '') {
  return `${subject}\n\n${whatsappBody(body)}${linksText}`;
}

/** Opens the WhatsApp app on that number, message written: the person presses Enter. */
export function whatsappUrl(phone, text) {
  return `whatsapp://send?phone=${phone.replace(/\D/g, '')}&text=${encodeURIComponent(text)}`;
}
