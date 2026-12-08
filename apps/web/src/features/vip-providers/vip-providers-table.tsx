import { Pencil, Plane } from 'lucide-react'
import { useMetaControllerGetMeta } from '@cockpit/shared/api'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { TableCard } from '@/components/table-card'
import { EmptyState } from '@/components/empty-state'
import { formatAmount, retailPrice, vipCurrency } from './vip-money'
import type { VipProviderEntity } from './vip-providers-api'

/** The retail price of a rate, as written in the list. */
const quoted = (rate: number, markUp: number, currency: string) =>
  formatAmount(retailPrice(String(rate), String(markUp)) ?? 0, currency)

/** One row per airport a provider serves: the same provider shows once for each, with that airport's own rates. */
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
      <Table className="table-fixed">
        <colgroup>
          <col className="w-[17%]" />
          <col className="w-[8%]" />
          <col className="w-[7%]" />
          <col className="w-[19%]" />
          <col className="w-[11%]" />
          <col className="w-[10%]" />
          <col className="w-[13%]" />
          <col className="w-[8%]" />
          <col className="w-[7%]" />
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
              provider.rates.map((rate) => {
                const currency = currencyOf(provider.countryCode)
                return (
                  <TableRow key={`${provider.id}-${rate.airportIata}`}>
                    <TableCell className="text-xs font-medium">{provider.name}</TableCell>
                    <TableCell className="text-xs font-medium">{rate.airportIata}</TableCell>
                    <TableCell className="text-xs">{provider.countryCode || '—'}</TableCell>
                    <TableCell className="text-xs">
                      <a className="text-primary block truncate underline" href={`mailto:${provider.email}`}>
                        {provider.email}
                      </a>
                      <div className="text-muted-foreground whitespace-nowrap text-[10px]">{provider.phone}</div>
                    </TableCell>
                    <TableCell
                      className="text-right text-xs tabular-nums"
                      title={`Provider rate ${formatAmount(rate.baseRate, currency)} HT`}
                    >
                      {quoted(rate.baseRate, rate.markUpPercent, currency)}
                    </TableCell>
                    <TableCell className="text-right text-xs tabular-nums">
                      {rate.paxIncluded} / {rate.luggageIncluded}
                    </TableCell>
                    <TableCell
                      className="text-right text-xs tabular-nums"
                      title={`Provider rates ${formatAmount(rate.extraPaxRate, currency)} / ${formatAmount(rate.extraLuggageRate, currency)} HT`}
                    >
                      {quoted(rate.extraPaxRate, rate.markUpPercent, currency)} /{' '}
                      {quoted(rate.extraLuggageRate, rate.markUpPercent, currency)}
                    </TableCell>
                    <TableCell className="text-right text-xs tabular-nums">{rate.markUpPercent}%</TableCell>
                    <TableCell>
                      <Button type="button" variant="ghost" size="icon" title="Edit" onClick={() => onEdit(provider)}>
                        <Pencil className="size-3.5" />
                      </Button>
                    </TableCell>
                  </TableRow>
                )
              }),
            )
          )}
        </TableBody>
      </Table>
    </TableCard>
  )
}
