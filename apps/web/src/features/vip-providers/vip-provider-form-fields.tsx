import { useFieldArray, type FieldPath, type UseFormReturn } from 'react-hook-form'
import { Plane, Plus, Trash2 } from 'lucide-react'
import { useMetaControllerGetMeta } from '@cockpit/shared/api'
import { cn } from '@/lib/utils'
import { EmailInput } from '@/components/email-input'
import { PhoneInput } from '@/components/phone-input'
import { SearchCombobox } from '@/components/search-combobox'
import { useCountryOptions } from '@/hooks/use-country-options'
import { CountryFlag } from '@/components/country-flag'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form'
import {
  blankRate,
  departureKey,
  MARK_UP_PERCENTS,
  RATE_FIELDS,
  type RateKey,
  type VipProviderFormValues,
} from './vip-provider-form-schema'
import { currencySymbol, formatAmount, needsUsdEquivalent, retailPrice, toUsd, vipCurrency } from './vip-money'
import { useEurPerUnit } from './vip-fx'
import { useVipAirports } from './vip-providers-api'

const REQUIRED_MARK = "after:text-destructive after:-ml-1 after:content-['*']"

/** The fields that hold an amount of money (the others are counts). */
const MONEY: RateKey[] = ['baseRate', 'extraPaxRate', 'extraLuggageRate']

/**
 * Field order, which is also the Tab order: Name; Country; Email, Phone; then
 * one block per airport — Airport; Arrivals (Base rate, Nb Pax incl., Nb Lugg.
 * incl.; Extra Pax rate, Extra Lugg. rate, Mark Up %); Departures, the same six
 * unless "Same for departures" is ticked. Every field is required to save.
 */
export function VipProviderFormFields({ form }: { form: UseFormReturn<VipProviderFormValues> }) {
  const countryCode = form.watch('countryCode') ?? ''
  const countryOptions = useCountryOptions()
  const meta = useMetaControllerGetMeta()
  const airports = useVipAirports()
  const { fields, append, remove } = useFieldArray({ control: form.control, name: 'rates' })

  const area = form.watch('area') ?? ''
  const allCountries = meta.data?.countries ?? []
  const usStates = allCountries.filter((c) => c.code.startsWith('US-'))
  // One "United States" in the list; its states are picked in Area.
  const providerCountryOptions = [
    ...countryOptions.filter((o) => !o.value.startsWith('US-')),
    ...(usStates.length > 0
      ? [{ value: 'US', label: 'United States (US)', prefix: <CountryFlag code="US" /> }]
      : []),
  ].sort((a, b) => a.label.localeCompare(b.label))
  const isUs = countryCode === 'US'
  const country = isUs
    ? (usStates.find((c) => c.code === area) ?? usStates[0])
    : allCountries.find((c) => c.code === countryCode)
  const currency = vipCurrency(country?.currency)
  const withUsd = needsUsdEquivalent(country)
  const eurPerLocal = useEurPerUnit(currency, withUsd)
  const eurPerUsd = useEurPerUnit('USD', withUsd)
  const airportOptions = (airports.data ?? []).map((a) => ({ value: a.iata, label: `${a.name} (${a.iata})` }))
  const rootError = form.formState.errors.rates?.root?.message ?? form.formState.errors.rates?.message

  // Prices incl. VAT (TTC) rather than excl. VAT (HT): a choice for a provider in France only.
  const inFrance = countryCode === 'FR'
  const includesVat = inFrance && !!form.watch('pricesIncludeVat')
  const vatTag = includesVat ? 'TTC' : 'HT'

  /** One of the six cells of a grid. Every cell has the same three lines (label, input, note) so the rows line up. */
  const cell = (index: number, key: RateKey | 'markUp', departures: boolean) => {
    const name = (
      key === 'markUp'
        ? departures
          ? `rates.${index}.departureMarkUpPercent`
          : `rates.${index}.markUpPercent`
        : departures
          ? `rates.${index}.${departureKey(key)}`
          : `rates.${index}.${key}`
    ) as FieldPath<VipProviderFormValues>
    const markUpName = (departures ? `rates.${index}.departureMarkUpPercent` : `rates.${index}.markUpPercent`) as FieldPath<VipProviderFormValues>

    if (key === 'markUp') {
      return (
        <FormField
          key={name}
          control={form.control}
          name={name}
          render={({ field }) => (
            <FormItem className="gap-1.5">
              <FormLabel className={cn('whitespace-nowrap', REQUIRED_MARK)}>Mark Up %</FormLabel>
              <Select value={String(field.value ?? '')} onValueChange={field.onChange}>
                <FormControl>
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="—" />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  {MARK_UP_PERCENTS.map((percent) => (
                    <SelectItem key={percent} value={String(percent)}>
                      {percent}%
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="min-h-4 text-xs" aria-hidden="true" />
              <FormMessage />
            </FormItem>
          )}
        />
      )
    }

    const meta = RATE_FIELDS.find((f) => f.key === key)!
    const money = MONEY.includes(key)
    const retail = money ? retailPrice(String(form.watch(name) ?? ''), String(form.watch(markUpName) ?? '')) : null
    return (
      <FormField
        key={name}
        control={form.control}
        name={name}
        render={({ field }) => (
          <FormItem className="gap-1.5">
            <FormLabel className={cn('whitespace-nowrap', REQUIRED_MARK)}>
              {meta.label}
              {money ? ` (${vatTag})` : ''}
            </FormLabel>
            <div className="relative">
              <FormControl>
                <Input
                  type="number"
                  inputMode={money ? 'decimal' : 'numeric'}
                  min={0}
                  step={money ? '0.01' : '1'}
                  placeholder="—"
                  className={money ? 'pr-8' : undefined}
                  {...field}
                  value={String(field.value ?? '')}
                />
              </FormControl>
              {money && (
                <span className="text-muted-foreground pointer-events-none absolute inset-y-0 right-2 flex items-center text-sm">
                  {currencySymbol(currency)}
                </span>
              )}
            </div>
            <p className="text-muted-foreground min-h-4 text-xs">
              {money && (
                <>
                  Retail price: {retail === null ? '—' : formatAmount(retail, currency)}
                  {retail !== null && withUsd && eurPerLocal && eurPerUsd
                    ? ` (≈ ${toUsd(retail, eurPerLocal, eurPerUsd).toLocaleString('en-GB')} USD)`
                    : ''}
                </>
              )}
            </p>
            <FormMessage />
          </FormItem>
        )}
      />
    )
  }

  const grid = (index: number, departures: boolean) => (
    <div className="grid grid-cols-1 items-start gap-x-3 gap-y-1 sm:grid-cols-3">
      {cell(index, 'baseRate', departures)}
      {cell(index, 'paxIncluded', departures)}
      {cell(index, 'luggageIncluded', departures)}
      {cell(index, 'extraPaxRate', departures)}
      {cell(index, 'extraLuggageRate', departures)}
      {cell(index, 'markUp', departures)}
    </div>
  )

  return (
    <div className="grid gap-4">
      <FormField
        control={form.control}
        name="name"
        render={({ field }) => (
          <FormItem>
            <FormLabel className={REQUIRED_MARK}>Name</FormLabel>
            <FormControl>
              <Input placeholder="e.g. Riviera VIP Services" {...field} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />

      <FormField
        control={form.control}
        name="countryCode"
        render={({ field }) => (
          <FormItem>
            <FormLabel className={REQUIRED_MARK}>Country</FormLabel>
            <FormControl>
              <SearchCombobox
                className="sm:max-w-xs"
                value={field.value ?? ''}
                onChange={(value) => {
                  field.onChange(value)
                  if (value !== 'US') form.setValue('area', '')
                  // VAT-inclusive prices only exist for a provider in France.
                  if (value !== 'FR') form.setValue('pricesIncludeVat', false)
                }}
                options={providerCountryOptions}
                placeholder="Country…"
                searchPlaceholder="Search country…"
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />

      {isUs && (
        <FormField
          control={form.control}
          name="area"
          render={({ field }) => (
            <FormItem>
              <FormLabel className={REQUIRED_MARK}>Area</FormLabel>
              <FormControl>
                <SearchCombobox
                  className="sm:max-w-xs"
                  value={field.value ?? ''}
                  onChange={field.onChange}
                  options={usStates.map((state) => ({
                    value: state.code,
                    label: state.name.replace(/^United States \((.*)\)$/, '$1'),
                  }))}
                  placeholder="State…"
                  searchPlaceholder="Search state…"
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <FormField
          control={form.control}
          name="email"
          render={({ field }) => (
            <FormItem>
              <FormLabel className={REQUIRED_MARK}>Email</FormLabel>
              <FormControl>
                <EmailInput value={field.value ?? ''} onChange={field.onChange} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="phone"
          render={({ field }) => (
            <FormItem>
              <FormLabel className={REQUIRED_MARK}>Phone</FormLabel>
              <FormControl>
                <PhoneInput value={field.value ?? ''} onChange={field.onChange} countryCode={countryCode} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      </div>

      <div className="grid gap-1 border-t pt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold">Airports &amp; rates</h3>
          {inFrance && (
            <FormField
              control={form.control}
              name="pricesIncludeVat"
              render={({ field }) => (
                <FormItem className="flex flex-row items-center gap-2 space-y-0">
                  <span className={cn('text-sm', !field.value ? 'font-medium' : 'text-muted-foreground')}>Excl. VAT</span>
                  <FormControl>
                    <Switch
                      checked={!!field.value}
                      onCheckedChange={field.onChange}
                      aria-label="Prices include VAT"
                    />
                  </FormControl>
                  <span className={cn('text-sm', field.value ? 'font-medium' : 'text-muted-foreground')}>Incl. VAT</span>
                </FormItem>
              )}
            />
          )}
        </div>
        <p className="text-muted-foreground text-xs">
          One rate grid and mark-up per airport (arrivals, and departures when they differ), rates{' '}
          {includesVat ? 'incl. VAT (TTC)' : 'net of VAT (HT)'} in the country&apos;s currency. Retail price = rate ÷ (1 −
          mark-up), rounded up.
        </p>
      </div>

      {fields.map((item, index) => {
        const same = !!form.watch(`rates.${index}.sameForDepartures`)
        return (
          <div key={item.id} className="bg-muted/30 grid gap-4 rounded-lg border p-4">
            <div className="flex items-start justify-between gap-2">
              <FormField
                control={form.control}
                name={`rates.${index}.airportIata`}
                render={({ field }) => (
                  <FormItem className="min-w-0 flex-1">
                    <FormLabel className={`flex items-center gap-1.5 ${REQUIRED_MARK}`}>
                      <Plane className="size-3.5" aria-hidden="true" />
                      Airport
                    </FormLabel>
                    <FormControl>
                      <SearchCombobox
                        value={field.value ?? ''}
                        onChange={(value) => field.onChange(value.toUpperCase())}
                        options={airportOptions}
                        placeholder="Airport or IATA code…"
                        searchPlaceholder="Search airport or type its IATA code…"
                        allowCustomValue
                        customValueLabel={(search) => `Use code ${search.toUpperCase()}`}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              {fields.length > 1 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="mt-6 shrink-0"
                  title="Remove this airport"
                  onClick={() => remove(index)}
                >
                  <Trash2 className="size-4" />
                </Button>
              )}
            </div>

            <section className="grid gap-2">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-1.5">
                <h4 className="text-sm font-semibold">Arrivals</h4>
                <FormField
                  control={form.control}
                  name={`rates.${index}.sameForDepartures`}
                  render={({ field }) => (
                    <FormItem className="flex flex-row items-center gap-2 space-y-0">
                      <FormControl>
                        <Checkbox checked={!!field.value} onCheckedChange={(checked) => field.onChange(checked === true)} />
                      </FormControl>
                      <FormLabel className="font-normal">Same for departures</FormLabel>
                    </FormItem>
                  )}
                />
              </div>
              {grid(index, false)}
            </section>

            {same ? (
              <p className="text-muted-foreground text-xs">Departures: same prices as the arrivals.</p>
            ) : (
              <section className="grid gap-2">
                <div className="border-b pb-1.5">
                  <h4 className="text-sm font-semibold">Departures</h4>
                </div>
                {grid(index, true)}
              </section>
            )}
          </div>
        )
      })}

      {rootError && <p className="text-destructive text-sm">{rootError}</p>}

      <Button
        type="button"
        variant="outline"
        className="border-dashed font-normal"
        onClick={() => append(blankRate())}
      >
        <Plus className="size-4" />
        Add another airport
      </Button>
    </div>
  )
}
