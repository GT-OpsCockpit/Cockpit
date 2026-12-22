import { useEffect, useState, type ReactNode } from 'react'
import { Check, ChevronsUpDown, X, type LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandLoading,
} from '@/components/ui/command'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'

export interface ComboboxOption {
  value: string
  label: string
  description?: string
  /**
   * Shown but not selectable — the legacy's greyed-out entries (e.g. "Local",
   * listed in every country's Area but only valid in France, see initAreaCombo
   * / common.js:832). Greying it out rather than dropping it is deliberate: an
   * absent option reads as "no such concept", a disabled one as "not here".
   */
  disabled?: boolean
  /**
   * Rendered before the label, in the list and on the trigger — the country
   * pickers' flag. Kept out of `label` because cmdk filters on that string,
   * and out of the shared `icon` prop because this one varies per option.
   */
  prefix?: ReactNode
}

interface SearchComboboxProps {
  value: string
  onChange: (value: string) => void
  options: ComboboxOption[]
  placeholder?: string
  emptyText?: string
  searchPlaceholder?: string
  /** Controlled search text — pass this + onSearchChange to drive an async/remote search (address, POC…). */
  searchValue?: string
  onSearchChange?: (value: string) => void
  /**
   * True while the options are on their way (typically `query.isFetching`,
   * debounce included). Without it a remote list silently keeps showing the
   * *previous* search's results, which reads as "the search did nothing"; and
   * a free-text field would offer "Use …" for a value about to land as an
   * option.
   */
  loading?: boolean
  /** Remote searches only: shown while `loading` and no result is on screen yet. */
  loadingText?: string
  /**
   * Lets the user commit whatever they typed, even when it matches no option
   * — the field then suggests rather than closes the list. Needed by Area,
   * constrained to the country's major cities yet still accepting a city that
   * isn't catalogued, exactly as the legacy's was.
   */
  allowCustomValue?: boolean
  /** `allowCustomValue` only: label of the row that commits the typed text. */
  customValueLabel?: (search: string) => string
  /**
   * Fallback label for `value` when it isn't in `options` — a remote search
   * only ever holds the current slice of results, so the selected item drops
   * out of it as soon as the user searches for something else. The combobox
   * already remembers every label it has itself displayed; this covers the
   * one case it cannot know, a value selected before this component mounted
   * (editing a trip whose client/driver no search has returned yet).
   */
  selectedLabel?: string
  disabled?: boolean
  className?: string
  /** Optional lucide icon rendered before the value, the way <InputGroupAddon align="inline-start"> does on plain inputs. */
  icon?: LucideIcon
  /**
   * Forwarded onto the trigger button so this composes with shadcn's <FormControl> the same way
   * <SelectTrigger> does elsewhere in the form — without these, <FormLabel>'s htmlFor pointed at
   * an id that was never rendered anywhere (no accessible name on the trigger button; see the
   * "Incorrect use of `<label for=…>`" DevTools warning documented in the Bookings handoff docs).
   */
  id?: string
  'aria-describedby'?: string
  'aria-invalid'?: boolean
  /**
   * For a standalone combobox with no <FormLabel>/htmlFor pairing (e.g. a
   * filter bar) — role="combobox" computes its accessible name from a
   * label, not from the trigger's own text content, so without this the
   * field has no accessible name at all despite showing a value visually.
   */
  'aria-label'?: string
  /**
   * Small fixed "×" on the trigger whenever there's a value to clear — on by
   * default, since every combobox that only picks from a list (Country,
   * Customer, Driver, POC…) otherwise has no way back to "nothing picked"
   * short of typing over it, which doesn't exist when there's nothing to
   * type. Set false for the rare field an empty value can't land on.
   */
  clearable?: boolean
}

interface RememberedOption {
  label: string
  prefix?: ReactNode
}

/**
 * Remembers the label (and prefix) of every option this combobox has
 * displayed, so the trigger keeps showing the selected item's name after that
 * item falls out of a remote search's results.
 *
 * Deliberately state + effect, not a ref mutated during render: the labels
 * change because a query (an external system) resolved, and this project's
 * React Compiler requires render purity — a memoized render could skip
 * re-running and read a stale ref.
 *
 * Freshness is decided on the label alone: `prefix` is a React element, rebuilt
 * on every render by callers that map their options inline, so comparing it
 * would report a change every time and loop the effect forever.
 */
function useOptionMemory(options: ComboboxOption[]): Map<string, RememberedOption> {
  const [memory, setMemory] = useState<Map<string, RememberedOption>>(new Map())

  useEffect(() => {
    setMemory((prev) => {
      let changed = false
      const next = new Map(prev)
      for (const option of options) {
        if (next.get(option.value)?.label !== option.label) {
          next.set(option.value, { label: option.label, prefix: option.prefix })
          changed = true
        }
      }
      return changed ? next : prev
    })
  }, [options])

  return memory
}

/** Generic searchable combobox (Popover + Command) — the shared primitive behind Country/Customer/Driver/Address/POC pickers. */
export function SearchCombobox({
  value,
  onChange,
  options,
  placeholder = 'Select…',
  emptyText = 'No results.',
  searchPlaceholder = 'Search…',
  searchValue,
  onSearchChange,
  loading = false,
  loadingText = 'Searching…',
  allowCustomValue = false,
  customValueLabel = (search) => `Use “${search}”`,
  selectedLabel,
  disabled,
  className,
  icon: Icon,
  id,
  'aria-describedby': ariaDescribedBy,
  'aria-invalid': ariaInvalid,
  'aria-label': ariaLabel,
  clearable = true,
}: SearchComboboxProps) {
  const [open, setOpen] = useState(false)
  // A free-text combobox has to read back what was typed in order to commit
  // it, so it drives the search box itself unless the caller already does
  // (remote mode). Cleared on close, or reopening would show the last search.
  const [ownSearch, setOwnSearch] = useState('')
  const remote = onSearchChange !== undefined
  const search = searchValue ?? (allowCustomValue ? ownSearch : undefined)
  const handleSearchChange = onSearchChange ?? (allowCustomValue ? setOwnSearch : undefined)
  const optionMemory = useOptionMemory(options)
  const selectedOption = options.find((o) => o.value === value)
  const remembered = optionMemory.get(value)
  // A free-text value is its own label — it is whatever the user typed, and
  // no option carries it.
  const currentLabel =
    selectedOption?.label ??
    remembered?.label ??
    // Only describes a value that is actually selected: once the field is
    // cleared (value ''), keeping the seed label painted the old driver back
    // on screen and made the × look broken even though the value was gone.
    (value ? selectedLabel : undefined) ??
    (allowCustomValue && value ? value : undefined)
  const currentPrefix = selectedOption?.prefix ?? remembered?.prefix

  const trimmedSearch = (search ?? '').trim()
  // Not while loading: the typed text may turn out to be one of the options,
  // and the row would then be swapped for it under the pointer.
  const showCustomValue =
    allowCustomValue &&
    !loading &&
    trimmedSearch.length > 0 &&
    !options.some((o) => !o.disabled && o.label.toLowerCase() === trimmedSearch.toLowerCase())

  const handleOpenChange = (next: boolean) => {
    setOpen(next)
    if (!next) setOwnSearch('')
  }

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          aria-describedby={ariaDescribedBy}
          aria-invalid={ariaInvalid}
          aria-label={ariaLabel}
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          disabled={disabled}
          className={cn('w-full min-w-0 justify-between font-normal', !currentLabel && 'text-muted-foreground', className)}
        >
          <span className="flex min-w-0 items-center gap-2">
            {Icon && <Icon className="size-4 shrink-0 opacity-60" aria-hidden="true" />}
            {currentLabel !== undefined && currentPrefix}
            <span className="min-w-0 truncate">{currentLabel ?? placeholder}</span>
          </span>
          <span className="ml-2 flex shrink-0 items-center gap-0.5">
            {clearable && currentLabel !== undefined && !disabled && (
              // A span, not a nested <button> — this sits inside the
              // trigger's own <button>, and a button-in-a-button is invalid
              // HTML that browsers silently mangle. stopPropagation keeps
              // the click from also reaching the trigger and popping the
              // list open right after clearing.
              <span
                role="button"
                tabIndex={0}
                aria-label="Clear"
                className="hover:bg-accent rounded-sm p-0.5"
                onClick={(e) => {
                  e.stopPropagation()
                  onChange('')
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.stopPropagation()
                    e.preventDefault()
                    onChange('')
                  }
                }}
              >
                <X className="size-3.5 opacity-60" aria-hidden="true" />
              </span>
            )}
            <ChevronsUpDown className="size-4 opacity-50" />
          </span>
        </Button>
      </PopoverTrigger>
      <PopoverContent
        // No fade-out: a list still on screen while closing takes the focus back
        // when its results change (cmdk focuses its search box each time the
        // highlighted row changes), which closed the next field just opened.
        className="w-[--radix-popover-trigger-width] p-0 data-[state=closed]:animate-none!"
        align="start"
        // Radix hands focus back to the trigger a tick after the list closes.
        // If something else already has it (the next field, opened in the
        // meantime), leave it there: stealing it closed that field again.
        onCloseAutoFocus={(event) => {
          if (document.activeElement && document.activeElement !== document.body) event.preventDefault()
        }}
      >
        <Command shouldFilter={!remote}>
          <CommandInput
            placeholder={searchPlaceholder}
            value={search}
            onValueChange={handleSearchChange}
            loading={loading}
          />
          {/*
            While a remote search is in flight the rows below still hold the
            *previous* query's results — dim them and show cmdk's <Command.Loading>
            so a search that returns the same (or no) rows still visibly does
            something. aria-busy lets a screen reader hear the same thing.
          */}
          <CommandList aria-busy={loading}>
            {loading && <CommandLoading>{loadingText}</CommandLoading>}
            {/* cmdk's <Command.Empty> renders on its own whenever nothing matched — gate it
                off while loading so an in-flight search never reads as "No results." */}
            {/* With a free-text row on screen there is always something to pick,
                so "No results." would be contradicting it. */}
            {!loading && !showCustomValue && <CommandEmpty>{emptyText}</CommandEmpty>}
            {showCustomValue && (
              <CommandGroup forceMount>
                <CommandItem
                  forceMount
                  value={`__custom__${trimmedSearch}`}
                  onSelect={() => {
                    onChange(trimmedSearch)
                    handleOpenChange(false)
                  }}
                >
                  <Check className={cn('mr-2 size-4', value === trimmedSearch ? 'opacity-100' : 'opacity-0')} />
                  <span>{customValueLabel(trimmedSearch)}</span>
                </CommandItem>
              </CommandGroup>
            )}
            <CommandGroup className={cn(loading && 'opacity-50 transition-opacity')}>
              {options.map((option) => (
                <CommandItem
                  // cmdk matches on this string when it does the filtering
                  // (local mode) — but labels aren't unique in remote results
                  // (two drivers can share a name), and same-value items
                  // highlight as one, so key off the real value there.
                  // Falls back to the label for the ""-valued "All …" reset
                  // row the filter bars prepend: cmdk treats an empty
                  // data-value as "no item", which would make that row
                  // unreachable by keyboard.
                  key={option.value}
                  value={remote ? option.value || option.label : option.label}
                  disabled={option.disabled}
                  onSelect={() => {
                    onChange(option.value)
                    handleOpenChange(false)
                  }}
                >
                  <Check className={cn('mr-2 size-4', value === option.value ? 'opacity-100' : 'opacity-0')} />
                  {option.prefix}
                  <div className="flex flex-col">
                    <span>{option.label}</span>
                    {option.description && (
                      <span className="text-muted-foreground text-xs">{option.description}</span>
                    )}
                  </div>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}
