import type { QuoteEntity, QuoteIssuerEntity } from '@cockpit/shared/api'
import { COMPANY } from '@cockpit/shared'
import cockpitLogo from '@/assets/cockpit-logo.png'
import companyLogo from '@cockpit/shared/brand/company-logo.png'
import { drawBillingTable, drawClientBlock } from '../invoicing/billing-pdf'
import { quoteDay } from './quote-view'

const LOGO_TOP = 12
const LOGO_HEIGHT = 11
const COMPANY_TOP = LOGO_TOP + LOGO_HEIGHT + 1.3
const COMPANY_HEIGHT = 5

async function loadLogo(src: string) {
  const image = new Image()
  image.src = src
  await image.decode()
  return { image, ratio: image.naturalWidth / image.naturalHeight }
}

/** Like the invoice's PDF, under a header with the logos and the company's details. */
export async function downloadQuotePdf(
  quote: QuoteEntity,
  issuer: QuoteIssuerEntity,
  countryNameByCode: Record<string, string>,
): Promise<void> {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')])
  const doc = new jsPDF()
  const rightX = doc.internal.pageSize.getWidth() - 14
  const country = (code?: string | null) => (code ? (countryNameByCode[code] ?? code) : null)

  const cockpit = await loadLogo(cockpitLogo)
  const logoWidth = LOGO_HEIGHT * cockpit.ratio
  doc.addImage(cockpit.image, 'PNG', 14, LOGO_TOP, logoWidth, LOGO_HEIGHT)
  // The company under it, centred: its logo, or its name when it has none.
  const middle = 14 + logoWidth / 2
  if (COMPANY.hasLogo) {
    const company = await loadLogo(companyLogo)
    const width = COMPANY_HEIGHT * company.ratio
    doc.addImage(company.image, 'PNG', middle - width / 2, COMPANY_TOP, width, COMPANY_HEIGHT)
  } else {
    doc.setFontSize(9)
    doc.text(COMPANY.name, middle, COMPANY_TOP + 3.5, { align: 'center' })
  }

  let issuerY = 15
  doc.setFontSize(9)
  const issuerLines = [
    issuer.legalName || issuer.name,
    issuer.street1,
    [issuer.zipCode, issuer.city].filter(Boolean).join(' '),
    country(issuer.countryCode),
    issuer.vatNbr && `VAT: ${issuer.vatNbr}`,
    issuer.email,
  ]
  for (const line of issuerLines) {
    if (!line) continue
    doc.text(line, rightX, issuerY, { align: 'right' })
    issuerY += 4.5
  }

  const top = Math.max(issuerY, COMPANY_TOP + COMPANY_HEIGHT) + 10
  const leftY = drawClientBlock(doc, top, quote.client, country(quote.client.countryCode))

  let rightY = top
  doc.text(`Date: ${quoteDay(quote.createdAt)}`, rightX, rightY, { align: 'right' })
  rightY += 5
  doc.setFont('helvetica', 'bold')
  doc.text(`Valid until: ${quoteDay(quote.validUntil)}`, rightX, rightY, { align: 'right' })
  doc.setFont('helvetica', 'normal')
  rightY += 5
  if (quote.refPo) {
    doc.text(`Ref/PO: ${quote.refPo}`, rightX, rightY, { align: 'right' })
    rightY += 5
  }

  const y = Math.max(leftY, rightY) + 8
  doc.setFontSize(14)
  doc.setFont('helvetica', 'bold')
  doc.text(`Quote ${quote.ref}`, 14, y)

  drawBillingTable(doc, autoTable, y + 5, {
    rows: quote.lines,
    net: Number(quote.totalHT),
    gross: Number(quote.totalTTC),
    netOnly: quote.netOnly,
  })

  doc.save(`Quote_${quote.ref}.pdf`)
}
