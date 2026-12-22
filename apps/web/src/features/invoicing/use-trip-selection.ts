import { useState } from 'react'
import type { TripEntity } from '@cockpit/shared/api'

/** The trips ticked for an invoice or a quote, both made for a single account. */
export function useTripSelection(trips: TripEntity[]) {
  // Kept as refs, so a ticked trip that a filter change drops from the list
  // simply stops counting.
  const [selectedRefs, setSelectedRefs] = useState<ReadonlySet<string>>(new Set())
  const selectedTrips = trips.filter((t) => selectedRefs.has(t.ref))
  // The ticked trips must all belong to the same Client or Event, whatever the
  // filter is set to.
  const accounts = new Set(selectedTrips.map((t) => t.client.ref))

  return {
    selectedRefs,
    selectedTrips,
    account: accounts.size === 1 ? selectedTrips[0].client : null,
    toggle: (trip: TripEntity) =>
      setSelectedRefs((prev) => {
        const next = new Set(prev)
        if (!next.delete(trip.ref)) next.add(trip.ref)
        return next
      }),
    select: (selected: TripEntity[]) => setSelectedRefs(new Set(selected.map((t) => t.ref))),
  }
}
