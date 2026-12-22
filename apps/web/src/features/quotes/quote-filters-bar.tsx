import { useState } from 'react'
import { useClientsControllerList } from '@cockpit/shared/api'
import { FilterField } from '@/components/filter-field'
import { SearchCombobox } from '@/components/search-combobox'
import { Input } from '@/components/ui/input'
import { useDebouncedSearch } from '@/lib/use-debounced-value'
import type { QuoteFilters } from './quote-view'

const PICKER_LIMIT = 20
const PICKER_DEBOUNCE_MS = 300

export function QuoteFiltersBar({ filters, onChange }: { filters: QuoteFilters; onChange: (filters: QuoteFilters) => void }) {
  const [search, setSearch] = useState('')
  const { debounced, pending } = useDebouncedSearch(search, PICKER_DEBOUNCE_MS)
  const accounts = useClientsControllerList({ search: debounced || undefined, limit: PICKER_LIMIT })
  const options = [
    { value: '', label: 'All accounts' },
    ...(accounts.data?.data ?? []).map((c) => ({ value: c.ref, label: c.name })),
  ]

  return (
    <div className="flex flex-wrap items-end gap-3">
      <FilterField label="Customer / Event" htmlFor="quote-account" className="w-60">
        <SearchCombobox
          id="quote-account"
          className="w-full"
          value={filters.clientRef}
          onChange={(clientRef) => onChange({ ...filters, clientRef })}
          options={options}
          placeholder="All accounts"
          searchPlaceholder="Search customer or event…"
          searchValue={search}
          onSearchChange={setSearch}
          loading={pending || accounts.isFetching}
        />
      </FilterField>
      <FilterField label="From" htmlFor="quote-from" className="w-36">
        <Input
          id="quote-from"
          type="date"
          value={filters.dateStart}
          onChange={(e) => onChange({ ...filters, dateStart: e.target.value })}
        />
      </FilterField>
      <FilterField label="To" htmlFor="quote-to" className="w-36">
        <Input id="quote-to" type="date" value={filters.dateEnd} onChange={(e) => onChange({ ...filters, dateEnd: e.target.value })} />
      </FilterField>
    </div>
  )
}
