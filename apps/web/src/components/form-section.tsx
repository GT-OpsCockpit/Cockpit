import type { ReactNode } from 'react'

/** The title a form's sections share. */
export function FormSectionTitle({ children }: { children: ReactNode }) {
  return (
    <h3 className="text-muted-foreground border-b pb-1.5 text-xs font-semibold tracking-wider uppercase">{children}</h3>
  )
}

/**
 * One business group of a form. Each owns its own 6-column grid (12 on a wide
 * screen), so a conditional field appearing only reflows its own section
 * instead of shifting every field below it.
 */
export function FormSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid gap-3">
      <FormSectionTitle>{title}</FormSectionTitle>
      <div className="grid grid-cols-6 items-start gap-x-4 gap-y-3 lg:grid-cols-12">{children}</div>
    </section>
  )
}
