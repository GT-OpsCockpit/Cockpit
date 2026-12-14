import { useState } from 'react'
import { useTripsControllerFilterValues, type TripsControllerFilterValuesParams } from '@cockpit/shared/api'
import { useDebouncedSearch } from '@/lib/use-debounced-value'
import { SearchCombobox } from '@/components/search-combobox'

const PICKER_DEBOUNCE_MS = 300

/**
 * A filter box that suggests what earlier bookings already hold (passenger
 * names, accounts' Ref/PO). Part of a value can still be typed and used as is.
 * Not a text input on purpose: the browser autofills those with the signed-in
 * user's email.
 */
export function TripValueFilter({
  id,
  field,
  category,
  value,
  onChange,
  placeholder,
}: Pick<TripsControllerFilterValuesParams, 'field' | 'category'> & {
  id: string
  value: string
  onChange: (value: string) => void
  placeholder: string
}) {
  const [search, setSearch] = useState('')
  const { debounced, pending } = useDebouncedSearch(search, PICKER_DEBOUNCE_MS)
  const suggestions = useTripsControllerFilterValues({ field, category, search: debounced || undefined })

  return (
    <SearchCombobox
      id={id}
      value={value}
      onChange={(v) => {
        onChange(v)
        setSearch('')
      }}
      options={(suggestions.data?.values ?? []).map((v) => ({ value: v, label: v }))}
      placeholder={placeholder}
      searchPlaceholder={placeholder}
      searchValue={search}
      onSearchChange={setSearch}
      loading={pending || suggestions.isFetching}
      allowCustomValue
    />
  )
}
