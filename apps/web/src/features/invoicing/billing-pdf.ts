import type { jsPDF } from 'jspdf'
import type autoTableFn from 'jspdf-autotable'
import type { ClientBaseEntity } from '@cockpit/shared/api'
import { clientDisplayName, NO_VAT_MENTION, type BillingLine } from '@cockpit/shared'
import { allNoVatLines, hasNoVatLines, NET_PRICES_MENTION, round2, vatRateLabel } from './invoice-calc'

/** The parts an invoice and a quote have in common. Returns the y below the block. */
export function drawClientBlock(doc: jsPDF, top: number, client: ClientBaseEntity, countryName: string | null): number {
  let y = top
  doc.setFontSize(13)
  doc.setFont('helvetica', 'bold')
  doc.text(clientDisplayName(client), 14, y)
  y += 6
  doc.setFontSize(10)
  doc.setFont('helvetica', 'normal')
  const addressLines = [
    client.address,
    [client.postalCode, client.city].filter(Boolean).join(' '),
    countryName ?? client.countryCode,
  ].filter((line): line is string => !!line)
  for (const line of addressLines) {
    doc.text(line, 14, y)
    y += 5
  }
  return y
}

/** The ride detail table and its totals. */
export function drawBillingTable(
  doc: jsPDF,
  autoTable: typeof autoTableFn,
  startY: number,
  { rows, net, gross, netOnly = false }: { rows: BillingLine[]; net: number; gross: number; netOnly?: boolean },
) {
  // When every amount is final (no VAT), no net / VAT is mentioned at all.
  const noNetColumns = allNoVatLines(rows)
  const dash = '–'
  autoTable(doc, {
    startY,
    head: [
      noNetColumns
        ? ['Date', 'Passenger', 'Itinerary', 'Category', 'Unit €', 'Qty', 'Gross €']
        : netOnly
          ? ['Date', 'Passenger', 'Itinerary', 'Category', 'Unit €', 'Qty', 'VAT', 'Net €']
          : ['Date', 'Passenger', 'Itinerary', 'Category', 'Unit €', 'Qty', 'Net €', 'VAT €', 'Gross €'],
    ],
    body: rows.map((r) => {
      const start = [r.date, r.passenger, `${r.pickup} -> ${r.dropoff}`, r.category]
      if (noNetColumns) return [...start, r.unitPrice.toFixed(2), String(r.quantity), r.gross.toFixed(2)]
      if (netOnly) return [...start, r.unitPrice.toFixed(2), String(r.quantity), vatRateLabel(r), r.net.toFixed(2)]
      return [
        ...start,
        r.unitPrice.toFixed(2),
        String(r.quantity),
        r.noVat ? dash : r.net.toFixed(2),
        r.noVat ? dash : r.vat.toFixed(2),
        r.gross.toFixed(2),
      ]
    }),
    styles: { fontSize: 8.5 },
    margin: { left: 14, right: 14 },
  })

  // jspdf-autotable@5 sets this on the doc instance at runtime (see its
  // jsPDF.API.lastAutoTable default) but doesn't type it on the jsPDF class.
  const lastAutoTable = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable
  const finalY = (lastAutoTable?.finalY ?? startY + 5) + 8
  doc.setFontSize(11)
  doc.setFont('helvetica', 'normal')
  if (noNetColumns) {
    doc.setFont('helvetica', 'bold')
    doc.text(`Total Gross: ${gross.toFixed(2)} €`, 140, finalY)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(9)
    doc.text(NO_VAT_MENTION, 14, finalY + 8)
  } else if (netOnly) {
    doc.setFont('helvetica', 'bold')
    doc.text(`Total Net: ${net.toFixed(2)} €`, 140, finalY)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(9)
    doc.text(NET_PRICES_MENTION, 14, finalY + 8)
    if (hasNoVatLines(rows)) doc.text(`Lines without VAT: ${NO_VAT_MENTION}`, 14, finalY + 13)
  } else {
    doc.text(`Total Net: ${net.toFixed(2)} €`, 140, finalY)
    doc.text(`VAT: ${round2(gross - net).toFixed(2)} €`, 140, finalY + 6)
    doc.setFont('helvetica', 'bold')
    doc.text(`Total Gross: ${gross.toFixed(2)} €`, 140, finalY + 12)
    if (hasNoVatLines(rows)) {
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(9)
      doc.text(`Lines without net / VAT: ${NO_VAT_MENTION}`, 14, finalY + 20)
    }
  }
}
