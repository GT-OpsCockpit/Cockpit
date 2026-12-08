import { Pencil, Plane } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { TableCard } from '@/components/table-card'
import { EmptyState } from '@/components/empty-state'
import type { VipProviderEntity } from './vip-providers-api'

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
          <col className="w-[16%]" />
          <col className="w-[8%]" />
          <col className="w-[16%]" />
          <col className="w-[18%]" />
          <col className="w-[17%]" />
          <col className="w-[12%]" />
          <col className="w-[8%]" />
          <col className="w-[5%]" />
        </colgroup>
        <TableHeader>
          <TableRow>
            <TableHead>Provider</TableHead>
            <TableHead>Airport</TableHead>
            <TableHead>City / Country</TableHead>
            <TableHead>Services</TableHead>
            <TableHead>Contact</TableHead>
            <TableHead>Phone</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Action</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {loading ? (
            <TableRow>
              <TableCell colSpan={8} className="text-muted-foreground text-center text-sm">
                Loading…
              </TableCell>
            </TableRow>
          ) : providers.length === 0 ? (
            <TableRow>
              <TableCell colSpan={8}>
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
                  <div className="font-medium">{provider.airportIata}</div>
                  <div className="text-muted-foreground truncate text-[10px]" title={provider.airportName ?? ''}>
                    {provider.airportName ?? ''}
                  </div>
                </TableCell>
                <TableCell className="text-xs">
                  {[provider.city, provider.countryCode].filter(Boolean).join(', ') || '—'}
                </TableCell>
                <TableCell className="truncate text-xs" title={provider.services ?? ''}>
                  {provider.services || '—'}
                </TableCell>
                <TableCell className="text-xs">
                  <div className="truncate">{provider.contactName || '—'}</div>
                  <a className="text-primary block truncate text-[10px] underline" href={`mailto:${provider.email}`}>
                    {provider.email}
                  </a>
                </TableCell>
                <TableCell className="text-xs whitespace-nowrap">{provider.phone || '—'}</TableCell>
                <TableCell className="text-xs">
                  {provider.active ? <Badge variant="secondary">Active</Badge> : <Badge variant="outline">Inactive</Badge>}
                </TableCell>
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
