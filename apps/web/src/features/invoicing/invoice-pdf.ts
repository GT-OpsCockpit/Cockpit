import type { InvoiceEntity } from '@cockpit/shared/api'
import { clientDisplayName } from '@cockpit/shared'
import { drawBillingTable, drawClientBlock } from './billing-pdf'
import { invoiceLineRows } from './invoice-calc'

/**
 * Client-side PDF generation (no server dependency, same as the legacy's
 * downloadInvoicePdf, invoicing.html:483-547). Layout: customer name +
 * address top-left, Period/Ref-PO/Event top-right, ride detail table, totals.
 *
 * jspdf/jspdf-autotable are dynamically imported — they (plus their shared
 * html2canvas/purify chunk) are only needed once a user actually clicks a
 * download button, not on every page load.
 */
export async function downloadInvoicePdf(
  invoice: InvoiceEntity,
  /** The client's country spelled out — an invoice address reads "France", not "FR". */
  countryName: string | null,
): Promise<void> {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')])
  const doc = new jsPDF()
  const rightX = doc.internal.pageSize.getWidth() - 14

  const leftY = drawClientBlock(doc, 18, invoice.client, countryName)

  let rightY = 18
  doc.setFontSize(10)
  doc.text(`Period: ${invoice.periodStart?.slice(0, 10) ?? '…'} to ${invoice.periodEnd?.slice(0, 10) ?? '…'}`, rightX, rightY, {
    align: 'right',
  })
  rightY += 5
  if (invoice.refPo) {
    doc.text(`Ref/PO: ${invoice.refPo}`, rightX, rightY, { align: 'right' })
    rightY += 5
  }
  if (invoice.isEvent) {
    doc.text(`Event: ${clientDisplayName(invoice.client)}`, rightX, rightY, { align: 'right' })
    rightY += 5
  }

  let y = Math.max(leftY, rightY) + 8
  doc.setFontSize(14)
  doc.setFont('helvetica', 'bold')
  doc.text(`Invoice ${invoice.ref}`, 14, y)
  y += 7
  doc.setFontSize(9)
  doc.setFont('helvetica', 'normal')
  doc.text(`Invoice date: ${invoice.createdAt.slice(0, 10)}`, 14, y)

  drawBillingTable(doc, autoTable, y + 5, {
    rows: invoiceLineRows(invoice),
    net: Number(invoice.totalHT),
    gross: Number(invoice.totalTTC),
  })

  doc.save(`Invoice_${invoice.ref}.pdf`)
}
