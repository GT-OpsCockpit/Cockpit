import { useState } from 'react'
import { FileText } from 'lucide-react'
import { toast } from 'sonner'
import type { QuoteEntity } from '@cockpit/shared/api'
import {
  getQuotesControllerListQueryKey,
  quotesControllerIssuer,
  useMetaControllerGetMeta,
  useQuotesControllerDelete,
  useQuotesControllerList,
  useTripsControllerList,
} from '@cockpit/shared/api'
import { clientDisplayName } from '@cockpit/shared'
import { ConfirmActionDialog } from '@/components/confirm-action-dialog'
import { FilterCard } from '@/components/filter-card'
import { PageTitle } from '@/components/layout/page-title'
import { Button } from '@/components/ui/button'
import { getApiErrorMessage } from '@/lib/api-error'
import { queryClient } from '@/lib/query-client'
import { filtersChanged } from '@/lib/utils'
import { quotableView } from '../bookings/trip-views'
import { useTripEvents } from '../bookings/use-trip-events'
import { useTripSelection } from '../invoicing/use-trip-selection'
import { QuotableTripsTable } from './quotable-trips-table'
import { QuoteCreateDialog } from './quote-create-dialog'
import { QuoteFiltersBar } from './quote-filters-bar'
import { downloadQuotePdf } from './quote-pdf'
import { defaultQuoteFilters } from './quote-view'
import { QuotesTable } from './quotes-table'

/** Turns existing bookings into a quote (docs/feature-requests/quote-page.md). */
export function QuotesPage() {
  useTripEvents()
  const [filters, setFilters] = useState(defaultQuoteFilters)
  const resetFilters = () => setFilters(defaultQuoteFilters())
  const hasActiveFilters = filtersChanged(filters, defaultQuoteFilters())

  const trips = useTripsControllerList(quotableView(filters)).data ?? []
  const quotes = useQuotesControllerList().data ?? []
  const meta = useMetaControllerGetMeta()
  const countryNameByCode = Object.fromEntries((meta.data?.countries ?? []).map((c) => [c.code, c.name]))

  const { selectedRefs, selectedTrips, account, toggle, select } = useTripSelection(trips)
  const [creating, setCreating] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<QuoteEntity | null>(null)
  const deleteQuote = useQuotesControllerDelete()

  const download = async (quote: QuoteEntity) => {
    try {
      await downloadQuotePdf(quote, await quotesControllerIssuer(), countryNameByCode)
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Error making the PDF.'))
    }
  }

  const confirmDelete = async () => {
    if (!deleteTarget) return
    try {
      await deleteQuote.mutateAsync({ ref: deleteTarget.ref })
      toast.success(`Quote ${deleteTarget.ref} deleted.`)
      void queryClient.invalidateQueries({ queryKey: getQuotesControllerListQueryKey() })
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Error deleting the quote.'))
    } finally {
      setDeleteTarget(null)
    }
  }

  const hint =
    selectedTrips.length === 0
      ? 'Tick the bookings to quote'
      : account
        ? `${selectedTrips.length} ticked for ${clientDisplayName(account)}`
        : 'Tick bookings of a single customer or event'

  return (
    <div className="grid gap-6">
      <PageTitle />

      <FilterCard hasActiveFilters={hasActiveFilters} onReset={resetFilters} collapsible>
        <QuoteFiltersBar filters={filters} onChange={setFilters} />
      </FilterCard>

      <div className="grid gap-2">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="font-semibold">Bookings</h2>
          <span className="text-muted-foreground text-sm">{hint}</span>
          <Button className="ml-auto max-md:w-full" disabled={!account} onClick={() => setCreating(true)}>
            <FileText />
            Create quote{selectedTrips.length > 0 ? ` (${selectedTrips.length})` : ''}
          </Button>
        </div>
        <QuotableTripsTable
          trips={trips}
          selectedRefs={selectedRefs}
          onToggle={toggle}
          onSelect={select}
          hasActiveFilters={hasActiveFilters}
          onResetFilters={resetFilters}
        />
      </div>

      <div className="grid gap-2">
        <div className="flex items-center gap-3">
          <h2 className="font-semibold">Quotes</h2>
          <span className="text-muted-foreground text-sm">{quotes.length ? `${quotes.length} quote(s).` : ''}</span>
        </div>
        <QuotesTable quotes={quotes} onDownload={(quote) => void download(quote)} onDelete={setDeleteTarget} />
      </div>

      {creating && account && (
        <QuoteCreateDialog
          trips={selectedTrips}
          account={account}
          onClose={() => setCreating(false)}
          onCreated={(quote) => {
            setCreating(false)
            select([])
            void download(quote)
          }}
        />
      )}
      <ConfirmActionDialog
        open={!!deleteTarget}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title={`Delete quote ${deleteTarget?.ref ?? ''}?`}
        description="Its bookings are not affected. The number will not be used again."
        confirmLabel="Delete"
        pending={deleteQuote.isPending}
        onConfirm={confirmDelete}
      />
    </div>
  )
}
