import { useSearchParams } from 'react-router'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { CockpitBand } from '@/features/public-tracking/public-trip-ui'
import { PRIVACY_POLICY } from './privacy-policy'

/** Public, no session: the address given to Apple. /privacy in English, /privacy?lang=fr in French. */
export function PrivacyPage() {
  const [params, setParams] = useSearchParams()
  const lang = params.get('lang') === 'fr' ? 'fr' : 'en'
  const policy = PRIVACY_POLICY[lang]

  return (
    <div className="bg-muted flex min-h-svh justify-center px-4 py-6">
      <Card className="w-full max-w-2xl gap-0 overflow-hidden py-0" lang={lang}>
        <CockpitBand>
          <h1 className="mt-4 text-xl font-semibold">{policy.title}</h1>
          <p className="mt-1 text-sm opacity-80">{policy.updated}</p>
        </CockpitBand>
        <div className="space-y-6 px-6 py-6 text-sm leading-relaxed">
          <Button variant="outline" size="sm" onClick={() => setParams(lang === 'fr' ? {} : { lang: 'fr' }, { replace: true })}>
            {lang === 'fr' ? 'Read in English' : 'Lire en français'}
          </Button>
          <p>{policy.intro}</p>
          {policy.sections.map((section) => (
            <section key={section.title} className="space-y-2">
              <h2 className="text-base font-semibold">{section.title}</h2>
              {section.points && (
                <ul className="list-disc space-y-1 pl-5">
                  {section.points.map((point) => (
                    <li key={point}>{point}</li>
                  ))}
                </ul>
              )}
              {section.paragraphs?.map((paragraph) => (
                <p key={paragraph}>{paragraph}</p>
              ))}
            </section>
          ))}
        </div>
      </Card>
    </div>
  )
}
