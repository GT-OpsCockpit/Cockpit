import { FileText } from 'lucide-react'
import type { QuoteEntity } from '@cockpit/shared/api'
import { clientDisplayName } from '@cockpit/shared'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/empty-state'
import { TableCard } from '@/components/table-card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { buildQuoteMailto } from './quote-send'
import { bookingCount, isExpired, quoteDay } from './quote-view'

const euros = (amount: string) => `${Number(amount).toFixed(2)} €`

/** Every quote made, newest first, as the API lists them. */
export function QuotesTable({
  quotes,
  onDownload,
  onDelete,
}: {
  quotes: QuoteEntity[]
  onDownload: (quote: QuoteEntity) => void
  onDelete: (quote: QuoteEntity) => void
}) {
  return (
    <TableCard>
      <Table className="min-w-0 max-md:[&_:is(th,td):not(:nth-child(1),:nth-child(2),:last-child)]:hidden">
        <TableHeader>
          <TableRow>
            <TableHead>Quote</TableHead>
            <TableHead>Customer</TableHead>
            <TableHead>Bookings</TableHead>
            <TableHead>Ref/PO</TableHead>
            <TableHead>Valid until</TableHead>
            <TableHead>Net</TableHead>
            <TableHead>Gross</TableHead>
            <TableHead>Action</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {quotes.length === 0 ? (
            <TableRow>
              <TableCell colSpan={8} className="p-0 whitespace-normal">
                <EmptyState icon={FileText} title="No quote yet" description="Tick bookings above to create the first one." />
              </TableCell>
            </TableRow>
          ) : (
            quotes.map((quote) => {
              const validity = (
                <>
                  {quoteDay(quote.validUntil)}
                  {isExpired(quote) && (
                    <Badge variant="destructive" className="ml-1.5">
                      Expired
                    </Badge>
                  )}
                </>
              )
              return (
                <TableRow key={quote.ref}>
                  <TableCell className="text-sm">
                    <div className="font-semibold">{quote.ref}</div>
                    <div className="text-muted-foreground text-xs">{quoteDay(quote.createdAt)}</div>
                  </TableCell>
                  <TableCell className="text-sm whitespace-normal">
                    <div>{clientDisplayName(quote.client)}</div>
                    <div className="text-muted-foreground text-xs md:hidden">
                      <div>{quote.netOnly ? `${euros(quote.totalHT)} net` : `${euros(quote.totalTTC)} gross`}</div>
                      <div>Until {validity}</div>
                    </div>
                  </TableCell>
                  <TableCell className="text-sm">{bookingCount(quote)}</TableCell>
                  <TableCell className="text-sm">{quote.refPo || '–'}</TableCell>
                  <TableCell className="text-sm">{validity}</TableCell>
                  <TableCell className="text-sm">{euros(quote.totalHT)}</TableCell>
                  <TableCell className="text-sm">{euros(quote.totalTTC)}</TableCell>
                  <TableCell>
                    <div className="flex gap-1.5 max-md:flex-col">
                      <Button variant="outline" size="sm" onClick={() => onDownload(quote)}>
                        PDF
                      </Button>
                      <Button variant="outline" size="sm" asChild>
                        <a href={buildQuoteMailto(quote)}>Email</a>
                      </Button>
                      <Button variant="outline" size="sm" className="text-destructive" onClick={() => onDelete(quote)}>
                        Delete
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              )
            })
          )}
        </TableBody>
      </Table>
    </TableCard>
  )
}
