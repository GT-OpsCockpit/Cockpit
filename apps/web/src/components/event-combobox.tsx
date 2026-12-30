import { useState, type ComponentProps } from 'react'
import { useClientEventsControllerList } from '@cockpit/shared/api'
import type { ClientEventEntity, ClientEventsControllerListParams } from '@cockpit/shared/api'
import { useDebouncedSearch } from '@/lib/use-debounced-value'
import { SearchCombobox } from '@/components/search-combobox'

const PICKER_LIMIT = 20
const PICKER_DEBOUNCE_MS = 300

/** How a picker names an event: two clients can each have a "Gala". */
export const eventLabel = (event: { name: string; ref: string }) => `${event.name} (${event.ref})`

type EventComboboxProps = Omit<
  ComponentProps<typeof SearchCombobox>,
  'options' | 'onChange' | 'searchValue' | 'onSearchChange' | 'loading'
> & {
  onChange: (ref: string, event: ClientEventEntity | null) => void
  /** Which events are offered, narrowed by the API: the list is paginated. */
  query?: Omit<ClientEventsControllerListParams, 'search' | 'limit' | 'page'>
  /** False while what `query` depends on is not known yet. */
  enabled?: boolean
  /** Filter bars: the row that goes back to no filter. */
  allLabel?: string
}

/** Picks a client's event — the bookings, drivers, vehicles and Invoicing share it. */
export function EventCombobox({ onChange, query, enabled = true, allLabel, ...props }: EventComboboxProps) {
  const [search, setSearch] = useState('')
  const { debounced, pending } = useDebouncedSearch(search, PICKER_DEBOUNCE_MS)
  const events = useClientEventsControllerList(
    { ...query, search: debounced || undefined, limit: PICKER_LIMIT },
    { query: { enabled } },
  )
  const found = events.data?.data ?? []

  return (
    <SearchCombobox
      searchPlaceholder="Search event…"
      {...props}
      onChange={(ref) => onChange(ref, found.find((e) => e.ref === ref) ?? null)}
      options={[
        ...(allLabel ? [{ value: '', label: allLabel }] : []),
        ...found.map((e) => ({ value: e.ref, label: eventLabel(e), description: e.client.name })),
      ]}
      searchValue={search}
      onSearchChange={setSearch}
      loading={pending || events.isFetching}
    />
  )
}
