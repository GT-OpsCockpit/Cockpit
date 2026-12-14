import { useState, type ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { FilterResetButton } from '@/components/filter-reset-button'

/**
 * The frame every filter block sits in — deliberately the same visual language
 * as <TableCard> (`rounded-xl` + a light `ring`) so a page reads as one system:
 * the filters and the results they produce are two panels of the same kit, not
 * a loose row of inputs floating above a card.
 *
 * The reset button lives here rather than in each bar so its position is
 * identical on all 8 list pages — the page already holds `hasActiveFilters` /
 * `onReset` for its empty state, and used to pass them straight through.
 *
 * `collapsible` folds the filters behind their title on a phone, where they
 * would otherwise push the list off the first screen. No effect on desktop.
 */
export function FilterCard({
  title = 'Filters',
  hasActiveFilters,
  onReset,
  collapsible = false,
  className,
  children,
}: {
  title?: string
  hasActiveFilters: boolean
  onReset: () => void
  collapsible?: boolean
  className?: string
  children: ReactNode
}) {
  const [expanded, setExpanded] = useState(false)
  const folded = collapsible && !expanded
  return (
    <div data-slot="filter-card" className={cn('rounded-xl bg-card p-4 ring-1 ring-foreground/10', className)}>
      <div className={cn('mb-3 flex items-center justify-between gap-2', folded && 'max-md:mb-0')}>
        <h2 className={cn('text-muted-foreground text-sm font-semibold', collapsible && 'max-md:hidden')}>{title}</h2>
        {collapsible && (
          <Button
            type="button"
            variant="ghost"
            className="-ml-3 md:hidden"
            aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}
          >
            {title}
            <ChevronDown className={cn('transition-transform', expanded && 'rotate-180')} />
          </Button>
        )}
        <FilterResetButton onReset={onReset} hasActiveFilters={hasActiveFilters} />
      </div>
      <div className={cn(folded && 'max-md:hidden')}>{children}</div>
    </div>
  )
}
