import { useState } from 'react'
import { toast } from 'sonner'
import type { ClientBaseEntity, QuoteEntity, TripEntity } from '@cockpit/shared/api'
import { getQuotesControllerListQueryKey, useQuotesControllerCreate } from '@cockpit/shared/api'
import { billingLines, clientDisplayName } from '@cockpit/shared'
import { queryClient } from '@/lib/query-client'
import { getApiErrorMessage } from '@/lib/api-error'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Spinner } from '@/components/ui/spinner'
import { defaultValidUntil, quoteDay } from './quote-view'

const euros = (amount: number) => `${amount.toFixed(2)} €`

/** Shows what the ticked bookings come to, and asks how long the quote holds. Mounted while open. */
export function QuoteCreateDialog({
  trips,
  account,
  onClose,
  onCreated,
}: {
  trips: TripEntity[]
  account: ClientBaseEntity
  onClose: () => void
  onCreated: (quote: QuoteEntity) => void
}) {
  const [validUntil, setValidUntil] = useState(defaultValidUntil)
  const [refPo, setRefPo] = useState(account.refPoOther ?? '')
  const createQuote = useQuotesControllerCreate()

  const lines = billingLines(trips)
  const net = lines.reduce((sum, l) => sum + l.net, 0)
  const gross = lines.reduce((sum, l) => sum + l.gross, 0)

  const create = async () => {
    try {
      const quote = await createQuote.mutateAsync({ data: { tripRefs: trips.map((t) => t.ref), validUntil, refPo } })
      toast.success(`Quote ${quote.ref} created.`)
      void queryClient.invalidateQueries({ queryKey: getQuotesControllerListQueryKey() })
      onCreated(quote)
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Error creating the quote.'))
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Create quote</DialogTitle>
          <DialogDescription>
            {clientDisplayName(account)} · {trips.length} booking{trips.length === 1 ? '' : 's'}
          </DialogDescription>
        </DialogHeader>
        <ul className="max-h-60 divide-y overflow-y-auto rounded-lg border text-sm">
          {lines.map((line, index) => (
            <li key={index} className="flex justify-between gap-3 px-3 py-2">
              <span>
                <span className="text-muted-foreground text-xs">
                  {quoteDay(line.date)} · {line.category}
                </span>
                <br />
                {[line.pickup, line.dropoff].filter(Boolean).join(' → ')}
              </span>
              <span className="shrink-0 tabular-nums">{euros(line.gross)}</span>
            </li>
          ))}
        </ul>
        <div className="grid grid-cols-2 gap-3">
          <div className="grid gap-1.5">
            <Label htmlFor="quote-valid-until">Valid until</Label>
            <Input id="quote-valid-until" type="date" value={validUntil} onChange={(e) => setValidUntil(e.target.value)} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="quote-ref-po">Ref/PO (optional)</Label>
            <Input id="quote-ref-po" value={refPo} onChange={(e) => setRefPo(e.target.value)} />
          </div>
        </div>
        <dl className="grid grid-cols-[auto_auto] justify-end gap-x-6 text-right text-sm tabular-nums">
          <dt>Total Net</dt>
          <dd>{euros(net)}</dd>
          <dt>VAT</dt>
          <dd>{euros(gross - net)}</dd>
          <dt className="font-semibold">Total Gross</dt>
          <dd className="font-semibold">{euros(gross)}</dd>
        </dl>
        <p className="text-muted-foreground text-xs">These amounts are frozen: a later change to a booking does not change the quote.</p>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={!validUntil || createQuote.isPending} onClick={() => void create()}>
            {createQuote.isPending && <Spinner />}
            Create quote
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
