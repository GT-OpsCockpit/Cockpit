import { useRef, useState, type ChangeEvent } from 'react'
import { Target } from 'lucide-react'
import { toast } from 'sonner'
import { getTripsControllerListQueryKey, type TripEntity } from '@cockpit/shared/api'
import { queryClient } from '@/lib/query-client'
import { getApiErrorMessage } from '@/lib/api-error'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import { composeNameboardFile } from './nameboard-compose'
import { MAX_FILE_SIZE, uploadNameboard } from './nameboard-upload-dialog'

/** The three nameboard buttons (Upload, Upload logo, Preview) share one width. */
export const NAMEBOARD_BUTTON_WIDTH = 'w-36 justify-center'

/**
 * "Upload logo": the picked logo and the name on the sign (the passenger's by
 * default) become the nameboard, as a landscape A4 PDF. On a saved booking it is uploaded straight away; on a booking
 * being created it is held by the dialog and attached once the booking exists.
 */
export function NameboardLogoButton({
  trip,
  name,
  onPending,
  disabled = false,
  disabledHint,
}: {
  trip?: TripEntity | null
  /** The name printed under the logo: the sign's, or the passenger's when it has none. */
  name: string
  onPending?: (file: File | null) => void
  /** The sign does not apply to this booking (not an airport or station pickup). */
  disabled?: boolean
  disabledHint?: string
}) {
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)

  const onPick = async (event: ChangeEvent<HTMLInputElement>) => {
    const logo = event.target.files?.[0] ?? null
    event.target.value = ''
    if (!logo) return
    if (!name.trim()) {
      toast.error('Enter the passenger name first: it is printed under the logo.')
      return
    }
    if (logo.size > MAX_FILE_SIZE) {
      toast.error('File too large (10MB max).')
      return
    }
    setBusy(true)
    try {
      const board = await composeNameboardFile(logo, name)
      if (trip) {
        await uploadNameboard(trip.ref, board)
        toast.success(`Nameboard uploaded for trip ${trip.ref}.`)
        void queryClient.invalidateQueries({ queryKey: getTripsControllerListQueryKey() })
      } else {
        onPending?.(board)
      }
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Error creating the nameboard.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className={NAMEBOARD_BUTTON_WIDTH}
        title={disabled && disabledHint ? disabledHint : 'Upload a logo: it is printed with the passenger name'}
        disabled={busy || disabled || (!trip && !onPending)}
        onClick={() => input.current?.click()}
      >
        {busy ? <Spinner /> : <Target className="size-4" aria-hidden="true" />}
        Upload logo
      </Button>
      <input ref={input} type="file" accept="image/png,image/jpeg" className="hidden" onChange={(e) => void onPick(e)} />
    </>
  )
}
