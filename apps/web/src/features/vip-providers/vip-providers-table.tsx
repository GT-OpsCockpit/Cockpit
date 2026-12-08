import { Pencil, Plane } from 'lucide-react'
import { priceWithMarkUp } from '@cockpit/shared'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { TableCard } from '@/components/table-card'
import { EmptyState } from '@/components/empty-state'
import type { VipProviderEntity } from './vip-providers-api'

const eur = (amount: number) => `${amount.toLocaleString('en-GB', { maximumFractionDigits: 2 })} €`

/** The rate with the mark-up applied, rounded up to a multiple of 5 € — what is quoted. */
const quoted = (rate: number, markUpPercent: number) => eur(priceWithMarkUp(rate, markUpPercent))

export function VipProvidersTable({
  providers,
  loading,
  onEdit,
}: {
  providers: VipProviderEntity[]
  loading: boolean
  onEdit: (provider: VipProviderEntity) => void
}) {
  return (
    <TableCard>
      <Table className="table-fixed">
        <colgroup>
          <col className="w-[17%]" />
          <col className="w-[13%]" />
          <col className="w-[7%]" />
          <col className="w-[19%]" />
          <col className="w-[10%]" />
          <col className="w-[10%]" />
          <col className="w-[11%]" />
          <col className="w-[8%]" />
          <col className="w-[5%]" />
        </colgroup>
        <TableHeader>
          <TableRow>
            <TableHead>Name</TableHead>
            <TableHead>Airports</TableHead>
            <TableHead>Country</TableHead>
            <TableHead>Contact</TableHead>
            <TableHead className="text-right">Base rate (incl. Mark Up)</TableHead>
            <TableHead className="text-right">Incl. pax / lugg.</TableHead>
            <TableHead className="text-right">Extra pax / lugg. (incl. Mark Up)</TableHead>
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
            providers.map((provider) => (
              <TableRow key={provider.id}>
                <TableCell className="text-xs font-medium">{provider.name}</TableCell>
                <TableCell className="text-xs">
                  <div className="flex flex-wrap gap-1">
                    {provider.airports.map((iata) => (
                      <Badge key={iata} variant="secondary">
                        {iata}
                      </Badge>
                    ))}
                  </div>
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
                  title={`Provider rate ${eur(provider.baseRate)}`}
                >
                  {quoted(provider.baseRate, provider.markUpPercent)}
                </TableCell>
                <TableCell className="text-right text-xs tabular-nums">
                  {provider.paxIncluded} / {provider.luggageIncluded}
                </TableCell>
                <TableCell
                  className="text-right text-xs tabular-nums"
                  title={`Provider rates ${eur(provider.extraPaxRate)} / ${eur(provider.extraLuggageRate)}`}
                >
                  {quoted(provider.extraPaxRate, provider.markUpPercent)} /{' '}
                  {quoted(provider.extraLuggageRate, provider.markUpPercent)}
                </TableCell>
                <TableCell className="text-right text-xs tabular-nums">{provider.markUpPercent}%</TableCell>
                <TableCell>
                  <Button type="button" variant="ghost" size="icon" title="Edit" onClick={() => onEdit(provider)}>
                    <Pencil className="size-3.5" />
                  </Button>
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </TableCard>
  )
}
