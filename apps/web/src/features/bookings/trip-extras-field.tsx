import { useRef } from 'react'
import { Check, Pencil, X } from 'lucide-react'
import type { UseFormReturn } from 'react-hook-form'
import { extraAmounts } from '@cockpit/shared'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { FormField, FormItem, FormMessage } from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { NetGrossToggle } from './net-gross-toggle'
import { blankExtra, EXTRA_VAT_RATES, hasOpenLine, isLineComplete, payoutFrom, type ExtraLineValues, type ExtraValues } from './trip-extras'
import type { TripFormValues } from './trip-form-schema'

const vatLabel = (rate: number) => (rate === 0 ? 'No VAT' : `${rate * 100}%`)

/**
 * The booking's extras: free lines billed on top of it, each with what the
 * partner is paid for it (docs/feature-requests/booking-extras.md).
 */
export function TripExtrasField({
  form,
  disabled,
  noVat,
}: {
  form: UseFormReturn<TripFormValues>
  disabled: boolean
  /** The booking itself carries no VAT: a new line starts without any. */
  noVat: boolean
}) {
  const subContractor = form.watch('subContractor')
  // Un-ticking "Extra" by mistake must not lose what was typed: ticking it again brings it back.
  const removed = useRef<ExtraValues[]>([])

  return (
    <FormField
      control={form.control}
      name="extras"
      render={({ field }) => {
        const extras = field.value
        const set = (next: ExtraValues[]) => {
          field.onChange(next)
          form.clearErrors('extras')
        }
        const replace = (index: number, patch: Partial<ExtraValues>) =>
          set(extras.map((extra, i) => (i === index ? { ...extra, ...patch } : extra)))

        return (
          <FormItem className="col-span-6 gap-3 border-t pt-3 lg:col-span-12">
            <Label className="w-fit">
              <Checkbox
                checked={extras.length > 0}
                disabled={disabled}
                onCheckedChange={(checked) => {
                  if (checked === true) set(removed.current.length > 0 ? removed.current : [blankExtra(noVat)])
                  else {
                    removed.current = extras
                    set([])
                  }
                }}
              />
              Extra
            </Label>
            {extras.map((extra, i) => (
              <div key={i} role="group" aria-label={`Extra ${i + 1}`} className="grid gap-2 border-b pb-3">
                <ExtraLine
                  line={extra}
                  name="extra"
                  disabled={disabled}
                  onChange={(patch) => replace(i, patch)}
                  onRemove={() => set(extras.filter((_, other) => other !== i))}
                />
                {subContractor && (
                  <div className="ml-3 grid gap-2 border-l-2 border-[#dfbd69] pl-3 italic">
                    <Label className="w-fit font-normal">
                      <Checkbox
                        checked={!!extra.payout}
                        // It copies the extra, so that one is finished first.
                        disabled={disabled || (!extra.done && !extra.payout)}
                        onCheckedChange={(checked) => replace(i, { payout: checked === true ? payoutFrom(extra) : null })}
                      />
                      Partner payout
                    </Label>
                    {extra.payout && (
                      <ExtraLine
                        line={extra.payout}
                        name="payout"
                        disabled={disabled}
                        onChange={(patch) => replace(i, { payout: { ...extra.payout!, ...patch } })}
                        onRemove={() => replace(i, { payout: null })}
                      />
                    )}
                  </div>
                )}
              </div>
            ))}
            {extras.length > 0 && !hasOpenLine(extras, subContractor) && (
              <Button type="button" variant="outline" className="w-fit" disabled={disabled} onClick={() => set([...extras, blankExtra(noVat)])}>
                Add
              </Button>
            )}
            <FormMessage />
          </FormItem>
        )
      }}
    />
  )
}

const LINE_GRID =
  'grid grid-cols-[4.5rem_minmax(0,1fr)_auto] items-end gap-2 md:grid-cols-[minmax(0,1fr)_4.5rem_7rem_auto_6rem_5.5rem_auto]'

function ExtraLine({
  line,
  name,
  disabled,
  onChange,
  onRemove,
}: {
  line: ExtraLineValues
  name: 'extra' | 'payout'
  disabled: boolean
  onChange: (patch: Partial<ExtraLineValues>) => void
  onRemove: () => void
}) {
  const complete = isLineComplete(line)
  const gross = complete
    ? extraAmounts({ ...line, quantity: line.quantity, unitPriceEur: line.unitPriceEur }).gross.toFixed(2)
    : null
  const validate = () => complete && onChange({ done: true })
  // Two decimals at most, as the API takes them; an emptied box is "not typed yet".
  const amount = (text: string) => (text === '' ? undefined : Math.round(Number(text) * 100) / 100)
  const number = (label: string, key: 'quantity' | 'unitPriceEur', className?: string) => (
    <Label className={cn('grid gap-1.5', className)}>
      {label}
      <Input
        type="number"
        min={0}
        step="any"
        disabled={disabled}
        value={line[key] ?? ''}
        onChange={(e) => onChange({ [key]: amount(e.target.value) })}
      />
    </Label>
  )
  const remove = (
    <Button type="button" variant="outline" size="icon" disabled={disabled} aria-label={`Remove this ${name}`} onClick={onRemove}>
      <X />
    </Button>
  )

  if (line.done) {
    return (
      <div className={cn(LINE_GRID, 'items-center text-sm')}>
        <span className="col-span-3 break-words md:col-span-1">{line.description}</span>
        <span className="md:text-right">× {line.quantity}</span>
        <span className="text-right">{line.unitPriceEur?.toFixed(2)} €</span>
        <span className="text-muted-foreground text-xs">{line.incVat ? 'Gross' : 'Net'}</span>
        <span className="text-muted-foreground text-xs">{line.vatRate === 0 ? 'No VAT' : `VAT ${vatLabel(line.vatRate)}`}</span>
        <span className="text-right font-semibold">{gross} €</span>
        <div className="flex justify-end gap-1.5">
          <Button type="button" variant="outline" size="icon" disabled={disabled} aria-label={`Edit this ${name}`} onClick={() => onChange({ done: false })}>
            <Pencil />
          </Button>
          {remove}
        </div>
      </div>
    )
  }

  return (
    // Enter validates the line instead of saving the whole booking.
    <div
      className={LINE_GRID}
      onKeyDown={(e) => {
        if (e.key !== 'Enter' || !(e.target instanceof HTMLInputElement)) return
        e.preventDefault()
        validate()
      }}
    >
      <Label className="col-span-3 grid gap-1.5 md:col-span-1">
        Description
        <Input value={line.description} maxLength={200} disabled={disabled} placeholder="Free text" onChange={(e) => onChange({ description: e.target.value })} />
      </Label>
      {number('Qty', 'quantity')}
      {number('Unit price €', 'unitPriceEur')}
      <NetGrossToggle gross={line.incVat} onChange={(incVat) => onChange({ incVat })} disabled={disabled} label={`${name === 'extra' ? 'Extra' : 'Payout'} unit price`} />
      <Label className="grid gap-1.5">
        VAT
        <Select value={String(line.vatRate)} disabled={disabled} onValueChange={(rate) => onChange({ vatRate: Number(rate) })}>
          <SelectTrigger className="w-full" aria-label="VAT">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {EXTRA_VAT_RATES.map((rate) => (
              <SelectItem key={rate} value={String(rate)}>
                {vatLabel(rate)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Label>
      <span className="self-center text-right text-sm font-semibold md:mt-5">{gross ? `${gross} €` : '—'}</span>
      <div className="flex justify-end gap-1.5">
        <Button type="button" size="icon" disabled={disabled || !complete} aria-label={`Validate this ${name}`} onClick={validate}>
          <Check />
        </Button>
        {remove}
      </div>
    </div>
  )
}
