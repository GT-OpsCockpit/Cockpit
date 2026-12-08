import { useState } from 'react'
import { useDebouncedValue } from '@/lib/use-debounced-value'
import { PageTitle } from '@/components/layout/page-title'
import { FilterCard } from '@/components/filter-card'
import { FilterField } from '@/components/filter-field'
import { Input } from '@/components/ui/input'
import { VipProviderCreateDialog } from './vip-provider-create-dialog'
import { VipProviderEditDialog } from './vip-provider-edit-dialog'
import { VipProvidersTable } from './vip-providers-table'
import { useVipProvidersList, type VipProviderEntity } from './vip-providers-api'

/** Who provides the VIP Meet & Greet service at which commercial airport. */
export function VipProvidersPage() {
  const [search, setSearch] = useState('')
  const [editTarget, setEditTarget] = useState<VipProviderEntity | null>(null)
  const debouncedSearch = useDebouncedValue(search, 300)

  const providers = useVipProvidersList({ search: debouncedSearch || undefined })
  const hasActiveFilters = search.trim().length > 0

  return (
    <div className="grid gap-6">
      <div className="flex items-center justify-between">
        <PageTitle />
        <VipProviderCreateDialog />
      </div>

      <FilterCard hasActiveFilters={hasActiveFilters} onReset={() => setSearch('')}>
        <FilterField label="Search" htmlFor="vip-filter-search" className="w-80">
          <Input
            id="vip-filter-search"
            placeholder="Provider, airport (CDG), city or contact…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </FilterField>
      </FilterCard>

      <VipProvidersTable providers={providers.data ?? []} loading={providers.isLoading} onEdit={setEditTarget} />

      <VipProviderEditDialog provider={editTarget} onOpenChange={(open) => !open && setEditTarget(null)} />
    </div>
  )
}
