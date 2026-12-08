import { useFieldArray, type UseFormReturn } from 'react-hook-form'
import { Plane, Plus, Trash2 } from 'lucide-react'
import { useMetaControllerGetMeta } from '@cockpit/shared/api'
import { EmailInput } from '@/components/email-input'
import { PhoneInput } from '@/components/phone-input'
import { SearchCombobox } from '@/components/search-combobox'
import { useCountryOptions } from '@/hooks/use-country-options'
import { CountryFlag } from '@/components/country-flag'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form'
import { blankRate, MARK_UP_PERCENTS, type VipProviderFormValues } from './vip-provider-form-schema'
import { currencySymbol, formatAmount, needsUsdEquivalent, retailPrice, toUsd, vipCurrency } from './vip-money'
import { useEurPerUnit } from './vip-fx'
import { useVipAirports } from './vip-providers-api'

const REQUIRED_MARK = "after:text-destructive after:-ml-1 after:content-['*']"

type RateAmountName = 'baseRate' | 'extraPaxRate' | 'extraLuggageRate'
type RateCountName = 'paxIncluded' | 'luggageIncluded'

/**
 * Field order, which is also the Tab order: Name; Country; Email, Phone; then
 * one block per airport — Airport; Base rate, Nb Pax incl., Nb Lugg. incl.;
 * Extra Pax rate, Extra Lugg. rate, Mark Up %. Every field is required to save.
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

  const amountField = (index: number, name: RateAmountName, label: string) => {
    const retail = retailPrice(form.watch(`rates.${index}.${name}`), form.watch(`rates.${index}.markUpPercent`))
    return (
      <FormField
        control={form.control}
        name={`rates.${index}.${name}`}
        render={({ field }) => (
          <FormItem>
            <FormLabel className={REQUIRED_MARK}>{label} (HT)</FormLabel>
            <div className="relative">
              <FormControl>
                <Input type="number" inputMode="decimal" min={0} step="0.01" placeholder="—" className="pr-7" {...field} />
              </FormControl>
              <span className="text-muted-foreground pointer-events-none absolute inset-y-0 right-2 flex items-center text-sm">
                {currencySymbol(currency)}
              </span>
            </div>
            <p className="text-muted-foreground text-xs">
              Retail price: {retail === null ? '—' : formatAmount(retail, currency)}
              {retail !== null && withUsd && eurPerLocal && eurPerUsd
                ? ` (≈ ${toUsd(retail, eurPerLocal, eurPerUsd).toLocaleString('en-GB')} USD)`
                : ''}
            </p>
            <FormMessage />
          </FormItem>
        )}
      />
    )
  }

  const countField = (index: number, name: RateCountName, label: string) => (
    <FormField
      control={form.control}
      name={`rates.${index}.${name}`}
      render={({ field }) => (
        <FormItem>
          <FormLabel className={REQUIRED_MARK}>{label}</FormLabel>
          <FormControl>
            <Input type="number" inputMode="numeric" min={0} step="1" placeholder="—" {...field} />
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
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

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_1fr]">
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
        <h3 className="text-sm font-semibold">Airports &amp; rates</h3>
        <p className="text-muted-foreground text-xs">
          One rate grid and mark-up per airport, rates net of VAT (HT) in the country&apos;s currency. Retail price =
          rate ÷ (1 − mark-up), rounded up.
        </p>
      </div>

      {fields.map((item, index) => (
        <div key={item.id} className="bg-muted/30 grid gap-3 rounded-lg border p-4">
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

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {amountField(index, 'baseRate', 'Base rate')}
            {countField(index, 'paxIncluded', 'Nb Pax incl.')}
            {countField(index, 'luggageIncluded', 'Nb Lugg. incl.')}
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {amountField(index, 'extraPaxRate', 'Extra Pax rate')}
            {amountField(index, 'extraLuggageRate', 'Extra Lugg. rate')}
            <FormField
              control={form.control}
              name={`rates.${index}.markUpPercent`}
              render={({ field }) => (
                <FormItem>
                  <FormLabel className={REQUIRED_MARK}>Mark Up %</FormLabel>
                  <Select value={field.value ?? ''} onValueChange={field.onChange}>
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
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
        </div>
      ))}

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
