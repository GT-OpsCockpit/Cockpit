import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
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

/** The steering-wheel photo (the website's) and the logo, gold for the grey band. */
const IMAGES = {
  'cockpit-photo.jpg': { cid: 'cockpit-photo', contentType: 'image/jpeg' },
  'cockpit-logo-gold.png': { cid: 'cockpit-logo', contentType: 'image/png' },
} as const;
type BrandImage = keyof typeof IMAGES;

/** Same height for the photo's frame and the lettering, so they line up. */
const SIZE = 46;
const LOGO_WIDTH = Math.round((SIZE * 413) / 133);

const BRAND_DIR = dirname(
  require.resolve('@cockpit/shared/brand/cockpit-photo.jpg'),
);

function header(src: (file: BrandImage) => string): string {
  return [
    `<div style="background:${BRAND.grey};padding:16px 24px;">`,
    `<img src="${src('cockpit-photo.jpg')}" alt="" width="${SIZE}" height="${SIZE}" style="width:${SIZE}px;height:${SIZE}px;border:1px solid ${BRAND.gold};border-radius:6px;vertical-align:middle;object-fit:cover;">`,
    `<img src="${src('cockpit-logo-gold.png')}" alt="Cockpit" width="${LOGO_WIDTH}" height="${SIZE}" style="width:${LOGO_WIDTH}px;height:${SIZE}px;margin-left:12px;vertical-align:middle;">`,
    '</div>',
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

/** The layout's two images, attached inline so they show at once (Outlook included). */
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
