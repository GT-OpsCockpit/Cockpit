import type { ReactNode } from 'react'
import { Check } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Card } from '@/components/ui/card'
import { STEP_ICONS } from '@/features/bookings/trip-step-icons'
import type { TravelInfoEntity } from '@cockpit/shared/api'
import cockpitPhoto from '@cockpit/shared/brand/cockpit-photo.jpg'
import cockpitLogoGold from '@cockpit/shared/brand/cockpit-logo-gold.png'

/** Shared mobile-card shell for /driver/:ref and /track/:token — no auth, no app nav. */
export function PublicPageShell({ children }: { children: ReactNode }) {
  return (
    <div className="bg-muted flex min-h-svh justify-center px-4 py-6">
      <Card className="w-full max-w-md gap-0 overflow-hidden py-0">{children}</Card>
    </div>
  )
}

/**
 * Cockpit's grey band — the wheel photo in its gold frame and the logo — atop
 * the driver's and the client's link pages, as on every email
 * (docs/feature-requests/branded-emails.md).
 */
export function CockpitBand({ children }: { children: ReactNode }) {
  return (
    <header className="bg-[#4d4d58] px-6 py-5 text-white">
      <div className="flex items-center gap-3">
        <img src={cockpitPhoto} alt="" className="size-[46px] rounded-md border border-[#dfbd69] object-cover" />
        <img src={cockpitLogoGold} alt="Cockpit" className="h-[46px] w-auto" />
      </div>
      {children}
    </header>
  )
}

export function PublicPageEmpty({ children }: { children: ReactNode }) {
  return <p className="text-muted-foreground p-10 text-center text-sm">{children}</p>
}

export function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex gap-2.5">
      <span className="text-muted-foreground w-[76px] shrink-0">{label}</span>
      <span className="font-medium">{value}</span>
    </div>
  )
}

/**
 * The flight or train under the pickup time — arrival or departure, the tail
 * and FBO of a private jet. The API words it (travel-info.util.ts), so the
 * partner page reads the same.
 */
export function TravelInfoBlock({ travel }: { travel: TravelInfoEntity | null }) {
  if (!travel) return null
  return (
    <div
      role="group"
      aria-label={travel.label}
      className="rounded-md border border-l-[3px] border-[#ecdcae] border-l-[#dfbd69] bg-[#fbf6e8] px-3 py-2"
    >
      <p className="text-[11px] font-bold tracking-wide text-[#7a6224] uppercase">{travel.label}</p>
      {travel.main && <p className="mt-0.5 text-[15px] font-semibold">{travel.main}</p>}
      {travel.detail && <p className="mt-0.5 text-[13px] text-[#444]">{travel.detail}</p>}
    </div>
  )
}

/** Same lucide vocabulary as the dispatcher's status badge — one glyph per step, app-wide. */
export function StepIcon({ done, step }: { done: boolean; step: string }) {
  const Icon = STEP_ICONS[step]
  return (
    <div
      className={cn(
        'flex size-8 shrink-0 items-center justify-center rounded-full transition-colors [&>svg]:size-4',
        done ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground',
      )}
    >
      {done ? <Check aria-hidden="true" /> : Icon ? <Icon aria-hidden="true" /> : null}
    </div>
  )
}
