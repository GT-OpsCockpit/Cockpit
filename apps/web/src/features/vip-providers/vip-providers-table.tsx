import { Pencil, Plane } from 'lucide-react'
import { useMetaControllerGetMeta } from '@cockpit/shared/api'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { TableCard } from '@/components/table-card'
import { EmptyState } from '@/components/empty-state'
import { formatAmount, retailPrice, vipCurrency } from './vip-money'
import type { VipProviderEntity } from './vip-providers-api'
import { MobileViewCell, MobileViewHead, RefButton } from '@/components/mobile-view'

/** The retail price of a rate, as written in the list. */
const quoted = (rate: number, markUp: number, currency: string) =>
  formatAmount(retailPrice(String(rate), String(markUp)) ?? 0, currency)

/** One row per airport a provider serves (two when departures differ from arrivals), each with its own rates. */
export function VipProvidersTable({
  providers,
  loading,
  onEdit,
}: {
  providers: VipProviderEntity[]
  loading: boolean
  onEdit: (provider: VipProviderEntity) => void
}) {
  const meta = useMetaControllerGetMeta()
  const currencyOf = (countryCode: string) =>
    vipCurrency((meta.data?.countries ?? []).find((c) => c.code === countryCode)?.currency)

  return (
    <TableCard>
      <Table className="min-w-0 md:table-fixed max-md:[&_:is(th,td):not(:nth-child(1),:nth-child(2),:nth-child(5),:last-child)]:hidden">
        <colgroup>
          <col className="max-md:hidden w-[17%]" />
          <col className="max-md:hidden w-[8%]" />
          <col className="max-md:hidden w-[7%]" />
          <col className="max-md:hidden w-[19%]" />
          <col className="max-md:hidden w-[11%]" />
          <col className="max-md:hidden w-[10%]" />
          <col className="max-md:hidden w-[13%]" />
          <col className="max-md:hidden w-[8%]" />
          <col className="max-md:hidden w-[7%]" />
        </colgroup>
        <TableHeader>
          <TableRow>
            <TableHead>Name</TableHead>
            <TableHead>Airport</TableHead>
            <TableHead>Country</TableHead>
            <TableHead>Contact</TableHead>
            <TableHead className="text-right">Base rate</TableHead>
            <TableHead className="text-right">Incl. pax / lugg.</TableHead>
            <TableHead className="text-right">Extra pax / lugg.</TableHead>
            <TableHead className="text-right">Mark Up</TableHead>
            <TableHead>Action</TableHead>
          <MobileViewHead />
</TableRow>
        </TableHeader>
        <TableBody>
          {loading ? (
            <TableRow>
              <TableCell colSpan={9} className="text-muted-foreground text-center text-sm">
                Loading…
              </TableCell>
            </TableRow>
          ) : providers.length === 0 ? (
            <TableRow>
              <TableCell colSpan={9}>
                <EmptyState
                  icon={Plane}
                  title="No VIP M&G providers to display"
                  description="Providers of VIP Meet & Greet service at commercial airports will appear here."
                />
              </TableCell>
            </TableRow>
          ) : (
            providers.flatMap((provider) =>
              provider.rates.flatMap((rate) => {
                const currency = currencyOf(provider.countryCode)
                // France only: prices may be quoted incl. VAT (TTC); everywhere else they are excl. VAT (HT).
                const vatTag = provider.pricesIncludeVat ? 'TTC' : 'HT'
                // One row when departures cost the same as arrivals, else one per direction.
                const lines = rate.sameForDepartures
                  ? [{ direction: 'Arr. & Dep.', grid: rate }]
                  : [
                      { direction: 'Arrivals', grid: rate },
                      {
                        direction: 'Departures',
                        grid: {
                          baseRate: rate.departureBaseRate ?? 0,
                          paxIncluded: rate.departurePaxIncluded ?? 0,
                          luggageIncluded: rate.departureLuggageIncluded ?? 0,
                          extraPaxRate: rate.departureExtraPaxRate ?? 0,
                          extraLuggageRate: rate.departureExtraLuggageRate ?? 0,
                          markUpPercent: rate.departureMarkUpPercent ?? 0,
                        },
                      },
                    ]
                return lines.map(({ direction, grid }) => (
                  <TableRow key={`${provider.id}-${rate.airportIata}-${direction}`}>
                    <TableCell className="text-xs font-medium"><RefButton onClick={() => onEdit(provider)}>{provider.name}</RefButton></TableCell>
                    <TableCell className="text-xs">
                      <div className="font-medium">{rate.airportIata}</div>
                      <div className="text-muted-foreground whitespace-nowrap text-[10px]">{direction}</div>
                    </TableCell>
                    <TableCell className="text-xs">{provider.countryCode || '—'}</TableCell>
                    <TableCell className="text-xs">
                      <a className="text-primary block truncate underline" href={`mailto:${provider.email}`}>
                        {provider.email}
                      </a>
                      <div className="text-muted-foreground whitespace-nowrap text-[10px]">{provider.phone}</div>
                    </TableCell>
                    <TableCell
                      className="text-right text-xs tabular-nums"
                      title={`Provider rate ${formatAmount(grid.baseRate, currency)} ${vatTag}`}
                    >
                      {quoted(grid.baseRate, grid.markUpPercent, currency)}
                      <div className="text-muted-foreground text-[10px]">{vatTag}</div>
                    </TableCell>
                    <TableCell className="text-right text-xs tabular-nums">
                      {grid.paxIncluded} / {grid.luggageIncluded}
                    </TableCell>
                    <TableCell
                      className="text-right text-xs tabular-nums"
                      title={`Provider rates ${formatAmount(grid.extraPaxRate, currency)} / ${formatAmount(grid.extraLuggageRate, currency)} ${vatTag}`}
                    >
                      {quoted(grid.extraPaxRate, grid.markUpPercent, currency)} /{' '}
                      {quoted(grid.extraLuggageRate, grid.markUpPercent, currency)}
                    </TableCell>
                    <TableCell className="text-right text-xs tabular-nums">{grid.markUpPercent}%</TableCell>
                    <TableCell>
                      <Button type="button" variant="ghost" size="icon" title="Edit" onClick={() => onEdit(provider)}>
                        <Pencil className="size-3.5" />
                      </Button>
                    </TableCell>
                  <MobileViewCell onClick={() => onEdit(provider)} />
</TableRow>
                ))
              }),
            )
          )}
        </TableBody>
      </Table>
    </TableCard>
  )
}
