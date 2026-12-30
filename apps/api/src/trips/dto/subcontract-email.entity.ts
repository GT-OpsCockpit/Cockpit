/** Who the dispatcher's own WhatsApp opens on, and the links its message ends with. */
export class WhatsappTargetEntity {
  name: string;

  phone: string;

  /** Same links as in the email; empty when the message has none of its own. */
  linksText: string;
}

/** The message to review before it is sent. */
export class SubcontractEmailEntity {
  /** The recipient's email on file, or null when there is none and no draft can be written. */
  to: string | null;

  subject: string;

  body: string;

  /** Null without a mobile number, or while the server sends WhatsApp itself. */
  whatsapp: WhatsappTargetEntity | null;
}

/** Whoever lost a job, already emailed: the WhatsApp left for the dispatcher to send. */
export class CancelNoticeEntity {
  name: string;

  /** The address the email went to, or null when it did not go. */
  email: string | null;

  /** Null when there is no mobile number on file. */
  phone: string | null;

  /** The WhatsApp message, ready to open. */
  text: string;
}

/** What a partner email's Send did: the email always, and a WhatsApp copy when the partner has a number. */
export class SubcontractEmailSentEntity {
  ok: true;

  /** The address the email went to. */
  to: string;

  /** The number the WhatsApp copy went to, or null when none was sent. */
  whatsappTo: string | null;

  /** Why the WhatsApp copy failed, or null (also null when the partner has no number). */
  whatsappWarning: string | null;
}
