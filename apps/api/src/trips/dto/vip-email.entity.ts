/** The request to a VIP Meet & Greet company, ready for the dispatcher to review. */
export class VipEmailEntity {
  to: string;

  subject: string;

  body: string;

  /** The name of the welcome board that goes with the email, or null when the booking has none. */
  attachmentName: string | null;
}

/** The cancellation to a VIP company the booking no longer uses, ready for the dispatcher to review. */
export class VipCancellationEntity {
  /** The company it is for: the booking itself no longer names it. */
  providerId: string;

  to: string;

  subject: string;

  body: string;
}

export class VipEmailSentEntity {
  ok: true;

  /** The address the email went to. */
  to: string;

  /** Whether the welcome board went with it. */
  attached: boolean;
}
