import { COMPANY } from '@cockpit/shared'
import cockpitLogo from '@/assets/cockpit-logo.png'
import cockpitLogoGold from '@cockpit/shared/brand/cockpit-logo-gold.png'
import companyLogo from '@cockpit/shared/brand/company-logo.png'
import companyLogoWhite from '@cockpit/shared/brand/company-logo-white.png'
import { cn } from '@/lib/utils'

/** Heights of the Cockpit logo and of the company's, and the gap between them. */
const SIZES = {
  bar: { stack: 'gap-px md:gap-0.5', cockpit: 'h-[24px] md:h-[30px]', company: 'h-[13px] md:h-[15px]', name: 'text-[9px]' },
  band: { stack: 'gap-[6px]', cockpit: 'h-[44px]', company: 'h-[20px]', name: 'text-[13px] leading-[20px]' },
  signIn: { stack: 'gap-[6px]', cockpit: 'h-[50px]', company: 'h-[22px]', name: 'text-[14px] leading-[22px]' },
}

/**
 * The Cockpit logo with, under it, the company that uses it: its logo, or its
 * name when it has none (docs/feature-requests/company-logo.md).
 */
export function BrandLogo({
  size,
  onGrey = false,
  company = COMPANY,
}: {
  size: keyof typeof SIZES
  /** On the grey band: Cockpit in gold, the company in white. */
  onGrey?: boolean
  company?: typeof COMPANY
}) {
  const s = SIZES[size]
  return (
    <span className={cn('inline-flex shrink-0 flex-col items-center', s.stack)}>
      <img src={onGrey ? cockpitLogoGold : cockpitLogo} alt="Cockpit" className={cn('w-auto', s.cockpit)} />
      {company.hasLogo ? (
        <img src={onGrey ? companyLogoWhite : companyLogo} alt={company.name} className={cn('w-auto', s.company)} />
      ) : (
        <span className={cn('font-medium whitespace-nowrap', s.name, onGrey && 'text-white')}>{company.name}</span>
      )}
    </span>
  )
}
