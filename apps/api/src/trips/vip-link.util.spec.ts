import { buildVipEmailHtml, vipValidationPage, vipValidationProblem } from './vip-link.util';
import { vipFingerprint } from './vip-email.util';

describe('vipValidationProblem', () => {
  it('requires the meeting point and a contact number', () => {
    expect(vipValidationProblem('', '+33612345678')).toMatch(/meeting point/i);
    expect(vipValidationProblem('Hall 2F', '  ')).toMatch(/contact number is required/i);
    expect(vipValidationProblem('Hall 2F', 'abc')).toMatch(/valid contact number/i);
  });

  it('accepts both', () => {
    expect(vipValidationProblem('Hall 2F', '+33 6 12 34 56 78')).toBeNull();
  });
});

describe('VIP validation pages', () => {
  it('has both fields required and escapes what was typed', () => {
    const html = vipValidationPage({ ref: 'R-1', summary: 's', action: '/a', meetingPoint: '<b>x</b>' });
    expect(html.match(/required/g)?.length).toBeGreaterThanOrEqual(2);
    expect(html).not.toContain('<b>x</b>');
  });

  it('puts the validate button in the email', () => {
    expect(buildVipEmailHtml('Hello <script>', 'https://x/y?t=1')).toContain('Validate the service');
    expect(buildVipEmailHtml('Hello <script>', 'https://x/y?t=1')).not.toContain('<script>');
  });
});

describe('vipFingerprint', () => {
  const trip = {
    pickupAt: new Date('2026-12-10T09:30:00Z'),
    flightNumber: 'AF1',
    passengerName: 'A',
    paxCount: 2,
    luggageCount: 1,
    pickupLocation: 'CDG',
    vipProviderId: 'p1',
  };
  it('changes with the service details, so an old link stops working', () => {
    expect(vipFingerprint(trip)).toBe(vipFingerprint({ ...trip }));
    expect(vipFingerprint({ ...trip, flightNumber: 'AF2' })).not.toBe(vipFingerprint(trip));
  });
});
