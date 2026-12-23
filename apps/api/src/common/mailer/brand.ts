import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { COMPANY, type CompanyBrand } from '@cockpit/shared';
import { escapeHtml } from '../../trips/partner-link.util';

/**
 * Cockpit's look on everything it sends or serves outside the app: every
 * email and the pages a partner or a chauffeur opens from a link.
 * See docs/feature-requests/branded-emails.md.
 */
export const BRAND = {
  grey: '#4d4d58',
  midGrey: '#7b7b89',
  gold: '#dfbd69',
  paper: '#f2f2f4',
};

/** The steering-wheel photo (the website's) and the logos, gold and white for the grey band. */
const IMAGES = {
  'cockpit-photo.jpg': { cid: 'cockpit-photo', contentType: 'image/jpeg' },
  'cockpit-logo-gold.png': { cid: 'cockpit-logo', contentType: 'image/png' },
  'company-logo-white.png': { cid: 'company-logo', contentType: 'image/png' },
} as const;
type BrandImage = keyof typeof IMAGES;

/** The photo's frame is as high as the two logos and their gap, so they line up. */
const LOGO_HEIGHT = 44;
const LOGO_WIDTH = Math.round((LOGO_HEIGHT * 413) / 133);
const COMPANY_HEIGHT = 20;
const GAP = 6;
const PHOTO_SIZE = LOGO_HEIGHT + GAP + COMPANY_HEIGHT;

const BRAND_DIR = dirname(
  require.resolve('@cockpit/shared/brand/cockpit-photo.jpg'),
);

/** The company under the Cockpit logo: its logo, or its name when it has none. */
export function companyMark(company: CompanyBrand, logoSrc: string): string {
  const name = escapeHtml(company.name);
  return company.hasLogo
    ? `<img src="${logoSrc}" alt="${name}" height="${COMPANY_HEIGHT}" style="height:${COMPANY_HEIGHT}px;width:auto;vertical-align:top;">`
    : `<span style="font-family:Helvetica,Arial,sans-serif;font-size:13px;line-height:${COMPANY_HEIGHT}px;color:#ffffff;">${name}</span>`;
}

/** A table, not flex: Outlook lays out nothing else side by side reliably. */
function header(src: (file: BrandImage) => string): string {
  return [
    `<div style="background:${BRAND.grey};padding:16px 24px;">`,
    '<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td valign="top" style="padding:0;line-height:0;">',
    `<img src="${src('cockpit-photo.jpg')}" alt="" width="${PHOTO_SIZE}" height="${PHOTO_SIZE}" style="box-sizing:border-box;width:${PHOTO_SIZE}px;height:${PHOTO_SIZE}px;border:1px solid ${BRAND.gold};border-radius:6px;vertical-align:top;object-fit:cover;">`,
    '</td><td align="center" valign="top" style="padding:0 0 0 12px;line-height:0;">',
    `<img src="${src('cockpit-logo-gold.png')}" alt="Cockpit" width="${LOGO_WIDTH}" height="${LOGO_HEIGHT}" style="width:${LOGO_WIDTH}px;height:${LOGO_HEIGHT}px;vertical-align:top;">`,
    `<div style="padding-top:${GAP}px;">${companyMark(COMPANY, src('company-logo-white.png'))}</div>`,
    '</td></tr></table></div>',
  ].join('');
}

/** An email's HTML: the grey band, the content, the grey footer. */
export function emailLayout(contentHtml: string): string {
  return [
    `<div style="background:${BRAND.paper};padding:20px 0;">`,
    '<div style="max-width:600px;margin:0 auto;background:#ffffff;border-radius:10px;overflow:hidden;">',
    header((file) => `cid:${IMAGES[file].cid}`),
    `<div style="padding:22px 24px;font-family:Helvetica,Arial,sans-serif;font-size:14px;line-height:1.6;color:#22222a;">${contentHtml}</div>`,
    `<div style="background:${BRAND.paper};border-top:1px solid #e3e3e8;padding:14px 24px;font-family:Helvetica,Arial,sans-serif;font-size:12px;color:#666673;">Sent from Cockpit · reply to this email to reach dispatch.</div>`,
    '</div></div>',
  ].join('');
}

/** A plain-text email shown inside the layout, line for line. */
export function textToHtml(text: string): string {
  return escapeHtml(text).replace(/\r?\n/g, '<br>');
}

let attachments:
  | { filename: string; content: Buffer; cid: string; contentType: string }[]
  | undefined;

/** The layout's images, attached inline so they show at once (Outlook included). */
export function brandAttachments() {
  attachments ??= (Object.keys(IMAGES) as BrandImage[]).map((file) => ({
    filename: file,
    content: readFileSync(join(BRAND_DIR, file)),
    ...IMAGES[file],
  }));
  return attachments;
}

/** The same band on top of a link page; its images come from GET /api/brand/:file. */
export function brandPageHeader(): string {
  return header((file) => `/api/brand/${file}`);
}

/** A brand image by name, or null: nothing else is served from that folder. */
export function brandFile(
  name: string,
): { content: Buffer; contentType: string } | null {
  if (!Object.hasOwn(IMAGES, name)) return null;
  const file = brandAttachments().find((a) => a.filename === name)!;
  return { content: file.content, contentType: file.contentType };
}
