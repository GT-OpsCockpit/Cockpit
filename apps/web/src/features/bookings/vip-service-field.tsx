import { useEffect } from 'react'
import type { UseFormReturn } from 'react-hook-form'
import { Checkbox } from '@/components/ui/checkbox'
import { FormControl, FormField, FormItem, FormLabel } from '@/components/ui/form'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useVipProvidersList, type VipProviderEntity } from '@/features/vip-providers/vip-providers-api'
import type { TripFormValues } from './trip-form-schema'

const IATA = /^[A-Z]{3}$/

/** The airports of the booking (pickup and/or drop-off) that carry an IATA code. */
export function bookingAirportCodes(pickupIata?: string, dropoffIata?: string): string[] {
  return [...new Set([pickupIata, dropoffIata].map((c) => (c ?? '').trim().toUpperCase()).filter((c) => IATA.test(c)))]
}

/** The registered providers serving any of the given airports, each once. */
export function providersForAirports(lists: (VipProviderEntity[] | undefined)[]): VipProviderEntity[] {
  const byId = new Map<string, VipProviderEntity>()
  for (const list of lists) for (const provider of list ?? []) byId.set(provider.id, provider)
  return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name))
}

/**
 * "VIP M&G Service", offered under the flight details when the pickup or the
 * drop-off is a commercial airport (it has an IATA code) for which a VIP Meet &
 * Greet provider is registered. One provider: a checkbox. Several: the checkbox
 * and a menu to pick which one.
 */
export function VipServiceField({
  form,
  className,
}: {
  form: UseFormReturn<TripFormValues>
  className?: string
}) {
  const codes = bookingAirportCodes(form.watch('pickupIata'), form.watch('dropoffIata'))
  const first = useVipProvidersList({ airportIata: codes[0] }, { enabled: codes.length > 0 })
  const second = useVipProvidersList({ airportIata: codes[1] }, { enabled: codes.length > 1 })
  const providers = providersForAirports([codes.length > 0 ? first.data : undefined, codes.length > 1 ? second.data : undefined])
  const loaded = codes.length > 0 && !first.isLoading && !second.isLoading
  const selectedId = form.watch('vipProviderId') ?? ''

  // A provider chosen for an airport the booking no longer has: back to none.
  useEffect(() => {
    if (loaded && selectedId && !providers.some((p) => p.id === selectedId)) {
      form.setValue('vipProviderId', '', { shouldDirty: true })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, selectedId, providers.map((p) => p.id).join(',')])

  if (providers.length === 0) return null

  return (
    <FormField
      control={form.control}
      name="vipProviderId"
      render={({ field }) => (
        <FormItem className={className}>
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 text-sm font-medium">
              <FormControl>
                <Checkbox
                  checked={!!field.value}
                  onCheckedChange={(checked) => field.onChange(checked === true ? providers[0].id : '')}
                />
              </FormControl>
              VIP M&amp;G Service
            </label>
            {providers.length === 1 && field.value && (
              <span className="text-muted-foreground text-sm">{providers[0].name}</span>
            )}
            {providers.length > 1 && field.value && (
              <>
                <FormLabel className="sr-only">VIP M&amp;G provider</FormLabel>
                <Select value={field.value} onValueChange={field.onChange}>
                  <FormControl>
                    <SelectTrigger className="w-64" aria-label="VIP M&G provider">
                      <SelectValue placeholder="Choose a provider…" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {providers.map((provider) => (
                      <SelectItem key={provider.id} value={provider.id}>
                        {provider.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </>
            )}
          </div>
        </FormItem>
      )}
    />
  )
}
