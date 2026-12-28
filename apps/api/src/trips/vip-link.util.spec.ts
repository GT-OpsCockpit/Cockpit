import {
  buildVipEmailHtml,
  buildVipEmailText,
  vipValidationPage,
  vipValidationProblem,
} from './vip-link.util';
import { vipFingerprint } from './vip-email.util';
import { brandPageHeader } from '../common/mailer/brand';

describe('buildVipEmailText', () => {
  it('adds the link without calling anything mandatory: the message says it, by direction', () => {
    const text = buildVipEmailText('Dear Team,', 'https://x.test/c');
    expect(text).toBe('Dear Team,\n\nValidate the service: https://x.test/c');
    expect(text).not.toMatch(/mandatory/i);
  });
});

describe('vipValidationProblem', () => {
  it('requires the meeting point for a departure only', () => {
    expect(vipValidationProblem('Departure', '', '+33612345678')).toMatch(
      /meeting point/i,
    );
    expect(vipValidationProblem('Arrival', '', '')).toBeNull();
    expect(vipValidationProblem('Departure', 'Door 6', '')).toBeNull();
  });

  it('keeps the contact number optional, but valid when given', () => {
    expect(vipValidationProblem('Arrival', '', 'abc')).toMatch(
      /valid contact number/i,
    );
    expect(
      vipValidationProblem('Departure', 'Door 6', '+33 6 12 34 56 78'),
    ).toBeNull();
  });
});

describe('VIP validation pages', () => {
  it('asks for the meeting point on a departure only, and escapes what was typed', () => {
    const arrival = vipValidationPage({
      ref: 'R-1',
      summary: 's',
      action: '/a',
      askMeetingPoint: false,
    });
    expect(arrival).not.toContain('name="meetingPoint"');
    expect(arrival).toContain('name="phone"');
    const html = vipValidationPage({
      ref: 'R-1',
      summary: 's',
      action: '/a',
      meetingPoint: '<b>x</b>',
      askMeetingPoint: true,
    });
    expect(html).toContain('name="meetingPoint" required');
    expect(html).not.toContain('<b>x</b>');
  });

  it('puts the validate button in the email', () => {
    expect(buildVipEmailHtml('Hello <script>', 'https://x/y?t=1')).toContain(
      'Validate the service',
    );
    expect(
      buildVipEmailHtml('Hello <script>', 'https://x/y?t=1'),
    ).not.toContain('<script>');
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
    expect(vipFingerprint({ ...trip, flightNumber: 'AF2' })).not.toBe(
      vipFingerprint(trip),
    );
  });
});

describe("Cockpit's colours on the VIP email and page", () => {
  it('keeps Validate green, inside the brand layout of the mailer', () => {
    expect(buildVipEmailHtml('Hello', 'http://x/v')).toMatch(
      /background:#16a34a;color:#ffffff;">Validate the service/,
    );
  });

  it('heads the validation page with the brand band', () => {
    expect(
      vipValidationPage({
        ref: 'R-1',
        summary: 'Arrival NCE',
        action: '/x',
        askMeetingPoint: false,
      }),
    ).toContain(brandPageHeader());
  });
});
