import {
  billedAmount,
  extrasTotal,
  invoiceAmounts,
  isVatExempt,
} from '@cockpit/shared';
import type { Prisma } from '../../generated/prisma/client';

const round2 = (n: number) => Math.round(n * 100) / 100;

/** What these bookings come to, on an invoice as on a quote. */
export function billingTotals(
  trips: Prisma.TripGetPayload<{ include: { extras: true } }>[],
  vatRate: number,
): { totalHT: number; totalTTC: number } {
  // Net is the booking's amount (priced excluding VAT) or, for a booking
  // from before that switch, the VAT-included amount without its VAT. A
  // "No VAT" booking is billed as it is: the same in net and gross.
  let totalHT = 0;
  let totalTTC = 0;
  for (const t of trips) {
    const amount =
      billedAmount({
        rate: t.priceEur ? Number(t.priceEur) : null,
        hours: t.hours,
        service: t.service,
      }) ?? 0;
    // No VAT when ticked, or when the booking is outside France.
    const exempt = isVatExempt(t);
    const { net } = invoiceAmounts(
      amount,
      { noVat: exempt, priceExVat: t.priceExVat },
      vatRate,
    );
    totalHT += net;
    totalTTC += exempt ? net : net * (1 + vatRate);
    // The VIP Meet & Greet is its own line, with its own VAT.
    if (t.vipPriceEur) {
      const vip = invoiceAmounts(
        Number(t.vipPriceEur),
        { noVat: !Number(t.vipVatRate), priceExVat: !t.vipPriceIncVat },
        Number(t.vipVatRate ?? 0),
      );
      totalHT += vip.net;
      totalTTC += vip.gross;
    }
    // So is each extra.
    const extras = extrasTotal(t.extras);
    totalHT += extras.net;
    totalTTC += extras.gross;
  }
  return { totalHT: round2(totalHT), totalTTC: round2(totalTTC) };
}
