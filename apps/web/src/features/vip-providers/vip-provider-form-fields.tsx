import type { UseFormReturn } from 'react-hook-form'
import { Minus, Plus } from 'lucide-react'
import { priceWithMarkUp } from '@cockpit/shared'
import { EmailInput } from '@/components/email-input'
import { PhoneInput } from '@/components/phone-input'
import { SearchCombobox } from '@/components/search-combobox'
import { useCountryOptions } from '@/hooks/use-country-options'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form'
import { MARK_UP_PERCENTS, type VipProviderFormValues } from './vip-provider-form-schema'

const REQUIRED_MARK = "after:text-destructive after:-ml-1 after:content-['*']"

type RateName = 'baseRate' | 'paxIncluded' | 'luggageIncluded' | 'extraPaxRate' | 'extraLuggageRate'

/**
 * Field order, which is also the Tab order: Name; Email, Phone; Country;
 * Airport(s) with a "+" for another; then the prices — Base rate, Nb Pax incl.,
 * Nb Lugg. incl. / Extra Pax rate, Extra Lugg. rate, Mark Up %. Every field is
 * required to save.
 */
export function VipProviderFormFields({ form }: { form: UseFormReturn<VipProviderFormValues> }) {
  const countryCode = form.watch('countryCode') ?? ''
  const countryOptions = useCountryOptions()
  const airports = form.watch('airports') ?? ['']
  const airportsError = form.formState.errors.airports

  // What will be quoted: each rate plus the mark-up, rounded up to a multiple of 5 €.
  const [baseRate, extraPaxRate, extraLuggageRate, markUp] = form.watch([
    'baseRate',
    'extraPaxRate',
    'extraLuggageRate',
    'markUpPercent',
  ])
  const quote = (value: string) => `${priceWithMarkUp(Number(value), Number(markUp))} €`
  const quoteReady = [baseRate, extraPaxRate, extraLuggageRate, markUp].every(
    (v) => v !== '' && v !== undefined && Number.isFinite(Number(v)),
  )

  const setAirports = (next: string[]) =>
    form.setValue('airports', next, { shouldDirty: true, shouldValidate: form.formState.isSubmitted })

  const rate = (name: RateName, label: string, step: string) => (
    <FormField
      control={form.control}
      name={name}
      render={({ field }) => (
        <FormItem>
          <FormLabel className={REQUIRED_MARK}>{label}</FormLabel>
          <FormControl>
            <Input type="number" inputMode="decimal" min={0} step={step} {...field} />
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  )

  return (
    <div className="grid gap-3">
      <FormField
        control={form.control}
        name="name"
        render={({ field }) => (
          <FormItem>
            <FormLabel className={REQUIRED_MARK}>Name</FormLabel>
            <FormControl>
              <Input placeholder="Company providing the VIP Meet & Greet" {...field} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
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

      <FormField
        control={form.control}
        name="countryCode"
        render={({ field }) => (
          <FormItem>
            <FormLabel className={REQUIRED_MARK}>Country</FormLabel>
            <FormControl>
              <SearchCombobox
                value={field.value ?? ''}
                onChange={field.onChange}
                options={countryOptions}
                placeholder="Country…"
                searchPlaceholder="Search country…"
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />

      <div className="grid gap-1.5">
        <span className={`text-sm leading-none font-medium ${REQUIRED_MARK}`}>Airport(s)</span>
        <div className="flex flex-wrap items-start gap-2">
          {airports.map((_, index) => (
            <FormField
              key={index}
              control={form.control}
              name={`airports.${index}`}
              render={({ field }) => (
                <FormItem className="w-24">
                  <div className="flex items-center gap-1">
                    <FormControl>
                      <Input
                        aria-label={`Airport ${index + 1}`}
                        placeholder="CDG"
                        maxLength={3}
                        className="uppercase"
                        {...field}
                        onChange={(e) => field.onChange(e.target.value.toUpperCase())}
                      />
                    </FormControl>
                    {airports.length > 1 && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="size-7 shrink-0"
                        title="Remove this airport"
                        onClick={() => setAirports(airports.filter((_, i) => i !== index))}
                      >
                        <Minus className="size-3.5" />
                      </Button>
                    )}
                  </div>
                  <FormMessage />
                </FormItem>
              )}
            />
          ))}
          <Button
            type="button"
            variant="outline"
            size="icon"
            title="Add another airport"
            onClick={() => setAirports([...airports, ''])}
          >
            <Plus className="size-4" />
          </Button>
        </div>
        {airportsError?.message && <p className="text-destructive text-sm">{airportsError.message}</p>}
        {airportsError?.root?.message && <p className="text-destructive text-sm">{airportsError.root.message}</p>}
      </div>

      <div className="grid gap-3 border-t pt-3">
        <span className="text-sm font-semibold">Prices</span>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {rate('baseRate', 'Base rate (€)', '0.01')}
          {rate('paxIncluded', 'Nb Pax incl.', '1')}
          {rate('luggageIncluded', 'Nb Lugg. incl.', '1')}
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {rate('extraPaxRate', 'Extra Pax rate (€)', '0.01')}
          {rate('extraLuggageRate', 'Extra Lugg. rate (€)', '0.01')}
          <FormField
            control={form.control}
            name="markUpPercent"
            render={({ field }) => (
              <FormItem>
                <FormLabel className={REQUIRED_MARK}>Mark Up %</FormLabel>
                <Select value={field.value ?? ''} onValueChange={field.onChange}>
                  <FormControl>
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="Select…" />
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
        {quoteReady && (
          <p className="text-muted-foreground text-xs">
            Quoted with Mark Up, rounded up to a multiple of 5 €: base {quote(baseRate)} · extra pax{' '}
            {quote(extraPaxRate)} · extra lugg. {quote(extraLuggageRate)}
          </p>
        )}
      </div>
    </div>
  )
}
