/** The request to a VIP Meet & Greet company, ready for the dispatcher to review. */
export class VipEmailEntity {
  to: string;

  subject: string;

  body: string;

  /** The name of the welcome board that goes with the email, or null when the booking has none. */
  attachmentName: string | null;
}

export class VipEmailSentEntity {
  ok: true;

  /** The address the email went to. */
  to: string;

  /** Whether the welcome board went with it. */
  attached: boolean;
}
