import { ConfigService } from '@nestjs/config';
import { createTransport } from 'nodemailer';
import { PartnerMailerService } from './partner-mailer.service';
import { OtpMailerService } from '../../auth/otp-mailer.service';
import { EnvironmentVariables } from '../../config/env.validation';

jest.mock('nodemailer', () => ({ createTransport: jest.fn() }));

interface Sent {
  text: string;
  html: string;
  attachments: { cid?: string; filename: string }[];
}

describe('every email Cockpit sends carries its brand', () => {
  const sendMail = jest.fn<Promise<void>, [Sent]>();
  const config = {
    get: (key: string) =>
      key === 'SMTP_HOST' ? 'smtp.example.test' : undefined,
  } as unknown as ConfigService<EnvironmentVariables, true>;
  const sent = () => sendMail.mock.calls[0][0];

  beforeEach(() => {
    sendMail.mockReset();
    jest.mocked(createTransport).mockReturnValue({ sendMail } as never);
  });

  it('a plain-text partner email gets the layout, its text kept as is', async () => {
    const mailer = new PartnerMailerService(config);
    mailer.onModuleInit();
    await mailer.send(
      'p@example.test',
      'Cancelled',
      'Booking R-1\nis cancelled <now>',
    );

    expect(sent().text).toBe('Booking R-1\nis cancelled <now>');
    expect(sent().html).toContain('cid:cockpit-logo');
    expect(sent().html).toContain('Booking R-1<br>is cancelled &lt;now&gt;');
    expect(sent().attachments.map((a) => a.cid)).toEqual(
      expect.arrayContaining(['cockpit-photo', 'cockpit-logo', 'company-logo']),
    );
  });

  it('a partner email with its own HTML and files keeps both, inside the layout', async () => {
    const mailer = new PartnerMailerService(config);
    mailer.onModuleInit();
    await mailer.send(
      'p@example.test',
      'Job',
      'text',
      '<a>Confirm booking</a>',
      [{ filename: 'nameboard.pdf', content: Buffer.from('x') }],
    );

    expect(sent().html).toContain('<a>Confirm booking</a>');
    expect(sent().html).toContain('cid:cockpit-photo');
    expect(sent().attachments.map((a) => a.filename)).toContain(
      'nameboard.pdf',
    );
    expect(sent().attachments).toHaveLength(4);
  });

  it('the sign-in code email too', async () => {
    const mailer = new OtpMailerService(config);
    mailer.onModuleInit();
    await mailer.sendOtp('staff@example.test', '123456');

    expect(sent().text).toContain('123456');
    expect(sent().html).toContain('123456');
    expect(sent().html).toContain('cid:cockpit-logo');
    expect(sent().attachments).toHaveLength(3);
  });
});
