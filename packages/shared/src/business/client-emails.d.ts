export function confirmationRecipients(
  clientEmail: string | null | undefined,
  pocEmail: string | null | undefined,
): string[];

export interface InvoiceRecipientInput {
  accountingEmail?: string | null;
  email?: string | null;
  pocEmail?: string | null;
}

export function invoiceRecipient(client: InvoiceRecipientInput): string;
