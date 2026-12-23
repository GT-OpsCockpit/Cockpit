import {
  BRAND,
  brandAttachments,
  brandFile,
  brandPageHeader,
  companyMark,
  emailLayout,
  textToHtml,
} from './brand';

describe('emailLayout', () => {
  const html = emailLayout('<p>Hello</p>');

  it('opens with the grey band: the framed steering-wheel photo and the gold lettering, both attached', () => {
    expect(html).toContain(`background:${BRAND.grey}`);
    expect(html).toContain('src="cid:cockpit-photo"');
    expect(html).toContain(`border:1px solid ${BRAND.gold}`);
    expect(html).toContain('src="cid:cockpit-logo"');
    expect(html).toContain('alt="Cockpit"');
  });

  it('keeps the content, then closes with the grey footer', () => {
    expect(html.indexOf('<p>Hello</p>')).toBeGreaterThan(
      html.indexOf('cid:cockpit-logo'),
    );
    expect(html).toContain(`background:${BRAND.paper}`);
    expect(html).toContain('Sent from Cockpit');
  });
});

describe('companyMark', () => {
  it('shows the logo of the company under the lettering, named for a reader', () => {
    expect(emailLayout('')).toMatch(/cid:cockpit-logo.*cid:company-logo/s);
    expect(emailLayout('')).toContain('alt="GT-Ops"');
  });

  it('writes the name of a company with no logo', () => {
    const mark = companyMark({ name: 'A & B Cars', hasLogo: false }, 'x.png');
    expect(mark).toContain('A &amp; B Cars');
    expect(mark).not.toContain('<img');
  });
});

describe('brandAttachments', () => {
  it('attaches the images the layout points at, inline', () => {
    const files = brandAttachments();
    expect(files.map((f) => f.cid).sort()).toEqual([
      'cockpit-logo',
      'cockpit-photo',
      'company-logo',
    ]);
    for (const f of files) expect(f.content.length).toBeGreaterThan(1000);
    expect(files.find((f) => f.cid === 'cockpit-photo')?.contentType).toBe(
      'image/jpeg',
    );
  });
});

describe('textToHtml', () => {
  it('escapes a plain-text email and keeps its lines', () => {
    expect(textToHtml('Hi <b>\nBye')).toBe('Hi &lt;b&gt;<br>Bye');
  });
});

describe('brandPageHeader', () => {
  it('shows the same band on a link page, from the API brand route', () => {
    const header = brandPageHeader();
    expect(header).toContain('src="/api/brand/cockpit-photo.jpg"');
    expect(header).toContain('src="/api/brand/cockpit-logo-gold.png"');
    expect(header).toContain('src="/api/brand/company-logo-white.png"');
    expect(header).toContain(`background:${BRAND.grey}`);
  });
});

describe('brandFile', () => {
  it('serves only the brand images', () => {
    expect(brandFile('cockpit-photo.jpg')?.contentType).toBe('image/jpeg');
    expect(brandFile('../index.ts')).toBeNull();
    expect(brandFile('nope.png')).toBeNull();
  });
});
