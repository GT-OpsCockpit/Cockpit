import { useState, useEffect, useRef, type ChangeEvent } from 'react'
import { toast } from 'sonner'
import { CalendarDays, CircleCheck, Clock, Eye, Folder, Info, MapPin, Plane, TriangleAlert, User, ArrowLeftRight } from 'lucide-react'
import { useFormState, type UseFormReturn } from 'react-hook-form'
import {
  getBaseUrl,
  geoControllerFlightCheck,
  geoControllerGeocodeTz,
  TripEntityService,
  useClientEventsControllerList,
  useClientsControllerList,
  useDriversControllerList,
  useFleetVehiclesControllerList,
  useGeoControllerGeocodeSearch,
  useMetaControllerGetMeta,
  usePartnersControllerList,
  usePassengersControllerList,
  useClientsControllerListPriceLists,
  useClientsControllerListContacts,
} from '@cockpit/shared/api'
import type { PassengerAddressEntity, PassengerRouteEntity, PriceListEntryEntity, TripEntity } from '@cockpit/shared/api'
import { billedAmount, confirmationRecipients, extrasTotal, formatPhoneDisplay, invoiceAmounts, isOutsideFrance, isVatExempt, retailCurrency } from '@cockpit/shared'
import { getApiErrorMessage } from '@/lib/api-error'
import { WHATSAPP_OFF } from './whatsapp-off'
import { cn } from '@/lib/utils'
import { useDebouncedSearch } from '@/lib/use-debounced-value'
import { SearchCombobox, type ComboboxOption } from '@/components/search-combobox'
import { AreaField } from '@/components/area-field'
import { eventLabel } from '@/components/event-combobox'
import { PhoneInput } from '@/components/phone-input'
import { useCountryOptions } from '@/hooks/use-country-options'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import { Textarea } from '@/components/ui/textarea'
import { Checkbox } from '@/components/ui/checkbox'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import type { TripFormValues } from './trip-form-schema'
import { NetGrossToggle } from './net-gross-toggle'
import { validatedExtras } from './trip-extras'
import { TripExtrasField } from './trip-extras-field'
import { routePriceChange, flightCheckBlocker, tripFormRules } from './trip-form-rules'
import { MAX_FILE_SIZE, NameboardUploadDialog } from './nameboard-upload-dialog'
import { VipServiceField } from './vip-service-field'
import { NAMEBOARD_BUTTON_WIDTH, NameboardLogoButton } from './nameboard-logo-button'

const NAMEBOARD_LOCKED_HINT = 'The nameboard applies to a pickup at an airport or a train station.'
import { ConfirmActionDialog } from '@/components/confirm-action-dialog'
import { FormSection } from '@/components/form-section'
import { applyBookingEdit, type BookingChange, type BookingMeta, type LocatedAddress } from './booking-draft'
import { STICKER_MAX_LENGTH, clientDisplayName, isLocalTrip, partnerLabel } from '@cockpit/shared'
import { partnerCarFits, partnerServesBooking, type BookingEnd } from './partner-zone'
import { ForeignAmountInput } from './foreign-amount-input'
import { useEntryCurrency, type EntryCurrency } from './use-entry-currency'
import { driverOptionLabel } from '@/features/drivers/driver-status'

/**
 * Marks a field the schema rejects when empty — including the ones that only
 * become required for a given service (Nb H for ASD, Info for SPEC, DO outside
 * ASD, see trip-form-schema.ts).
 *
 * Drawn by CSS rather than by a `<span>*</span>`: a real text node would land
 * inside the label, turning every `getByLabel('Country', { exact: true })` in
 * the e2e suite into a miss — including the ones aimed at the Client, Vehicle
 * and Settings forms, whose own Country field carries no asterisk. The `-ml-1`
 * walks back the label's own `gap-2` so the asterisk hugs the text.
 */
const REQUIRED_MARK = "after:text-destructive after:-ml-1 after:content-['*']"

const HOURS_OPTIONS = Array.from({ length: 47 }, (_, i) => i + 2) // 2..48
const POC_LOCKED_REASON = 'The driver is already in position — the on-site contact can no longer be changed.'

const NO_EVENT = '__none__'
const PICKER_LIMIT = 20
const PICKER_DEBOUNCE_MS = 300
// The address suggestions go out to Nominatim, so they wait longer than the
// in-house pickers do — the legacy's own address combobox used 450ms
// (makeAddressCombobox, common.js:1824). The endpoint needs two characters.
const ADDRESS_DEBOUNCE_MS = 450
const ADDRESS_MIN_CHARS = 2

export function TripFormFields({
  form,
  trip,
  disabled = false,
  priceDisabled = false,
  priceDisabledReason,
  clientFieldDisabled = false,
  hideVatMode = false,
  clientSeedOption = null,
  driverSeedOption = null,
  partnerSeedOption = null,
  regNbrSeedOption = null,
  pendingNameboardFile = null,
  onPendingNameboardFileChange,
}: {
  form: UseFormReturn<TripFormValues>
  /**
   * The trip being edited, if any (omit when creating a new booking). Seeds
   * the Customer/Driver/Partner/Reg Nbr comboboxes so the current selection's
   * label survives a fresh remote search that no longer includes it — these
   * are request-on-demand now (limit 20/query), not preloaded with the full
   * roster, see SearchCombobox's `selectedLabel`.
   */
  trip?: TripEntity | null
  /** Locks every field (edit dialog only — see docs/agents/permissions.md, trip:edit-past). */
  disabled?: boolean
  /** Locks just the price fields (edit dialog only — trip:edit-price). Redundant once `disabled` is set. */
  priceDisabled?: boolean
  priceDisabledReason?: string
  /** Locks just the Customer field (Events creation dialog, once an event is confirmed — see event-select-panel.tsx). */
  clientFieldDisabled?: boolean
  /** Hides the Net / Gross switches of the prices (Events bulk creation: not relevant there). */
  hideVatMode?: boolean
  /**
   * Seeds the Customer combobox with a customer no search has returned yet: the
   * confirmed event's, or a row-level prefill's. Ignored once `trip` is set (the
   * edit dialog's own seed takes priority).
   */
  clientSeedOption?: { value: string; label: string; email?: string | null } | null
  /** Seeds the Driver/Partner/Reg Nbr comboboxes the same way — used by BookingCreateDialog's row-level prefill (Drivers/Vehicles pages). Ignored once `trip` is set. */
  driverSeedOption?: { value: string; label: string } | null
  partnerSeedOption?: { value: string; label: string } | null
  regNbrSeedOption?: { value: string; label: string } | null
  /**
   * While creating a new booking (no `trip` yet, so no ref to attach a file
   * to), the Nameboard file picked here is held by the parent dialog and
   * uploaded right after the trip itself is created — one "Create" click
   * does both, rather than sending the user back to this form afterwards.
   */
  pendingNameboardFile?: File | null
  onPendingNameboardFileChange?: (file: File | null) => void
}) {
  const meta = useMetaControllerGetMeta()
  const [nameboardUploadOpen, setNameboardUploadOpen] = useState(false)

  const [clientSearch, setClientSearch] = useState('')
  const { debounced: debouncedClientSearch, pending: clientSearchPending } = useDebouncedSearch(clientSearch, PICKER_DEBOUNCE_MS)
  const clients = useClientsControllerList({ search: debouncedClientSearch || undefined, limit: PICKER_LIMIT })

  const [driverSearch, setDriverSearch] = useState('')
  const { debounced: debouncedDriverSearch, pending: driverSearchPending } = useDebouncedSearch(driverSearch, PICKER_DEBOUNCE_MS)

  // "No specific driver" — farming the job straight out to a Partner
  // *company* (Trip.directPartnerId), with nobody named on file yet. Its own
  // picker, separate from the partner-driver combobox above: a company and
  // one of its own drivers are never the same option in the same list.
  const [directPartnerSearch, setDirectPartnerSearch] = useState('')
  // The Partners endpoint has no server-side search/limit (it's a short list
  // by nature — sub-contractors, not the whole Drivers roster) — filtered
  // client-side instead, same list either way.
  const directPartners = usePartnersControllerList()

  // Who to call on site is now this customer's own registered contacts
  // (ClientContactsSection) rather than a fuzzy search across every client
  // and past booking — that global search used to surface another
  // customer's contact by name-only coincidence, which is worse than not
  // suggesting anything.

  const [regNbrSearch, setRegNbrSearch] = useState('')
  const { debounced: debouncedRegNbrSearch, pending: regNbrSearchPending } = useDebouncedSearch(regNbrSearch, PICKER_DEBOUNCE_MS)

  const service = form.watch('service')
  const subContractor = form.watch('subContractor')
  const subContractorNoDriver = form.watch('subContractorNoDriver')
  const countryCode = form.watch('countryCode')
  const vehicleType = form.watch('vehicleType')
  const clientRef = form.watch('clientRef')
  // Only an event's booking has a sticker (docs/feature-requests/event-sticker.md).
  const eventRef = form.watch('eventRef') ?? ''
  const isEventBooking = !!eventRef
  // A saved booking can be moved into one of its customer's open events, or out.
  const customerEvents = useClientEventsControllerList(
    { clientRef, status: 'open', limit: 100 },
    { query: { enabled: !!trip && !!clientRef } },
  )
  const eventOptions = (customerEvents.data?.data ?? []).map((e) => ({ ref: e.ref, name: e.name }))
  // Its own event stays offered once validated, while the booking is still its customer's.
  if (trip?.event && trip.client.ref === clientRef && !eventOptions.some((e) => e.ref === trip.event!.ref)) {
    eventOptions.push({ ref: trip.event.ref, name: trip.event.name })
  }
  // Where the client confirmation email goes: the account's main email (the
  // customer just picked, else the one the booking already has, else the
  // prefilled one), and the POC picked below, if any.
  const [pickedClientEmail, setPickedClientEmail] = useState<string | null | undefined>(undefined)
  const clientEmail =
    pickedClientEmail !== undefined
      ? pickedClientEmail
      : (clients.data?.data.find((c) => c.ref === clientRef)?.email ??
        (trip?.client.ref === clientRef ? trip?.client.email : null) ??
        (clientSeedOption?.value === clientRef ? clientSeedOption.email : null) ??
        null)
  const recipients = confirmationRecipients(clientEmail, form.watch('pocEmail'))
  const recipientList = recipients.join(' and ')

  // This customer's own registered contacts (Applicable clients' account
  // edit screen, ClientContactsSection) — offered as pickable options in the
  // POC Name combobox below. Never auto-filled: the dispatcher sees who's on
  // file and picks one (or types someone else) rather than the field silently
  // pre-filling and firing off a lookup the moment a client is set.
  const clientContacts = useClientsControllerListContacts(clientRef, {
    query: { enabled: !!clientRef },
  })

  const area = form.watch('area')
  const pickupLocation = form.watch('pickupLocation')
  const dropoffLocation = form.watch('dropoffLocation')
  const pickupPostalCode = form.watch('pickupPostalCode')
  const dropoffPostalCode = form.watch('dropoffPostalCode')
  const dropoffCountryCode = form.watch('dropoffCountryCode')
  const pickupIata = form.watch('pickupIata')
  const dropoffIata = form.watch('dropoffIata')
  const pickupIsAirport = form.watch('pickupIsAirport')
  const dropoffIsAirport = form.watch('dropoffIsAirport')
  const flightNumber = form.watch('flightNumber')
  const tailNbr = form.watch('tailNbr')
  const pickupDate = form.watch('pickupDate')
  const pickupTime = form.watch('pickupTime')
  const pickupTimezone = form.watch('pickupTimezone')
  const passengerRef = form.watch('passengerRef')

  // Scoped to the selected customer — "search the client's own passenger
  // roster" per the ask, not the whole database. Empty until a customer is
  // picked, same gating as the Driver/Reg Nbr pickers above.
  const passengers = usePassengersControllerList(
    { clientRef: clientRef || undefined },
    { query: { enabled: !!clientRef } },
  )
  // Named by their display name, not their ref: the field this feeds is
  // passengerName itself now (a single name field doubling as the lookup),
  // not a separate ref-only picker.
  const passengerOptions = (passengers.data ?? [])
    .filter((p) => p.name)
    .map((p) => ({ value: p.name, label: p.name }))
  const selectedPassenger = passengers.data?.find((p) => p.ref === passengerRef)

  // The client's own active rate cards — checked as the fallback once no
  // passenger-specific route matched (see findMatchingRoute below): a
  // negotiated per-passenger rate is more specific than the account's
  // general price list, so it wins when both would otherwise apply.
  const clientPriceLists = useClientsControllerListPriceLists(clientRef, {
    query: { enabled: !!clientRef },
  })
  const clientPriceListEntries: PriceListEntryEntity[] = (clientPriceLists.data ?? [])
    .filter((pl) => pl.active)
    .flatMap((pl) => pl.entries ?? [])
  // Handed to both PU and DO — a saved address doesn't say which end it's
  // for, the dispatcher picks it into whichever field needs it.
  const passengerAddressOptions = (selectedPassenger?.addresses ?? []).map((a: PassengerAddressEntity) => ({
    value: a.address,
    label: a.title,
    description: a.address,
  }))

  // A route is symmetric by default — "home to office" prices "office to
  // home" the same — unless the passenger has a *specific* route on file
  // for that other direction, which then wins for exactly that direction.
  // Checking the exact direction first, and only falling back to the
  // reverse, is what gives the specific route priority over the generic
  // reversed one when both exist.
  // Two geocoded addresses for the same place rarely come out byte-identical
  // (accents, punctuation, how much of the string got picked) — normalizing
  // and allowing either to contain the other is what lets a route saved once
  // still match a trip typed or picked slightly differently later.
  const normalizeAddress = (value: string) =>
    value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim()
      .replace(/\s+/g, ' ')
  const addressesMatch = (a: string, b: string) => {
    const na = normalizeAddress(a)
    const nb = normalizeAddress(b)
    return na === nb || na.includes(nb) || nb.includes(na)
  }

  const findMatchingRoute = (pickup: string | undefined, dropoff: string | undefined, vehicleTypeName: string | undefined) => {
    if (!selectedPassenger || !pickup) return undefined
    const matches = (route: PassengerRouteEntity, from: string, to: string) =>
      addressesMatch(route.pickupLocation, from) &&
      addressesMatch(route.dropoffLocation ?? '', to ?? '') &&
      (!route.vehicleType || route.vehicleType.name === vehicleTypeName)
    const sameDirection = (selectedPassenger.routes ?? []).find((route) => matches(route, pickup, dropoff ?? ''))
    if (sameDirection) return sameDirection
    if (!dropoff) return undefined
    return (selectedPassenger.routes ?? []).find((route) => matches(route, dropoff, pickup))
  }

  // A price list entry's pickup/dropoff is either one exact address or a
  // set of postal codes — an empty descriptor on one end (no address, no
  // codes) is read as "doesn't care", which is how a flat one-way fee with
  // no fixed destination gets expressed. The postal code side compares
  // against the geocoder's own structured postcode (tripPostalCode), never
  // against the address text — many real addresses simply don't spell their
  // postal code out ("Allée du Touret, Villeneuve-Loubet, France" doesn't).
  const normalizePostalCode = (code: string) => code.trim().toUpperCase().replace(/\s+/g, '')
  const endpointMatches = (
    tripAddress: string | undefined,
    tripPostalCode: string | undefined,
    tripCountryCode: string | undefined,
    entryLocation: string | null,
    entryPostalCodes: string[],
    entryCountryCode: string | null,
  ) => {
    if (!entryLocation && entryPostalCodes.length === 0) return true
    const addressOk = !!entryLocation && !!tripAddress && addressesMatch(entryLocation, tripAddress)
    // A postal code alone is ambiguous across countries (e.g. Monaco's 980xx
    // vs a French 06xxx sharing digits by coincidence), so when the entry
    // itself names a country, the trip's own end must agree with it. An
    // entry left without a country (older ones, or a dispatcher who didn't
    // set one) keeps matching as before — this only tightens entries that
    // opted into a country.
    const countryOk = !entryCountryCode || (!!tripCountryCode && entryCountryCode === tripCountryCode)
    const postalOk =
      entryPostalCodes.length > 0 &&
      !!tripPostalCode &&
      countryOk &&
      entryPostalCodes.some((code) => normalizePostalCode(code) === normalizePostalCode(tripPostalCode))
    return addressOk || postalOk
  }

  // Checked only once no passenger-specific route matched — the account's
  // general rate card is the fallback, not the first thing consulted; a
  // passenger's own negotiated rate is always more specific. Same
  // same-direction-first-then-reverse priority as findMatchingRoute above,
  // except the reverse leg here also requires the entry to say
  // `bidirectional`, since a client price list — unlike a passenger's own
  // routes — is written by someone who may only have priced one direction
  // on purpose.
  const findMatchingPriceListEntry = (
    pickup: string | undefined,
    pickupPostal: string | undefined,
    pickupCountry: string | undefined,
    dropoff: string | undefined,
    dropoffPostal: string | undefined,
    dropoffCountry: string | undefined,
    vehicleTypeName: string | undefined,
  ) => {
    if (!pickup && !pickupPostal) return undefined
    const matches = (
      entry: PriceListEntryEntity,
      fromAddress: string | undefined,
      fromPostal: string | undefined,
      fromCountry: string | undefined,
      toAddress: string | undefined,
      toPostal: string | undefined,
      toCountry: string | undefined,
    ) =>
      endpointMatches(fromAddress, fromPostal, fromCountry, entry.pickupLocation, entry.pickupPostalCodes ?? [], entry.pickupCountryCode) &&
      endpointMatches(toAddress, toPostal, toCountry, entry.dropoffLocation, entry.dropoffPostalCodes ?? [], entry.dropoffCountryCode) &&
      (!entry.vehicleType || entry.vehicleType.name === vehicleTypeName)
    const sameDirectionEntry = clientPriceListEntries.find((entry) =>
      matches(entry, pickup, pickupPostal, pickupCountry, dropoff, dropoffPostal, dropoffCountry),
    )
    if (sameDirectionEntry) return sameDirectionEntry
    if (!dropoff && !dropoffPostal) return undefined
    return clientPriceListEntries.find(
      (entry) =>
        entry.bidirectional && matches(entry, dropoff, dropoffPostal, dropoffCountry, pickup, pickupPostal, pickupCountry),
    )
  }

  // The retail rate is whatever this passenger is already known to pay for
  // this exact route, when one is on file — same "what it carries says it"
  // reasoning as everywhere else the form defers to a saved record over a
  // manual re-entry. Only ever fills the price in; it never clears a rate
  // the dispatcher typed for a one-off address that matches nothing.
  // The route's rate is proposed, never imposed: it fills the price in when the
  // route changes (or while the price is still empty) and stays editable. When
  // the route changes to one with no rate on file the price is cleared, so a
  // new one has to be typed. Keyed on what decides the match — not on the
  // entries array (new every render, which used to overwrite typed prices) —
  // and an existing booking keeps its saved price when it opens.
  const routeKey = [pickupLocation, dropoffLocation, vehicleType].join('|')
  // What the address lookup adds, a moment later: still the same route, but it
  // can match (or rule out) a rate. See routePriceChange.
  const placeKey = [pickupPostalCode, dropoffPostalCode, countryCode, dropoffCountryCode].join('|')
  const rateDataKey = [selectedPassenger?.ref, clientPriceListEntries.map((e) => e.id).join(',')].join('|')
  const seenRouteKey = useRef<string | null>(null)
  const seenPlaceKey = useRef(placeKey)
  const lastProposed = useRef<number | undefined>(undefined)
  useEffect(() => {
    const first = seenRouteKey.current === null
    const routeChanged = !first && seenRouteKey.current !== routeKey
    seenRouteKey.current = routeKey
    const placeChanged = seenPlaceKey.current !== placeKey
    seenPlaceKey.current = placeKey
    if (trip && first) return
    const proposedEntry =
      findMatchingRoute(pickupLocation, dropoffLocation, vehicleType) ??
      findMatchingPriceListEntry(
        pickupLocation,
        pickupPostalCode,
        countryCode,
        dropoffLocation,
        dropoffPostalCode,
        dropoffCountryCode,
        vehicleType,
      )
    const proposed = proposedEntry ? Number(proposedEntry.priceEur) : undefined
    const change = routePriceChange({
      price: form.getValues('priceEur'),
      proposed,
      lastProposed: lastProposed.current,
      routeChanged,
      placeChanged,
    })
    lastProposed.current = proposed
    if (change === 'keep') return
    form.setValue('priceEur', change === 'propose' ? proposed : undefined, { shouldDirty: true })
    // Saved rates are entered excluding VAT, with their own "No VAT" choice.
    form.setValue('noVat', change === 'propose' && !!proposedEntry?.noVat, { shouldDirty: true })
    form.setValue('priceExVat', true, { shouldDirty: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeKey, placeKey, rateDataKey])

  // Picking one of the passenger's saved addresses (either end) offers their
  // matching route outright, rather than silently waiting for the *other*
  // end to also be typed before the price above quietly fills in — a
  // popup here says plainly "this is a route this passenger already has".
  // A saved route or a swap writes addresses as plain text: no country, no
  // timezone, nothing the cascades (partners offered, price list) key on. Look
  // both ends up again so the draft is as complete as if they had been picked.
  const geocodeEnds = async () => {
    for (const field of ['pickupLocation', 'dropoffLocation'] as const) {
      const address = form.getValues(field)?.trim()
      if (!address) continue
      try {
        applyEdit({ kind: 'geocode', field, result: await geoControllerGeocodeTz({ q: address }) })
      } catch {
        // The address field's own lookup reports a failure when it is edited; here the draft just stays as it was.
      }
    }
  }

  const [routeSuggestion, setRouteSuggestion] = useState<PassengerRouteEntity | null>(null)
  const offerRouteFor = (address: string) => {
    if (!selectedPassenger) return
    const route = (selectedPassenger.routes ?? []).find(
      (r) => r.pickupLocation === address || r.dropoffLocation === address,
    )
    if (route) setRouteSuggestion(route)
  }
  const applyRouteSuggestion = () => {
    if (!routeSuggestion) return
    form.setValue('pickupLocation', routeSuggestion.pickupLocation, { shouldDirty: true })
    form.setValue('dropoffLocation', routeSuggestion.dropoffLocation ?? '', { shouldDirty: true })
    form.setValue('priceEur', Number(routeSuggestion.priceEur), { shouldDirty: true })
    form.setValue('noVat', !!routeSuggestion.noVat, { shouldDirty: true })
    form.setValue('priceExVat', true, { shouldDirty: true })
    if (routeSuggestion.vehicleType) form.setValue('vehicleType', routeSuggestion.vehicleType.name, { shouldDirty: true })
    setRouteSuggestion(null)
    void geocodeEnds()
  }

  // Assignment rules (who may take this job, who's available today, which
  // cars can service this Category) are resolved by the API — see
  // apps/api/src/common/business/assignability.ts. The picker sends the
  // booking's current draft, exactly as the legacy's
  // draftTripForEligibility() fed its client-side filter.
  const drivers = useDriversControllerList({
    search: debouncedDriverSearch || undefined,
    limit: PICKER_LIMIT,
    availableOnly: true,
    // Our own chauffeurs only: a partner's driver (individual or not) is
    // assigned through the sub-contracting fields, ranked by country and zone.
    inHouse: true,
    // No customer yet: nothing to decide on.
    tripIsEvent: clientRef ? isEventBooking : undefined,
    tripArea: area || undefined,
    tripCountryCode: countryCode || undefined,
    tripPickupLocation: pickupLocation || undefined,
    tripDropoffLocation: dropoffLocation || undefined,
  })

  const fleetVehicles = useFleetVehiclesControllerList({
    search: debouncedRegNbrSearch || undefined,
    limit: PICKER_LIMIT,
    availableOnly: true,
    compatibleWith: vehicleType || undefined,
  })

  // Reg Nbr only makes sense for a local booking served by our own fleet — a
  // farmed-out job has no vehicle of ours attached (legacy
  // refreshFleetRegAvailability, common.js:1078).

  const countryOptions = useCountryOptions()
  const selectedCountry = meta.data?.countries.find((c) => c.code === countryCode)

  // The one piece of plumbing the cascades need. What each edit does to the
  // rest of the draft is booking-draft.ts's answer; this only writes it down.
  const metaInput: BookingMeta = { countries: meta.data?.countries ?? [], vehicleTypes: meta.data?.vehicleTypes ?? [] }
  const applyEdit = (change: BookingChange): Partial<TripFormValues> => {
    const patch = applyBookingEdit(form.getValues(), change, metaInput)
    for (const [key, value] of Object.entries(patch)) {
      form.setValue(key as keyof TripFormValues, value as never)
    }
    return patch
  }

  // A new booking outside the local area (Nice, Cannes, St-Tropez, Monaco) is
  // not one our own drivers take: it is sub-contracted as soon as an address
  // makes it non-local. Unticking it by hand sticks (userUnticked).
  const draftIsLocal = isLocalTrip({ area, countryCode, pickupLocation, dropoffLocation })
  const hasPlace = !!(pickupLocation?.trim() || dropoffLocation?.trim())
  const userUnticked = useRef(false)
  useEffect(() => {
    if (!trip && hasPlace && !draftIsLocal && !userUnticked.current && !form.getValues('subContractor')) {
      form.setValue('subContractor', true)
      applyEdit({ kind: 'subContractor', value: true })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftIsLocal, hasPlace])

  const clientResults = (clients.data?.data ?? [])
    .filter((c) => c.active)
    .map((c) => ({ value: c.ref, label: `${c.name} (${c.ref})` }))
  const clientOptions = clientResults
  const clientSelectedLabel = trip?.client
    ? `${clientDisplayName(trip.client)} (${trip.client.ref})`
    : (clientSeedOption?.label ?? undefined)

  const driverResults = (drivers.data?.data ?? []).map((d) => ({
    value: d.ref,
    label: driverOptionLabel(d),
  }))
  const driverOptions = driverResults
  const driverSelectedLabel = trip?.driver
    ? driverOptionLabel(trip.driver)
    : (driverSeedOption?.label ?? undefined)

  // A sub-contracted job is offered only to partners based at its pickup or its
  // drop-off (same country and zone) — see partner-zone.ts.
  const bookingEnds: BookingEnd[] = [
    { countryCode, text: `${area ?? ''} ${pickupLocation ?? ''}` },
    { countryCode: dropoffCountryCode, text: dropoffLocation },
  ]

  // …and, for a partner with a single car, only when that car is of the category asked for.
  const requestedVehicleTypeId = meta.data?.vehicleTypes.find((v) => v.name === vehicleType)?.id
  const partnerSelectedLabel = trip?.partner
    ? partnerLabel(trip.partner)
    : (partnerSeedOption?.label ?? undefined)

  const directPartnerSearchLower = directPartnerSearch.trim().toLowerCase()
  // One list for sub-contracting: partner companies AND individual partners,
  // those based at an end of the booking (country + zone). An individual with
  // a single car of another category than the one asked for is left out.
  const partnerPickResults = (directPartners.data ?? [])
    .filter(
      (p) =>
        p.active &&
        partnerServesBooking(p, bookingEnds) &&
        !(
          p.individual &&
          vehicleType &&
          p.fleetVehicles[0]?.category &&
          p.fleetVehicles[0].category !== vehicleType
        ),
    )
    .map((p) => ({
      value: p.ref,
      label: p.individual
        ? `${p.contactName} (${p.ref}) · individual`
        : `${p.companyName || p.contactName} (${p.ref})`,
    }))
    .filter((o) => !directPartnerSearchLower || o.label.toLowerCase().includes(directPartnerSearchLower))
  const [chosenPartnerRef, setChosenPartnerRef] = useState('')
  const partnerRefValue = form.watch('partnerRef')
  const directPartnerRefValue = form.watch('directPartnerRef')
  // Seeds the picker from what the booking already holds (editing, duplicate).
  useEffect(() => {
    if (chosenPartnerRef || !directPartners.data) return
    const held = directPartnerRefValue
      ? directPartnerRefValue
      : partnerRefValue
        ? directPartners.data.find((p) => p.drivers.some((d) => d.ref === partnerRefValue))?.ref
        : undefined
    if (held) setChosenPartnerRef(held)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [directPartners.data, directPartnerRefValue, partnerRefValue])
  useEffect(() => {
    if (!subContractor) setChosenPartnerRef('')
  }, [subContractor])
  const chosenPartner = (directPartners.data ?? []).find((p) => p.ref === chosenPartnerRef)
  // The schema blames partnerRef or directPartnerRef when no partner is named,
  // and neither has a field on screen until one is picked: said under Partner.
  const partnerMissing = chosenPartnerRef
    ? undefined
    : (form.formState.errors.directPartnerRef ?? form.formState.errors.partnerRef)?.message
  const choosePartner = (ref: string) => {
    setChosenPartnerRef(ref)
    const picked = (directPartners.data ?? []).find((p) => p.ref === ref)
    if (picked?.individual) {
      const own = picked.drivers[0]?.ref ?? ''
      form.setValue('subContractorNoDriver', !own)
      form.setValue('directPartnerRef', own ? '' : ref)
      form.setValue('partnerRef', own)
    } else {
      form.setValue('subContractorNoDriver', true)
      form.setValue('directPartnerRef', ref)
      form.setValue('partnerRef', '')
    }
  }
  // An individual partner IS the driver: keep the booking's driver in step with
  // it, whatever the booking held before (a company-only assignment, say).
  const individualDriverRef = chosenPartner?.individual ? (chosenPartner.drivers[0]?.ref ?? '') : null
  useEffect(() => {
    if (individualDriverRef === null || !subContractor || !chosenPartner) return
    if (individualDriverRef) {
      if (form.getValues('partnerRef') !== individualDriverRef) form.setValue('partnerRef', individualDriverRef)
      if (form.getValues('directPartnerRef')) form.setValue('directPartnerRef', '')
      if (form.getValues('subContractorNoDriver')) form.setValue('subContractorNoDriver', false)
    } else {
      // No driver record yet: the individual is still reachable (email), so the
      // booking goes to them as the partner itself.
      if (form.getValues('directPartnerRef') !== chosenPartner.ref) form.setValue('directPartnerRef', chosenPartner.ref)
      if (form.getValues('partnerRef')) form.setValue('partnerRef', '')
      if (!form.getValues('subContractorNoDriver')) form.setValue('subContractorNoDriver', true)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [individualDriverRef, subContractor, chosenPartner?.ref])
  // The registered drivers of the chosen company, when a specific one is wanted.
  const companyDrivers = useDriversControllerList(
    { partnerId: chosenPartner?.id, limit: 100 },
    { query: { enabled: !!chosenPartner && !chosenPartner.individual && !subContractorNoDriver } },
  )
  const companyDriverOptions = (companyDrivers.data?.data ?? [])
    .filter((d) => d.active && partnerCarFits(d, requestedVehicleTypeId))
    .map((d) => ({ value: d.ref, label: partnerLabel(d) }))

  const selectedVehicleType = meta.data?.vehicleTypes.find((v) => v.name === vehicleType)
  const paxCount = form.watch('paxCount')
  const overCapacity = !!selectedVehicleType && paxCount > selectedVehicleType.maxPax
  // active / availability / category compatibility are all applied by the
  // API now (availableOnly + compatibleWith) — nothing left to re-filter here.
  const regNbrResults = (fleetVehicles.data?.data ?? []).map((v) => ({
    value: v.regNbr,
    label: `${v.regNbr} — ${v.category.name}`,
  }))
  const regNbrOptions = regNbrResults
  const regNbrSelectedLabel = trip?.fleetVehicle
    ? `${trip.fleetVehicle.regNbr} — ${trip.fleetVehicle.category.name}`
    : (regNbrSeedOption?.label ?? undefined)

  const priceEur = form.watch('priceEur')
  const priceExVat = form.watch('priceExVat')
  const noVat = form.watch('noVat')
  const partnerRateEur = form.watch('partnerRateEur')
  const partnerGross = !!form.watch('partnerRateIncVat')
  const hours = form.watch('hours')
  const extras = validatedExtras(form.watch('extras'))
  // What we charge is quoted in one of four currencies whatever the country's
  // own (bookingCurrency, common.js:1193-1201) — unlike the Partner rate, quoted
  // in the currency of the country the job runs in. A booking in Japan is
  // charged in USD and its partner paid in JPY. The extras follow the first, their payouts the second.
  const retailEntry = useEntryCurrency(retailCurrency(selectedCountry?.currency) ?? undefined)
  const partnerEntry = useEntryCurrency(selectedCountry?.currency)

  // What the form derives from what has been typed so far — see
  // trip-form-rules.ts. Fed the watched fields explicitly rather than
  // form.watch(), so this component re-renders on exactly the same set of
  // changes it always did.
  const rules = tripFormRules(
    { service, countryCode, area, pickupLocation, dropoffLocation, pickupIata, dropoffIata,
      pickupIsAirport, dropoffIsAirport, flightNumber, tailNbr,
      pickupDate, pickupTime, pickupTimezone, priceEur, priceExVat, noVat, partnerRateEur, partnerRateIncVat: partnerGross, hours, extras },
    trip,
  )

  // The nameboard starts out as the passenger's name and follows it until it is
  // typed over (or a file / logo is used instead).
  const passengerNameValue = form.watch('passengerName')
  const nameboardValue = form.watch('nameboard')
  const lastAutoNameboard = useRef('')
  useEffect(() => {
    if (!rules.nameboardApplies) return
    const typed = (nameboardValue ?? '').trim()
    const name = (passengerNameValue ?? '').trim()
    if (typed === '' || typed === lastAutoNameboard.current) {
      if (name !== typed) form.setValue('nameboard', name, { shouldDirty: true })
      lastAutoNameboard.current = name
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rules.nameboardApplies, passengerNameValue])

  return (
    <>
    <fieldset disabled={disabled} className="contents">
      <div className="grid gap-5">
        {/* What is being sold, and when — the first thing a dispatcher is told. */}
        {/* Who the booking is billed to. */}
        <FormSection title="Customer">
          <FormField
            control={form.control}
            name="clientRef"
            render={({ field }) => (
              <FormItem className="col-span-6 lg:col-span-5">
                <FormLabel className={REQUIRED_MARK}>Customer</FormLabel>
                <FormControl>
                  <SearchCombobox
                    icon={User}
                    value={field.value}
                    onChange={(value) => {
                      field.onChange(value)
                      // A looked-up/typed passenger and POC both belong to the
                      // customer they were picked or typed under — switching
                      // customers invalidates whichever ones were there for
                      // the previous one, rather than silently carrying them
                      // over. The new customer's own default POC (if any)
                      // fills back in once their contacts load, see the
                      // effect below.
                      form.setValue('passengerName', '')
                      form.setValue('passengerRef', '')
                      form.setValue('eventRef', '')
                      form.setValue('sticker', '')
                      form.setValue('pocName', '')
                      form.setValue('pocPhone', '')
                      form.setValue('pocEmail', '')
                      // Emailing a customer is ticked by hand, for that customer.
                      setPickedClientEmail(clients.data?.data.find((c) => c.ref === value)?.email ?? null)
                      form.setValue('emailConfirmation', false)
                    }}
                    options={clientOptions}
                    placeholder="Ind. or Company…"
                    searchPlaceholder="Search customer…"
                    searchValue={clientSearch}
                    onSearchChange={setClientSearch}
                    loading={clientSearchPending || clients.isFetching}
                    selectedLabel={clientSelectedLabel}
                    disabled={clientFieldDisabled}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          {eventOptions.length > 0 && (
            <FormField
              control={form.control}
              name="eventRef"
              render={({ field }) => (
                <FormItem className="col-span-6 lg:col-span-5">
                  <FormLabel>Event</FormLabel>
                  <Select value={field.value || NO_EVENT} onValueChange={(v) => field.onChange(v === NO_EVENT ? '' : v)}>
                    <FormControl>
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value={NO_EVENT}>No event</SelectItem>
                      {eventOptions.map((e) => (
                        <SelectItem key={e.ref} value={e.ref}>
                          {eventLabel(e)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {(field.value ?? '') !== (trip?.event?.ref ?? '') && (
                    <FormDescription>The booking gets a new number when it changes event.</FormDescription>
                  )}
                  <FormMessage />
                </FormItem>
              )}
            />
          )}
        </FormSection>

        {/* Who is actually travelling — typed as a name, narrowed live against
            the customer's own saved passengers as each letter goes in; a
            name that matches none of them is simply a new, unregistered
            passenger for this booking. */}
        <FormSection title="Passenger">
          <FormField
            control={form.control}
            name="passengerName"
            render={({ field }) => (
              <FormItem className="col-span-6 lg:col-span-5">
                <FormLabel className={REQUIRED_MARK}>Pax Name</FormLabel>
                <FormControl>
                  <SearchCombobox
                    icon={User}
                    value={field.value ?? ''}
                    onChange={(value) => {
                      field.onChange(value)
                      // A name matching a saved passenger links this booking
                      // to them (unlocks their addresses/routes below); a
                      // free-typed name that matches none just clears that
                      // link rather than blocking the booking on it.
                      const picked = passengers.data?.find((p) => (p.name || p.ref) === value)
                      form.setValue('passengerRef', picked?.ref ?? '')
                    }}
                    options={passengerOptions}
                    placeholder="Sophie Durand"
                    searchPlaceholder="Search or type a name…"
                    loading={passengers.isFetching}
                    allowCustomValue
                    selectedLabel={field.value || undefined}
                  />
                </FormControl>
                {clientRef ? (
                  <FormDescription>Narrowed to this customer's saved passengers as you type.</FormDescription>
                ) : (
                  <FormDescription>Select a customer to search their saved passengers.</FormDescription>
                )}
                <FormMessage />
              </FormItem>
            )}
          />
          {/* Order data, not fleet data — the customer states a headcount before
              a car is picked. The chosen Vehicle's capacity is enforced by the
              server (booking-fields.ts:172); the hint below is the client-side
              half the legacy also drew, live, as it was typed (common.js:1033). */}
          <FormField
            control={form.control}
            name="paxCount"
            render={({ field }) => (
              <FormItem className="col-span-3 lg:col-span-2">
                <FormLabel>Pax nb</FormLabel>
                <FormControl>
                  <Input
                    type="number"
                    // No native min/max: the browser checks those before the
                    // submit event, so an out-of-range count aborted the whole
                    // submission — every other field's message disappeared with
                    // it. The range is the resolver's (PAX_RANGE), and the
                    // vehicle's own capacity is a server rule that comes back
                    // worded as the legacy worded it ("<Vehicle> accepts a
                    // maximum of N passengers.", booking-fields.ts:172).
                    {...field}
                    value={field.value ?? ''}
                    onChange={(e) => field.onChange(e.target.valueAsNumber)}
                  />
                </FormControl>
                {overCapacity && (
                  <p className="text-destructive text-xs">
                    {selectedVehicleType!.name} accepts a maximum of {selectedVehicleType!.maxPax} passengers.
                  </p>
                )}
                <FormMessage />
              </FormItem>
            )}
          />
          {isEventBooking && (
            <FormField
              control={form.control}
              name="sticker"
              render={({ field }) => (
                <FormItem className="col-span-3 lg:col-span-5">
                  <FormLabel>Sticker</FormLabel>
                  <FormControl>
                    <Input placeholder="Free text" maxLength={STICKER_MAX_LENGTH} {...field} value={field.value ?? ''} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          )}
          <FormField
            control={form.control}
            name="pocName"
            render={({ field }) => (
              <FormItem className={cn('col-span-3 lg:col-span-6', isEventBooking && 'max-sm:col-span-6')}>
                <FormLabel>POC Name</FormLabel>
                <FormControl>
                  <SearchCombobox
                    icon={User}
                    value={field.value ?? ''}
                    onChange={(value) => {
                      field.onChange(value)
                      // The number goes with the contact: a known one brings
                      // theirs (or none), and emptying the name empties it.
                      // A name typed freehand leaves whatever is already there.
                      const hit = (clientContacts.data ?? []).find((c) => c.name === value)
                      if (hit || !value) form.setValue('pocPhone', hit?.phone ?? '', { shouldDirty: true, shouldValidate: true })
                      // The email always follows the name: never a previous contact's.
                      form.setValue('pocEmail', hit?.email ?? '', { shouldDirty: true })
                    }}
                    options={(clientContacts.data ?? []).map((c) => ({
                      value: c.name,
                      label: c.name,
                      description: c.phone ? formatPhoneDisplay(c.phone) : undefined,
                    }))}
                    placeholder="Contact name"
                    searchPlaceholder="Search a contact…"
                    loading={clientContacts.isFetching}
                    // A POC is whoever the customer says it is: this
                    // customer's own registered contacts are suggested, but
                    // the list never closes off a one-off name typed by hand.
                    allowCustomValue
                    selectedLabel={field.value || undefined}
                    disabled={rules.pocLocked}
                  />
                </FormControl>
                {rules.pocLocked && <FormDescription>{POC_LOCKED_REASON}</FormDescription>}
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="pocPhone"
            render={({ field }) => (
              <FormItem className="col-span-3 max-sm:col-span-6 lg:col-span-6">
                <FormLabel>POC Mobile</FormLabel>
                <FormControl>
                  <PhoneInput
                    value={field.value ?? ''}
                    onChange={field.onChange}
                    countryCode={countryCode}
                    disabled={rules.pocLocked}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="tracking"
            render={({ field }) => (
              <FormItem className="col-span-6 flex flex-row items-center gap-2 lg:col-span-12">
                <FormControl>
                  <Checkbox checked={field.value} onCheckedChange={field.onChange} />
                </FormControl>
                <FormLabel className="font-normal">
                  Tracking (send WhatsApp updates){meta.data?.whatsappEnabled === false && ` · ${WHATSAPP_OFF}`}
                </FormLabel>
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="emailConfirmation"
            render={({ field }) => (
              <FormItem className="col-span-6 flex flex-row items-start gap-2 lg:col-span-12">
                <FormControl>
                  <Checkbox
                    checked={field.value && recipients.length > 0}
                    onCheckedChange={field.onChange}
                    disabled={recipients.length === 0}
                    className="mt-0.5"
                  />
                </FormControl>
                <div className="grid gap-0.5">
                  <FormLabel className="font-normal">Booking confirmation</FormLabel>
                  <p className="text-muted-foreground text-xs">
                    {!clientRef
                      ? 'Pick a customer first.'
                      : recipients.length === 0
                        ? 'This customer has no email: add one on the customer record, or pick a POC who has one.'
                        : trip?.clientConfirmationSentAt
                          ? `Emails go to ${recipientList}. Changes to the date, places, pax, vehicle or passenger send an update; a newly picked POC gets the confirmation.`
                          : `Sent on save to ${recipientList}, with a live tracking link valid until 72 h after the service.`}
                  </p>
                </div>
              </FormItem>
            )}
          />
        </FormSection>

        {/* Where from, where to, and when — plus the flight block the pickup
            itself reveals. */}
        <FormSection title="Route & Schedule">
          <FormField
            control={form.control}
            name="service"
            render={({ field }) => (
              <FormItem className="col-span-3 lg:col-span-2">
                <FormLabel>Service</FormLabel>
                <Select value={field.value} onValueChange={field.onChange}>
                  <FormControl>
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    <SelectItem value={TripEntityService.TSF}>TSF</SelectItem>
                    <SelectItem value={TripEntityService.ASD}>ASD</SelectItem>
                    <SelectItem value={TripEntityService.SPEC}>SPEC</SelectItem>
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="countryCode"
            render={({ field }) => (
              <FormItem className="col-span-3 lg:col-span-4">
                <FormLabel className={REQUIRED_MARK}>Country</FormLabel>
                <FormControl>
                  <SearchCombobox
                    value={field.value}
                    onChange={(value) => {
                      field.onChange(value)
                      applyEdit({ kind: 'countryCode', value })
                    }}
                    options={countryOptions}
                    placeholder="Country…"
                    searchPlaceholder="Search country…"
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="area"
            render={({ field }) => (
              <FormItem className="col-span-3 lg:col-span-6">
                <FormLabel className={REQUIRED_MARK}>Area</FormLabel>
                <FormControl>
                  <AreaField countryCode={countryCode} value={field.value} onChange={field.onChange} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="pickupDate"
            render={({ field }) => (
              <FormItem className="col-span-3 lg:col-span-3">
                <FormLabel className={REQUIRED_MARK}>
                  <CalendarDays className="size-4" aria-hidden="true" />
                  Date
                </FormLabel>
                <FormControl>
                  <Input type="date" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          {/* The Paris equivalent sits beside the input rather than under it:
              as a caption it was the only one in the form, and made its cell
              taller than every neighbour on the row. */}
          <FormField
            control={form.control}
            name="pickupTime"
            render={({ field }) => (
              <FormItem className="col-span-6 lg:col-span-5">
                <FormLabel className={REQUIRED_MARK}>
                  <Clock className="size-4" aria-hidden="true" />
                  PU (local)
                </FormLabel>
                <div className="flex items-center gap-2">
                  <FormControl>
                    <Input type="time" className="w-32 shrink-0 max-md:w-44" {...field} />
                  </FormControl>
                  <span className="text-muted-foreground truncate text-xs">{rules.parisHint}</span>
                </div>
                <FormMessage />
              </FormItem>
            )}
          />
          {service === TripEntityService.ASD && (
            <FormField
              control={form.control}
              name="hours"
              render={({ field }) => {
                // The duration is stored as hours (2.5 = 2h30), shown as two menus.
                const total = field.value
                const wholeHours = total === undefined ? undefined : Math.floor(total)
                const minutes = total === undefined ? '0' : total % 1 >= 0.5 ? '30' : '0'
                return (
                  <FormItem className="col-span-6 lg:col-span-3">
                    <FormLabel className={REQUIRED_MARK}>Duration</FormLabel>
                    <div className="flex items-center gap-2">
                      <Select
                        value={wholeHours?.toString() ?? ''}
                        onValueChange={(v) => {
                          const h = Number(v)
                          field.onChange(h >= 48 ? 48 : h + (minutes === '30' ? 0.5 : 0))
                        }}
                      >
                        <FormControl>
                          <SelectTrigger className="w-full" aria-label="Hours">
                            <SelectValue placeholder="Hours" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {HOURS_OPTIONS.map((h) => (
                            <SelectItem key={h} value={h.toString()}>
                              {h} h
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <Select
                        value={minutes}
                        disabled={wholeHours === undefined || wholeHours >= 48}
                        onValueChange={(v) => {
                          if (wholeHours !== undefined) field.onChange(wholeHours + (v === '30' ? 0.5 : 0))
                        }}
                      >
                        <FormControl>
                          <SelectTrigger className="w-full" aria-label="Min">
                            <SelectValue placeholder="Min" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="0">0 min</SelectItem>
                          <SelectItem value="30">30 min</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <FormMessage />
                  </FormItem>
                )
              }}
            />
          )}
          <LocationField
            form={form}
            name="pickupLocation"
            label="PU"
            applyEdit={applyEdit}
            required
            extraOptions={passengerAddressOptions}
            onExtraOptionPicked={offerRouteFor}
            className="col-span-6 lg:col-span-5"
          />
          {/* Shown for an at-disposal booking too, where it is optional. */}
          {(
            <>
              <div className="col-span-6 flex flex-col lg:col-span-2">
                <span className="invisible flex items-center gap-2 text-sm leading-none font-medium">
                  <MapPin className="size-4" aria-hidden="true" />
                  PU
                </span>
                <div className="mt-2 flex h-9 items-center justify-center">
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    title="Swap pickup and drop-off"
                    disabled={!rules.dropoffRequired && !dropoffLocation?.trim()}
                    onClick={() => {
                      const pickup = form.getValues('pickupLocation')
                      const dropoff = form.getValues('dropoffLocation')
                      const pickupIata = form.getValues('pickupIata')
                      const dropoffIata = form.getValues('dropoffIata')
                      const pickupIsAirport = form.getValues('pickupIsAirport')
                      const dropoffIsAirport = form.getValues('dropoffIsAirport')
                      const pickupPostal = form.getValues('pickupPostalCode')
                      const dropoffPostal = form.getValues('dropoffPostalCode')
                      // `countryCode` is the pickup side's country (drives area/
                      // timezone elsewhere); `dropoffCountryCode` only exists for
                      // price-list matching. Swapping PU/DO must swap these too,
                      // or the postal-code match silently checks the wrong end's
                      // country after a swap.
                      const pickupCountry = form.getValues('countryCode')
                      const dropoffCountry = form.getValues('dropoffCountryCode')
                      form.setValue('pickupLocation', dropoff ?? '', { shouldDirty: true })
                      form.setValue('dropoffLocation', pickup, { shouldDirty: true })
                      form.setValue('pickupIata', dropoffIata, { shouldDirty: true })
                      form.setValue('dropoffIata', pickupIata, { shouldDirty: true })
                      form.setValue('pickupIsAirport', dropoffIsAirport, { shouldDirty: true })
                      form.setValue('dropoffIsAirport', pickupIsAirport, { shouldDirty: true })
                      form.setValue('pickupPostalCode', dropoffPostal, { shouldDirty: true })
                      form.setValue('dropoffPostalCode', pickupPostal, { shouldDirty: true })
                      if (dropoffCountry && dropoffCountry !== pickupCountry) {
                        form.setValue('countryCode', dropoffCountry, { shouldDirty: true })
                        form.setValue('area', '', { shouldDirty: true })
                      }
                      form.setValue('dropoffCountryCode', pickupCountry, { shouldDirty: true })
                      void geocodeEnds()
                    }}
                  >
                    <ArrowLeftRight className="size-4" />
                  </Button>
                </div>
              </div>
              <LocationField
                form={form}
                name="dropoffLocation"
                label="DO"
                applyEdit={applyEdit}
                required={rules.dropoffRequired}
                extraOptions={passengerAddressOptions}
                onExtraOptionPicked={offerRouteFor}
                className="col-span-6 lg:col-span-5"
              />
            </>
          )}
          <FormField
            control={form.control}
            name="instructions"
            render={({ field }) => (
              <FormItem className="col-span-6 lg:col-span-12">
                <FormLabel className={cn(service === TripEntityService.SPEC && REQUIRED_MARK)}>
                  <Info className="size-4" aria-hidden="true" />
                  Info
                </FormLabel>
                <FormControl>
                  <Textarea rows={2} placeholder="Instructions" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          {rules.showAirportInfo && (
            <FlightInfoFields
              form={form}
              commercialFlight={rules.commercialFlight}
              tailNbrIncomplete={rules.tailNbrIncomplete}
              className="col-span-6 lg:col-span-12"
            />
          )}
          <VipServiceField form={form} trip={trip} className="col-span-6 lg:col-span-12" />
          {/* Deliberately outside FlightInfoFields — a sign is just as much
              a train-station thing as an airport one, and this only needs
              "is this a meet-and-greet pickup" (rules.nameboardApplies), not
              anything else the flight block carries. Greyed out otherwise:
              a name/file with no pickup point to hold it up at would just be
              silently ignored on the day. */}
          <FormField
            control={form.control}
            name="nameboard"
            render={({ field }) => (
              <FormItem className="col-span-6 lg:col-span-12">
                <FormLabel className={cn(rules.nameboardRequired && REQUIRED_MARK)}>Nameboard</FormLabel>
                <div className="flex flex-wrap items-center gap-2">
                  <FormControl>
                    <Input
                      className="w-60 shrink-0"
                      placeholder="Name on the sign"
                      disabled={!rules.nameboardApplies}
                      {...field}
                    />
                  </FormControl>
                  <>
                      {/* A pre-made sign. A saved booking uploads it at once;
                          a booking being created holds it until it exists. */}
                      {trip ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className={NAMEBOARD_BUTTON_WIDTH}
                          disabled={!rules.nameboardApplies}
                          title={
                            !rules.nameboardApplies
                              ? NAMEBOARD_LOCKED_HINT
                              : trip.nameboardUrl
                                ? 'Replace the uploaded nameboard'
                                : 'Upload a pre-made nameboard'
                          }
                          onClick={() => setNameboardUploadOpen(true)}
                        >
                          <Folder className="size-4" aria-hidden="true" />
                          Upload nameboard
                        </Button>
                      ) : (
                        onPendingNameboardFileChange && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className={cn(NAMEBOARD_BUTTON_WIDTH, !rules.nameboardApplies && 'pointer-events-none opacity-50')}
                            title={rules.nameboardApplies ? 'Upload a pre-made nameboard' : NAMEBOARD_LOCKED_HINT}
                            aria-disabled={!rules.nameboardApplies}
                            asChild
                          >
                            <label className="cursor-pointer">
                              <Folder className="size-4" aria-hidden="true" />
                              Upload nameboard
                              <input
                                type="file"
                                accept="image/*,.pdf"
                                className="hidden"
                                disabled={!rules.nameboardApplies}
                                onChange={(event: ChangeEvent<HTMLInputElement>) => {
                                  const picked = event.target.files?.[0] ?? null
                                  if (picked && picked.size > MAX_FILE_SIZE) {
                                    toast.error('File too large (10MB max).')
                                    event.target.value = ''
                                    onPendingNameboardFileChange(null)
                                    return
                                  }
                                  onPendingNameboardFileChange(picked)
                                }}
                              />
                            </label>
                          </Button>
                        )
                      )}
                      {/* A logo only: the sign is the logo plus this booking's passenger name. */}
                      <NameboardLogoButton
                        trip={trip}
                        name={form.watch('nameboard')?.trim() || form.watch('passengerName')}
                        onPending={onPendingNameboardFileChange}
                        disabled={!rules.nameboardApplies}
                        disabledHint={NAMEBOARD_LOCKED_HINT}
                      />
                      {/* The sign on file (or about to be attached), in a new page. */}
                      {(() => {
                        const hasFile = !!(trip?.nameboardUrl || (!trip && pendingNameboardFile))
                        return (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className={NAMEBOARD_BUTTON_WIDTH}
                          disabled={!hasFile}
                          title={hasFile ? 'Open the nameboard in a new page' : 'No nameboard file yet'}
                          onClick={() => {
                            if (trip?.nameboardUrl) {
                              window.open(`${getBaseUrl()}${trip.nameboardUrl}`, '_blank', 'noopener')
                            } else if (pendingNameboardFile) {
                              const url = URL.createObjectURL(pendingNameboardFile)
                              window.open(url, '_blank', 'noopener')
                              window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
                            }
                          }}
                        >
                          <Eye className="size-4" aria-hidden="true" />
                          Preview
                        </Button>
                        )
                      })()}
                      {!trip && pendingNameboardFile && (
                        <span className="text-muted-foreground text-sm">{pendingNameboardFile.name}</span>
                      )}
                  </>
                </div>
                {rules.nameboardRequired && <FormDescription>Mandatory for an airport or station pickup.</FormDescription>}
                <FormMessage />
                {rules.nameboardApplies && !trip && pendingNameboardFile && (
                  <FormDescription>The file is attached once the booking is created.</FormDescription>
                )}
              </FormItem>
            )}
          />
          {trip && (
            <NameboardUploadDialog
              trip={nameboardUploadOpen ? trip : null}
              onOpenChange={setNameboardUploadOpen}
            />
          )}
        </FormSection>

        {/* Who drives it. Sub-contracted heads the section because it decides
            which of the two exclusive branches below is even relevant. */}
        <FormSection title="Vehicle & assignment">
          <FormField
            control={form.control}
            name="vehicleType"
            render={({ field }) => (
              <FormItem className="col-span-3 lg:col-span-4">
                <FormLabel className={REQUIRED_MARK}>Vehicle</FormLabel>
                <Select
                  value={field.value}
                  onValueChange={(value) => {
                    field.onChange(value)
                    applyEdit({ kind: 'vehicleType', value })
                  }}
                >
                  <FormControl>
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="Vehicle…" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {(meta.data?.vehicleTypes ?? []).map((v) => (
                      <SelectItem key={v.ref} value={v.name}>
                        {v.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="subContractor"
            render={({ field }) => (
              <FormItem className="col-span-3 flex flex-row items-center gap-2 lg:col-span-8 lg:self-end lg:pb-2">
                <FormControl>
                  <Checkbox
                    checked={field.value}
                    onCheckedChange={(checked) => {
                      field.onChange(checked)
                      userUnticked.current = checked !== true
                      applyEdit({ kind: 'subContractor', value: checked === true })
                    }}
                  />
                </FormControl>
                <FormLabel className="font-normal whitespace-nowrap">Sub-contracted</FormLabel>
              </FormItem>
            )}
          />
          {subContractor ? (
            <>
              <FormItem className="col-span-6 lg:col-span-6">
                <FormLabel className={REQUIRED_MARK}>Partner</FormLabel>
                <SearchCombobox
                  value={chosenPartnerRef}
                  onChange={choosePartner}
                  options={partnerPickResults}
                  placeholder="Partner (company or individual)…"
                  searchPlaceholder="Search partner…"
                  searchValue={directPartnerSearch}
                  onSearchChange={setDirectPartnerSearch}
                  loading={directPartners.isFetching}
                  selectedLabel={
                    trip?.directPartner
                      ? `${trip.directPartner.companyName || trip.directPartner.contactName} (${trip.directPartner.ref})`
                      : trip?.partner
                        ? partnerSelectedLabel
                        : undefined
                  }
                />
                <p className="text-muted-foreground text-xs">
                  {chosenPartner?.individual
                    ? individualDriverRef
                      ? 'Individual partner — dispatched to their own driver.'
                      : 'Individual partner — dispatched to them directly by email.'
                    : "Company — dispatched by email; tick the box to pick one of its drivers."}
                </p>
                {partnerMissing && (
                  <p data-slot="form-message" className="text-destructive text-sm">
                    {partnerMissing}
                  </p>
                )}
              </FormItem>
              <FormItem className="col-span-6 flex flex-row items-center gap-2 lg:col-span-6">
                <Checkbox
                  checked={!subContractorNoDriver}
                  disabled={!chosenPartner || chosenPartner.individual}
                  onCheckedChange={(checked) => {
                    const specific = checked === true
                    form.setValue('subContractorNoDriver', !specific)
                    form.setValue('partnerRef', '')
                    form.setValue('directPartnerRef', specific ? '' : chosenPartnerRef)
                  }}
                />
                <span className="text-sm whitespace-nowrap">Assign to a specific driver</span>
              </FormItem>
              {!subContractorNoDriver && chosenPartner && !chosenPartner.individual && (
                <FormField
                  control={form.control}
                  name="partnerRef"
                  render={({ field }) => (
                    <FormItem className="col-span-6 lg:col-span-6">
                      <FormLabel className={REQUIRED_MARK}>Driver of this company</FormLabel>
                      <FormControl>
                        <SearchCombobox
                          value={field.value ?? ''}
                          onChange={field.onChange}
                          options={companyDriverOptions}
                          placeholder="Driver…"
                          searchPlaceholder="Search driver…"
                          loading={companyDrivers.isFetching}
                          selectedLabel={trip?.partner ? partnerSelectedLabel : undefined}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              )}
              <FormField
                control={form.control}
                name="directPartnerRef"
                render={() => <FormMessage className="col-span-6" />}
              />
              {chosenPartner?.individual && (
                <FormField
                  control={form.control}
                  name="partnerRef"
                  render={() => <FormMessage className="col-span-6" />}
                />
              )}
            </>
          ) : (
            <>
              <FormField
                control={form.control}
                name="driverRef"
                render={({ field }) => (
                  <FormItem className="col-span-3 lg:col-span-6">
                    <FormLabel>Driver</FormLabel>
                    <FormControl>
                      <SearchCombobox
                        value={field.value ?? ''}
                        onChange={field.onChange}
                        options={driverOptions}
                        placeholder="Driver…"
                        searchPlaceholder="Search driver…"
                        searchValue={driverSearch}
                        onSearchChange={setDriverSearch}
                        loading={driverSearchPending || drivers.isFetching}
                        selectedLabel={driverSelectedLabel}
                      />
                    </FormControl>
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="fleetRegNbr"
                render={({ field }) => (
                  <FormItem className="col-span-3 lg:col-span-6">
                    <FormLabel>Reg Nbr</FormLabel>
                    <FormControl>
                      <SearchCombobox
                        value={field.value ?? ''}
                        onChange={field.onChange}
                        options={regNbrOptions}
                        disabled={!rules.regNbrApplies}
                        placeholder={rules.regNbrApplies ? '—' : 'Local bookings only'}
                        searchPlaceholder="Search reg nbr…"
                        searchValue={regNbrSearch}
                        onSearchChange={setRegNbrSearch}
                        loading={regNbrSearchPending || fleetVehicles.isFetching}
                        selectedLabel={regNbrSelectedLabel}
                      />
                    </FormControl>
                  </FormItem>
                )}
              />
            </>
          )}
        </FormSection>

        {/* Closes the booking: what we charge, what we pay, what's left. */}
        <FormSection title="Pricing">
          <PriceField
            form={form}
            name="priceEur"
            label={retailLabel(service === TripEntityService.ASD, priceExVat !== false)}
            currency={retailEntry}
            disabled={priceDisabled}
            disabledReason={priceDisabledReason}
            totalHint={rules.retailAsdTotal}
            required
            className="col-span-3 lg:col-span-4"
          />
          {/* Level with the price input (below its label), not with the label. */}
          {!hideVatMode && (
            <FormField
              control={form.control}
              name="priceExVat"
              render={({ field }) => (
                <FormItem className="col-span-3 flex h-9 items-center space-y-0 self-start lg:col-span-2 lg:mt-[22px]">
                  <NetGrossToggle gross={field.value === false} onChange={(gross) => field.onChange(!gross)} disabled={priceDisabled} label="Retail price" />
                </FormItem>
              )}
            />
          )}
          <FormField
            control={form.control}
            name="noVat"
            render={({ field }) => (
              <FormItem className={cn('col-span-6 flex h-9 flex-row items-center gap-2 space-y-0 self-start lg:mt-[22px]', hideVatMode ? 'lg:col-span-8' : 'lg:col-span-6')}>
                <FormControl>
                  <Checkbox
                    checked={!!field.value || isOutsideFrance(countryCode)}
                    disabled={priceDisabled || isOutsideFrance(countryCode)}
                    onCheckedChange={(checked) => field.onChange(checked === true)}
                  />
                </FormControl>
                <span className="text-sm font-medium">No VAT</span>
                <span className="text-muted-foreground text-xs">
                  {isOutsideFrance(countryCode)
                    ? 'Automatic outside France — Article 259 A, 4° of the French General Tax Code'
                    : 'Article 259 A, 4° of the French General Tax Code — the price is final, no VAT is added'}
                </span>
              </FormItem>
            )}
          />
          <p className="text-muted-foreground col-span-6 text-xs lg:col-span-12">
            {invoicePreview(priceEur, hours, service, priceExVat, noVat, countryCode)}{extrasPreview(extras)}
          </p>
          {subContractor && (
            <PriceField
              form={form}
              name="partnerRateEur"
              label={`${service === TripEntityService.ASD ? 'Partner rate / hour' : 'Partner rate'} ${partnerGross ? 'gross' : 'net'}`}
              currency={partnerEntry}
              disabled={priceDisabled}
              disabledReason={priceDisabledReason}
              totalHint={[rules.partnerAsdTotal, rules.partnerPayoutTotal].filter(Boolean).join(' · ') || undefined}
              marginHint={rules.marginHint}
              className="col-span-3 lg:col-span-4"
            />
          )}
          {subContractor && !hideVatMode && (
            <FormField
              control={form.control}
              name="partnerRateIncVat"
              render={({ field }) => (
                <FormItem className="col-span-3 flex h-9 items-center space-y-0 self-start lg:col-span-8 lg:mt-[22px]">
                  <NetGrossToggle gross={!!field.value} onChange={field.onChange} disabled={priceDisabled} label="Partner rate" />
                </FormItem>
              )}
            />
          )}
          {/* Not in the Events bulk creation: an extra belongs to one booking. */}
          {!hideVatMode && (
            <TripExtrasField form={form} disabled={priceDisabled} noVat={isVatExempt({ noVat, countryCode })} currency={retailEntry} payoutCurrency={partnerEntry} />
          )}
        </FormSection>
      </div>
    </fieldset>
    <ConfirmActionDialog
      open={!!routeSuggestion}
      onOpenChange={(open) => !open && setRouteSuggestion(null)}
      title="Use this passenger's saved route?"
      description={
        routeSuggestion
          ? `${routeSuggestion.pickupLocation} → ${routeSuggestion.dropoffLocation ?? '—'}${routeSuggestion.vehicleType ? ` · ${routeSuggestion.vehicleType.name}` : ''} · ${Number(routeSuggestion.priceEur).toLocaleString('en-GB')} €. This fills PU, DO, vehicle and price to match.`
          : ''
      }
      confirmLabel="Use this route"
      onConfirm={() => void applyRouteSuggestion()}
    />
    </>
  )
}

function LocationField({
  form,
  name,
  label,
  applyEdit,
  required = false,
  extraOptions,
  onExtraOptionPicked,
  className,
}: {
  form: UseFormReturn<TripFormValues>
  name: 'pickupLocation' | 'dropoffLocation'
  label: string
  /** Writes down what booking-draft.ts says this lookup does to the draft. */
  applyEdit: (change: BookingChange) => Partial<TripFormValues>
  required?: boolean
  /** The selected passenger's saved addresses (if any) — listed ahead of the
   * live geocode results, same field for PU and DO alike (a saved address
   * doesn't say which end it's for). Picking one still runs it through the
   * normal geocode-on-commit below, same as typing it by hand would. */
  extraOptions?: ComboboxOption[]
  /** Fired when the value picked is one of `extraOptions` (a passenger's
   * saved address), not a live geocode hit or free text — the parent uses
   * this to offer that passenger's matching pre-registered route. */
  onExtraOptionPicked?: (value: string) => void
  /** Column span inside the enclosing FormSection grid. */
  className?: string
}) {
  const [search, setSearch] = useState('')
  const { debounced, pending } = useDebouncedSearch(search, ADDRESS_DEBOUNCE_MS)
  const [resolving, setResolving] = useState(false)
  const [hint, setHint] = useState<string | null>(null)

  // Type "JFK" and get New York's airport back, as the legacy's address
  // combobox did (makeAddressCombobox, common.js:1824/1859) — the endpoint
  // existed in v2 from the start and nothing called it, so every address had
  // to be typed in full and then resolved by hand.
  const query = debounced.trim()
  const suggestions = useGeoControllerGeocodeSearch(
    { q: query, limit: '8' },
    { query: { enabled: query.length >= ADDRESS_MIN_CHARS } },
  )
  const hits = suggestions.data?.results ?? []

  // The two calls and the spinner belong here; which fields the answer fills
  // in — and that an FBO address already typed is never overwritten — is
  // applyBookingEdit's, so it can be asserted without rendering a form.
  const locate = async (result: LocatedAddress, address: string) => {
    // The FBO address is never pre-filled from the directory: the flight and
    // FBO details of a new booking start empty.
    applyEdit({ kind: 'geocode', field: name, result })
    void address
    setHint(
      result.isAirport
        ? `Airport detected${result.iata ? ` (${result.iata})` : ''}${result.tz ? ` — ${result.tz}` : ''}`
        : result.tz,
    )
  }

  /**
   * An address committed rather than picked. The legacy geocoded it too, on
   * blur, so a pasted or hand-typed airport still filled in its timezone and
   * IATA (detectPickupTz, common.js:1384/1852).
   */
  const resolveTyped = async (address: string) => {
    if (!address.trim()) {
      setHint(null)
      return
    }
    setResolving(true)
    setHint(null)
    try {
      await locate(await geoControllerGeocodeTz({ q: address }), address)
    } catch (error) {
      setHint(getApiErrorMessage(error, 'Location lookup unavailable.'))
    } finally {
      setResolving(false)
    }
  }

  const commit = (value: string, onChange: (value: string) => void) => {
    onChange(value)
    if (extraOptions?.some((o) => o.value === value)) onExtraOptionPicked?.(value)
    const hit = hits.find((h) => h.displayName === value)
    if (hit) {
      setResolving(true)
      setHint(null)
      void locate(hit, value)
        .catch((error: unknown) => setHint(getApiErrorMessage(error, 'Location lookup unavailable.')))
        .finally(() => setResolving(false))
      return
    }
    void resolveTyped(value)
  }

  return (
    <FormField
      control={form.control}
      name={name}
      render={({ field }) => (
        <FormItem className={className}>
          <FormLabel className={cn(required && REQUIRED_MARK)}>
            <MapPin className="size-4" aria-hidden="true" />
            {label}
          </FormLabel>
          <FormControl>
            <SearchCombobox
              icon={MapPin}
              value={field.value ?? ''}
              onChange={(value) => commit(value, field.onChange)}
              options={[
                ...(extraOptions ?? []),
                ...hits.map((hit) => ({
                  value: hit.displayName,
                  label: hit.displayName,
                  description: hit.isAirport && hit.iata ? `Airport · ${hit.iata}` : (hit.tz ?? undefined),
                })),
              ]}
              placeholder="E.g. JFK, CDG, address…"
              searchPlaceholder="Search an address or airport…"
              searchValue={search}
              onSearchChange={setSearch}
              loading={query.length >= ADDRESS_MIN_CHARS && (pending || suggestions.isFetching)}
              loadingText="Searching addresses…"
              // An address is whatever the dispatcher says it is: the list
              // suggests, it never closes the field — same as the legacy's,
              // which geocoded a typed address on blur rather than refusing it.
              allowCustomValue
              selectedLabel={field.value || undefined}
            />
          </FormControl>
          {(resolving || hint) && (
            <p className="text-muted-foreground flex items-center gap-1 text-xs">
              {resolving && <Spinner />}
              {resolving ? 'Locating…' : hint}
            </p>
          )}
          <FormMessage />
        </FormItem>
      )}
    />
  )
}

function FlightInfoFields({
  form,
  commercialFlight,
  tailNbrIncomplete,
  className,
}: {
  form: UseFormReturn<TripFormValues>
  /** A flight number is entered, so FBO/Tail (private aviation) don't apply — see tripFormRules. */
  commercialFlight: boolean
  tailNbrIncomplete: boolean
  /** Column span inside the enclosing FormSection grid. */
  className?: string
}) {
  const [checking, setChecking] = useState(false)
  // A VIP M&G service ending at an airport (a departure) needs the departure flight.
  const vipDeparture = !!form.watch('vipProviderId') && !!form.watch('dropoffIata')
  // The "flight details required" errors are shown on one full-width line under
  // the cells, never inside them: a message inside a cell makes it taller than
  // its neighbours and drags the whole row out of alignment.
  const { errors: detailErrors } = useFormState({ control: form.control, name: ['flightNumber', 'fboAddress'] })
  const detailMessages = [detailErrors.flightNumber?.message, detailErrors.fboAddress?.message].filter(
    (message): message is string => !!message,
  )
  const [fboSearch, setFboSearch] = useState('')
  const { debounced: debouncedFbo, pending: fboPending } = useDebouncedSearch(fboSearch, ADDRESS_DEBOUNCE_MS)
  const fboQuery = debouncedFbo.trim()
  const fboSuggestions = useGeoControllerGeocodeSearch(
    { q: fboQuery, limit: '8' },
    { query: { enabled: fboQuery.length >= ADDRESS_MIN_CHARS } },
  )
  const fboHits = fboSuggestions.data?.results ?? []
  const [result, setResult] = useState<{ tone: 'ok' | 'warn' | 'info'; message: string } | null>(null)

  const checkFlight = async () => {
    const flightNumber = form.getValues('flightNumber') ?? ''
    const pickupDate = form.getValues('pickupDate') ?? ''
    const pickupTime = form.getValues('pickupTime') ?? ''
    // Says what is missing rather than returning silently — a button that does
    // nothing at all reads as broken (see flightCheckBlocker).
    const blocker = flightCheckBlocker({ flightNumber, pickupDate, pickupTime })
    if (blocker) {
      setResult({ tone: 'warn', message: blocker })
      return
    }
    setChecking(true)
    setResult(null)
    try {
      const response = await geoControllerFlightCheck({ flightNumber, pickupDate, pickupTime })
      if (!response.configured) {
        setResult({ tone: 'info', message: response.message ?? 'Flight verification is not configured.' })
      } else {
        setResult(
          response.match
            ? { tone: 'ok', message: 'Flight schedule matches the pickup time.' }
            : { tone: 'warn', message: 'Flight schedule does not match — double-check the pickup time.' },
        )
      }
    } catch (error) {
      setResult({ tone: 'info', message: getApiErrorMessage(error, 'Flight verification unavailable.') })
    } finally {
      setChecking(false)
    }
  }

  return (
    <div className={cn('bg-accent/40 grid grid-cols-2 gap-4 rounded-md border p-3 sm:grid-cols-4', className)}>
      <FormField
        control={form.control}
        name="flightNumber"
        render={({ field }) => (
          <FormItem>
            <FormLabel className={cn(vipDeparture && REQUIRED_MARK)}>
              <Plane className="size-4" aria-hidden="true" />
              Flight number
            </FormLabel>
            <div className="flex gap-1">
              <FormControl>
                <Input
                  placeholder="AF1234"
                  {...field}
                  onChange={(event) => {
                    field.onChange(event)
                    // A commercial flight takes precedence: FBO and tail number
                    // (private aviation) are emptied, not just greyed out.
                    if (event.target.value.trim()) {
                      form.setValue('fboAddress', '', { shouldDirty: true })
                      form.setValue('tailNbr', '', { shouldDirty: true })
                    }
                  }}
                />
              </FormControl>
              <Button type="button" variant="outline" size="sm" disabled={checking} onClick={checkFlight}>
                {checking ? '…' : 'Check'}
              </Button>
            </div>
          </FormItem>
        )}
      />
      <FormField
        control={form.control}
        name="bufferTime"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Buffer (min)</FormLabel>
            <FormControl>
              <Input
                type="number"
                // Native min removed for the same reason as Pax nb above. The
                // legacy could afford one (min="0", common.js:1570) because the
                // field sat in the Flight info popup, where a block stopped
                // that popup's Confirm and nothing else; inline it would stop
                // the booking itself.
                {...field}
                value={field.value ?? ''}
                onChange={(e) => field.onChange(e.target.value === '' ? undefined : e.target.valueAsNumber)}
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      {/* A flight number is only ever a commercial one — private aviation has
          none to look up — and these two describe the private case. Locked out
          rather than left editable but meaningless, as the legacy locked them
          (applyCommercialFlightLock, common.js:1658). Geocoded the same way as
          a trip's own PU/DO (LocationField above) — an FBO is still a real,
          mappable address, just one auto-filled from the directory lookup
          more often than typed by hand. */}
      <FormField
        control={form.control}
        name="fboAddress"
        render={({ field }) => (
          <FormItem>
            <FormLabel>FBO</FormLabel>
            <FormControl>
              <SearchCombobox
                icon={MapPin}
                value={field.value ?? ''}
                onChange={field.onChange}
                options={fboHits.map((hit) => ({ value: hit.displayName, label: hit.displayName }))}
                placeholder="FBO name or address…"
                searchPlaceholder="Search an address…"
                searchValue={fboSearch}
                onSearchChange={setFboSearch}
                loading={fboQuery.length >= ADDRESS_MIN_CHARS && (fboPending || fboSuggestions.isFetching)}
                allowCustomValue
                selectedLabel={field.value || undefined}
                disabled={commercialFlight}
              />
            </FormControl>
            {commercialFlight && <FormDescription>Not applicable to a commercial flight.</FormDescription>}
          </FormItem>
        )}
      />
      <FormField
        control={form.control}
        name="tailNbr"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Tail nbr</FormLabel>
            <FormControl>
              <Input {...field} disabled={commercialFlight} aria-invalid={tailNbrIncomplete || undefined} />
            </FormControl>
            {/* Flagged, not refused: the legacy highlighted a part-typed tail
                number and left the booking submittable (common.js:1649). */}
            {!commercialFlight && tailNbrIncomplete && (
              <FormDescription>A tail number is five characters.</FormDescription>
            )}
          </FormItem>
        )}
      />
      {result && (
        <p
          className={cn(
            'col-span-full flex items-center gap-1.5 text-xs',
            result.tone === 'ok' && 'text-success',
            result.tone === 'warn' && 'text-warning',
            result.tone === 'info' && 'text-muted-foreground',
          )}
        >
          {result.tone === 'ok' && <CircleCheck className="size-3.5" aria-hidden="true" />}
          {result.tone === 'warn' && <TriangleAlert className="size-3.5" aria-hidden="true" />}
          {result.tone === 'info' && <Info className="size-3.5" aria-hidden="true" />}
          {result.message}
        </p>
      )}
      {detailMessages.length > 0 && (
        <p role="alert" className="text-destructive col-span-full text-sm">
          {detailMessages.join(' ')}
        </p>
      )}
    </div>
  )
}

/** What this booking will be invoiced at, so the VAT rule can be checked before saving. */
function invoicePreview(
  rate: number | undefined,
  hours: number | undefined,
  service: TripEntityService,
  priceExVat: boolean | undefined,
  noVat: boolean | undefined,
  countryCode: string | undefined,
): string {
  const amount = billedAmount({ rate: rate ?? null, hours: hours ?? null, service })
  if (amount == null) return 'Enter the retail price to see what is invoiced.'
  const exempt = isVatExempt({ noVat, countryCode })
  const { net, vat, gross } = invoiceAmounts(amount, { noVat: exempt, priceExVat: priceExVat !== false })
  if (exempt) {
    const why = isOutsideFrance(countryCode) ? 'booking outside France' : 'No VAT ticked'
    return `Invoiced: ${gross.toFixed(2)} € with no VAT (${why}); net and VAT are not shown.`
  }
  return `Invoiced: ${net.toFixed(2)} € net + ${vat.toFixed(2)} € VAT (10%, France) = ${gross.toFixed(2)} € gross.`
}

/** What the validated extras add to the invoice, on their own lines. */
function extrasPreview(extras: ReturnType<typeof validatedExtras>): string {
  if (extras.length === 0) return ''
  const { net, vat, gross } = extrasTotal(extras)
  return ` + ${extras.length} extra${extras.length === 1 ? '' : 's'}: ${net.toFixed(2)} € net + ${vat.toFixed(2)} € VAT = ${gross.toFixed(2)} € gross.`
}

/** What the retail field is called: prices are entered excluding VAT, except on older bookings. */
function retailLabel(hourly: boolean, exVat: boolean): string {
  return `${exVat ? 'Retail excl. VAT' : 'Retail incl. VAT'}${hourly ? ' / hour' : ''}`
}

function PriceField({
  form,
  name,
  label,
  currency,
  disabled = false,
  disabledReason,
  totalHint,
  marginHint,
  required = false,
  className,
}: {
  form: UseFormReturn<TripFormValues>
  name: 'priceEur' | 'partnerRateEur'
  label: string
  /** The currency this price is typed in. */
  currency: EntryCurrency
  disabled?: boolean
  disabledReason?: string
  /** Marks the price as one that must be filled before the booking can be saved. */
  required?: boolean
  /** Column span inside the enclosing FormSection grid. */
  className?: string
  /** ASD grand total (rate × Nb H) — the field holds an hourly rate for that service. */
  totalHint?: string
  /** Booking margin, shown under the Partner rate the legacy computed it beside. */
  marginHint?: string
}) {
  const { currencies, code: entryCurrency, choose, foreign, rate, rateFailed } = currency

  return (
    <FormField
      control={form.control}
      name={name}
      render={({ field, fieldState }) => {
        const eur = field.value as number | undefined
        return (
          <FormItem className={className}>
            <FormLabel className={required ? REQUIRED_MARK : undefined}>{label}</FormLabel>
            <div className="flex items-center gap-1">
              <FormControl>
                {foreign ? (
                  <ForeignAmountInput
                    eur={eur}
                    rate={rate}
                    onEurChange={field.onChange}
                    onBlur={field.onBlur}
                    step="0.01"
                    placeholder="150"
                    disabled={disabled}
                    aria-invalid={fieldState.error ? true : undefined}
                    title={disabled ? disabledReason : undefined}
                  />
                ) : (
                  <Input
                    type="number"
                    // No `min` attribute on purpose: a native constraint is checked
                    // by the browser *before* the submit event, so a negative price
                    // silently aborted the whole submission — every other field's
                    // message vanished with it and Create looked dead. Validation
                    // belongs to the zod resolver (shouldUseNativeValidation is off,
                    // its default), which reports it as A price cannot be negative.
                    step="0.01"
                    placeholder="150"
                    disabled={disabled}
                    aria-invalid={fieldState.error ? true : undefined}
                    title={disabled ? disabledReason : undefined}
                    {...field}
                    value={field.value ?? ''}
                    onChange={(e) => field.onChange(e.target.value === '' ? undefined : e.target.valueAsNumber)}
                  />
                )}
              </FormControl>
              {currencies.length > 1 ? (
                <Select value={entryCurrency} onValueChange={choose} disabled={disabled}>
                  <SelectTrigger className="w-24" aria-label={`${label} currency`}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {currencies.map((c) => (
                      <SelectItem key={c} value={c}>
                        {c === 'EUR' ? '€ EUR' : c}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <span className="text-muted-foreground text-sm">€</span>
              )}
            </div>
            {disabled && disabledReason && <p className="text-muted-foreground text-xs">{disabledReason}</p>}
            {foreign && rate && eur !== undefined && (
              <p className="text-muted-foreground text-xs">
                = {eur.toFixed(2)} € · 1 {entryCurrency} = {rate.toFixed(4)} € (today's rate)
              </p>
            )}
            {foreign && rateFailed && (
              <p className="text-destructive text-xs">Today's {entryCurrency} rate is unavailable — enter the amount in €.</p>
            )}
            {totalHint && <p className="text-muted-foreground text-xs">{totalHint}</p>}
            {marginHint && <p className="text-xs font-medium">{marginHint}</p>}
            {/* Without this, "Partner rate net is required to sub-contract a
                booking." had nowhere to render: Create silently did nothing. */}
            <FormMessage />
          </FormItem>
        )
      }}
    />
  )
}
