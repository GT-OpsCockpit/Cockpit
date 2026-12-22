import { cn } from '@/lib/utils'

/** Net (excl. VAT) / Gross (incl. VAT) switch of a price. */
export function NetGrossToggle({
  gross,
  onChange,
  disabled = false,
  label,
}: {
  gross: boolean
  onChange: (gross: boolean) => void
  disabled?: boolean
  label: string
}) {
  const option = (isGross: boolean, text: string) => (
    <button
      type="button"
      disabled={disabled}
      aria-pressed={gross === isGross}
      aria-label={`${label} ${text.toLowerCase()}`}
      onClick={() => onChange(isGross)}
      className={cn(
        'h-9 px-3 text-sm transition-colors disabled:opacity-50',
        gross === isGross ? 'bg-primary text-primary-foreground font-medium' : 'text-muted-foreground hover:bg-muted',
      )}
    >
      {text}
    </button>
  )
  return (
    <div role="group" aria-label={`${label} net or gross`} className="inline-flex overflow-hidden rounded-md border">
      {option(false, 'Net')}
      {option(true, 'Gross')}
    </div>
  )
}
