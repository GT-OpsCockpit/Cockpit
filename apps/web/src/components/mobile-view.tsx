import type { ReactNode } from 'react'
import { Eye } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { TableCell, TableHead } from '@/components/ui/table'

/**
 * Phone-only helpers for the lists. On a phone a list keeps its two or three
 * key columns and ends with an eye button that opens the record; the other
 * columns (and the desktop Action column) are hidden by a class on the table.
 */

/** Header of the eye column — absent on desktop. */
export function MobileViewHead() {
  return <TableHead className="w-12 md:hidden" aria-label="View" />
}

/** The eye button at the end of a row — absent on desktop. */
export function MobileViewCell({ onClick, label = 'View' }: { onClick: () => void; label?: string }) {
  return (
    <TableCell className="px-1 text-center md:hidden" onClick={(e) => e.stopPropagation()}>
      <Button type="button" variant="ghost" size="icon" className="text-primary" title={label} aria-label={label} onClick={onClick}>
        <Eye className="size-4" />
      </Button>
    </TableCell>
  )
}

/** A reference that opens the record on a phone; plain text on desktop. */
export function RefButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      className="text-left max-md:text-primary max-md:underline md:pointer-events-none"
      onClick={(e) => {
        e.stopPropagation()
        onClick()
      }}
    >
      {children}
    </button>
  )
}

/** The eye of a booking row: opens the booking's own page in a new tab — absent on desktop. */
export function MobileBookingLinkCell({ bookingRef }: { bookingRef: string }) {
  return (
    <TableCell className="px-1 text-center md:hidden" onClick={(e) => e.stopPropagation()}>
      <a
        href={`/bookings/${bookingRef}`}
        target="_blank"
        rel="noreferrer"
        title={`View ${bookingRef}`}
        aria-label={`View ${bookingRef}`}
        className="text-primary hover:bg-accent inline-flex size-9 items-center justify-center rounded-md"
      >
        <Eye className="size-4" />
      </a>
    </TableCell>
  )
}
