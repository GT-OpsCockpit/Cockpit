import { useState, type ComponentProps } from 'react'
import { Input } from '@/components/ui/input'
import { eurFromForeign, foreignFromEur } from './price-currency'

/** An amount typed in a foreign currency and held in euros, converted at `rate` (euros per one unit). */
export function ForeignAmountInput({
  eur,
  rate,
  onEurChange,
  onBlur,
  disabled,
  ...props
}: Omit<ComponentProps<typeof Input>, 'value' | 'onChange' | 'type'> & {
  eur: number | undefined
  rate: number | null
  onEurChange: (eur: number | undefined) => void
}) {
  // What is being typed, kept as text while the field has focus.
  const [draft, setDraft] = useState<string | null>(null)
  return (
    <Input
      {...props}
      type="number"
      disabled={disabled || !rate}
      value={draft ?? (eur !== undefined && rate ? String(foreignFromEur(eur, rate)) : '')}
      onChange={(e) => {
        setDraft(e.target.value)
        const typed = e.target.valueAsNumber
        onEurChange(Number.isNaN(typed) || !rate ? undefined : eurFromForeign(typed, rate))
      }}
      onBlur={(e) => {
        onBlur?.(e)
        setDraft(null)
      }}
    />
  )
}
