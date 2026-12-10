import { escapeHtml, partnerLinkPage } from './partner-link.util';

/** The reviewed plain-text body as HTML, followed by the validation button. */
export function buildVipEmailHtml(body: string, confirmUrl: string): string {
  const text = escapeHtml(body).replace(/\r?\n/g, '<br>');
  return [
    '<div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.5;color:#111;">',
    `<div>${text}</div>`,
    '<p style="margin:28px 0 8px;">',
    `<a href="${escapeHtml(confirmUrl)}" style="display:inline-block;padding:11px 22px;border-radius:6px;font-weight:bold;text-decoration:none;font-size:14px;background:#16a34a;color:#ffffff;">Validate the service</a>`,
    '</p>',
    '<p style="color:#666;font-size:12px;margin:4px 0;">Meeting point and contact number are mandatory.</p>',
    '</div>',
  ].join('');
}

/** What the VIP company must give to validate: both are mandatory. */
export function vipValidationProblem(meetingPoint: string, phone: string): string | null {
  if (!meetingPoint.trim()) return 'The meeting point is required.';
  if (!phone.trim()) return 'A contact number is required.';
  if (!/^[+\d][\d\s().-]{5,}$/.test(phone.trim())) return 'Enter a valid contact number.';
  return null;
}

/** The page behind the validation link: the two mandatory fields and a button. */
export function vipValidationPage(args: {
  ref: string;
  summary: string;
  action: string;
  meetingPoint?: string;
  phone?: string;
  error?: string;
}): string {
  const input =
    'width:100%;box-sizing:border-box;padding:10px;border:1px solid #bbb;border-radius:6px;font-size:15px;margin:4px 0 14px;';
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>VIP Meet &amp; Greet ${escapeHtml(args.ref)}</title></head><body style="margin:0;font-family:Arial,Helvetica,sans-serif;background:#f5f5f5;"><div style="max-width:460px;margin:8vh auto;padding:32px;background:#fff;border-radius:10px;"><h1 style="font-size:20px;margin:0 0 8px;text-align:center;">Validate VIP Meet &amp; Greet ${escapeHtml(args.ref)}</h1><p style="color:#444;line-height:1.5;margin:0 0 20px;text-align:center;">${escapeHtml(args.summary)}</p>${args.error ? `<p style="color:#b91c1c;margin:0 0 12px;">${escapeHtml(args.error)}</p>` : ''}<form method="post" action="${escapeHtml(args.action)}"><label style="font-size:14px;font-weight:bold;">Meeting point <span style="color:#b91c1c;">*</span></label><input name="meetingPoint" required maxlength="300" value="${escapeHtml(args.meetingPoint ?? '')}" placeholder="e.g. Arrivals hall, Terminal 2F, sign GT Ops" style="${input}"><label style="font-size:14px;font-weight:bold;">Contact number on the day <span style="color:#b91c1c;">*</span></label><input name="phone" type="tel" required maxlength="40" value="${escapeHtml(args.phone ?? '')}" placeholder="+33 6 12 34 56 78" style="${input}"><p style="color:#666;font-size:12px;margin:0 0 16px;">Both fields are mandatory.</p><button type="submit" style="width:100%;padding:12px 26px;border:0;border-radius:6px;background:#16a34a;color:#fff;font-size:15px;font-weight:bold;cursor:pointer;">Validate the service</button></form></div></body></html>`;
}

export { partnerLinkPage as vipMessagePage };
