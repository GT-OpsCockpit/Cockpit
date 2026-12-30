import { useState } from 'react'
import { Plus, X } from 'lucide-react'
import { useFieldArray, type UseFormReturn } from 'react-hook-form'
import { useClientsControllerList } from '@cockpit/shared/api'
import { useDebouncedSearch } from '@/lib/use-debounced-value'
import { useCountryOptions } from '@/hooks/use-country-options'
import { AreaField } from '@/components/area-field'
import { FormSection, FormSectionTitle } from '@/components/form-section'
import { SearchCombobox } from '@/components/search-combobox'
import { Button } from '@/components/ui/button'
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { emptyPlace, type EventFormValues } from './event-form-schema'

const PICKER_LIMIT = 20
const PICKER_DEBOUNCE_MS = 300

/** An event's name, its client, and one line per place: a country, an area, its own dates. */
export function EventFormFields({
  form,
  clientLabel,
}: {
  form: UseFormReturn<EventFormValues>
  /** Editing: the client's name, which cannot change — its number is in the event's. */
  clientLabel?: string
}) {
  const [search, setSearch] = useState('')
  const { debounced, pending } = useDebouncedSearch(search, PICKER_DEBOUNCE_MS)
  const clients = useClientsControllerList(
    { search: debounced || undefined, limit: PICKER_LIMIT },
    { query: { enabled: clientLabel === undefined } },
  )
  // Not the default `id`, which is the place's own.
  const places = useFieldArray({ control: form.control, name: 'places', keyName: 'key' })

  return (
    <div className="grid gap-6">
      <FormSection title="Event">
        <FormField
          control={form.control}
          name="name"
          render={({ field }) => (
            <FormItem className="col-span-6">
              <FormLabel>Event name</FormLabel>
              <FormControl>
                <Input {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="clientRef"
          render={({ field }) => (
            <FormItem className="col-span-6">
              <FormLabel>Client</FormLabel>
              <FormControl>
                <SearchCombobox
                  value={field.value}
                  onChange={field.onChange}
                  options={(clients.data?.data ?? []).map((c) => ({ value: c.ref, label: `${c.name} (${c.ref})` }))}
                  placeholder="Select client…"
                  searchPlaceholder="Search client…"
                  searchValue={search}
                  onSearchChange={setSearch}
                  loading={pending || clients.isFetching}
                  selectedLabel={clientLabel}
                  disabled={clientLabel !== undefined}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      </FormSection>

      <section className="grid gap-3">
        <FormSectionTitle>Places and dates</FormSectionTitle>
        {places.fields.map((place, index) => (
          <PlaceRow
            key={place.key}
            form={form}
            index={index}
            onRemove={places.fields.length > 1 ? () => places.remove(index) : undefined}
          />
        ))}
        <Button type="button" variant="outline" className="justify-self-start" onClick={() => places.append(emptyPlace())}>
          <Plus className="size-4" />
          Add
        </Button>
      </section>
    </div>
  )
}

function PlaceRow({
  form,
  index,
  onRemove,
}: {
  form: UseFormReturn<EventFormValues>
  index: number
  onRemove?: () => void
}) {
  const countryOptions = useCountryOptions()
  const countryCode = form.watch(`places.${index}.countryCode`)
  const startDate = form.watch(`places.${index}.startDate`)

  return (
    <div
      role="group"
      aria-label={`Place ${index + 1}`}
      className="bg-accent/40 grid grid-cols-2 items-start gap-3 rounded-md border p-3 lg:grid-cols-[1fr_1fr_9.5rem_9.5rem_2.25rem]"
    >
      <FormField
        control={form.control}
        name={`places.${index}.countryCode`}
        render={({ field }) => (
          <FormItem className="min-w-0">
            <FormLabel>Country</FormLabel>
            <FormControl>
              <SearchCombobox
                value={field.value}
                onChange={(value) => {
                  field.onChange(value)
                  // A city belongs to one country (legacy resetAreaField, common.js:871).
                  form.setValue(`places.${index}.area`, '')
                }}
                options={countryOptions}
                placeholder="Country…"
                searchPlaceholder="Search country…"
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={form.control}
        name={`places.${index}.area`}
        render={({ field }) => (
          <FormItem className="min-w-0">
            <FormLabel>Area</FormLabel>
            <FormControl>
              <AreaField countryCode={countryCode} value={field.value} onChange={field.onChange} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={form.control}
        name={`places.${index}.startDate`}
        render={({ field }) => (
          <FormItem className="min-w-0">
            <FormLabel>Start date</FormLabel>
            <FormControl>
              <Input type="date" {...field} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={form.control}
        name={`places.${index}.endDate`}
        render={({ field }) => (
          <FormItem className="min-w-0">
            <FormLabel>End date</FormLabel>
            <FormControl>
              <Input type="date" min={startDate || undefined} {...field} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      {onRemove && (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          title="Remove this place"
          aria-label={`Remove place ${index + 1}`}
          className="col-span-2 justify-self-end lg:col-span-1 lg:mt-[22px]"
          onClick={onRemove}
        >
          <X className="size-4" />
        </Button>
      )}
    </div>
  )
}
