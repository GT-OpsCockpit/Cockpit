import type { ReactNode } from 'react'
import type { FieldValues } from 'react-hook-form'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import { Form } from '@/components/ui/form'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import type { RecordForm } from '@/lib/use-record-form'

/**
 * The dialog every record form in the app is wrapped in: a title, the fields,
 * then Cancel and a submit button that spins while the write is in flight.
 *
 * Callers own the fields and the wording; this owns the chrome, so the six
 * dialog primitives are wired up one way in one place instead of once per
 * record — same division as ConfirmActionDialog.
 */
export function RecordFormDialog<TValues extends FieldValues>({
  open,
  onOpenChange,
  title,
  trigger,
  record,
  submitLabel = 'Confirm',
  submitIcon,
  submitDisabled = false,
  contentClassName = 'sm:max-w-3xl',
  layout = 'plain',
  actions,
  children,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: ReactNode
  /** The button that opens it, for the dialogs that own their own open state. */
  trigger?: ReactNode
  /** Only what the chrome renders — the dialogs that own their own submit pass a literal. */
  record: Pick<RecordForm<TValues>, 'form' | 'onSubmit' | 'isSubmitting'>
  submitLabel?: ReactNode
  /** Shown on the submit button while idle — the spinner takes its place mid-write. */
  submitIcon?: ReactNode
  /** Greys out the submit button — a permission lockout, or an incomplete state. */
  submitDisabled?: boolean
  contentClassName?: string
  /**
   * `plain` scrolls the whole dialog. `scroll-body` scrolls only the fields, so
   * the title and the buttons stay put — what the long booking forms need, where
   * the submit button would otherwise sit below an ASD + sub-contracted + flight
   * block. On a phone the extra `actions` end the fields instead, leaving only
   * Cancel and submit at hand.
   */
  layout?: 'plain' | 'scroll-body'
  /** Extra buttons in the footer, before Cancel/submit (e.g. "Create & Dispatch"). */
  actions?: ReactNode
  children: ReactNode
}) {
  const scrolls = layout === 'scroll-body'
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {trigger && <DialogTrigger asChild>{trigger}</DialogTrigger>}
      <DialogContent
        className={
          scrolls
            ? `flex max-h-[90vh] flex-col overflow-hidden max-sm:overflow-hidden ${contentClassName}`
            : `max-h-[90vh] overflow-y-auto ${contentClassName}`
        }
      >
        <DialogHeader className={scrolls ? 'shrink-0' : undefined}>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <Form {...record.form}>
          <form
            className={
              scrolls
                ? 'flex min-h-0 flex-1 flex-col gap-4 max-sm:relative max-sm:-mx-2 max-sm:scroll-pb-20 max-sm:overflow-y-auto max-sm:px-2'
                : 'grid gap-4'
            }
            onSubmit={record.onSubmit}
            // The zod resolver owns validation here (shouldUseNativeValidation
            // is off, its default). Without this the browser checks `type=email`
            // / `min` / `max` first and aborts the submit before the resolver
            // runs: no message written, none cleared — fields the user had
            // since corrected kept their stale error — and the only feedback
            // was a browser bubble, in the browser's language, not the app's.
            noValidate
          >
            {scrolls ? (
              // `px-2` is not decoration: it absorbs both the focus ring an edge
              // field would otherwise have clipped, and the ~7px an InputGroup's
              // trailing button overhangs by (`has-[>button]:mr-[-0.45rem]` in
              // ui/input-group.tsx) — which lands in the padding instead of
              // turning into a horizontal scrollbar. `-mx-2` gives it back, so
              // the fields stay flush with the title and the buttons.
              // `relative` keeps the hidden inputs Radix adds (absolutely
              // positioned) inside the scroll: without it they stretch the
              // dialog itself, which then slides away under its own title.
              // On a phone the form scrolls instead, buttons included.
              <div className="relative -mx-2 min-h-0 flex-1 overflow-y-auto px-2 max-sm:flex-none max-sm:overflow-visible">
                {children}
              </div>
            ) : (
              children
            )}
            <DialogFooter className={scrolls ? 'shrink-0 max-sm:contents' : undefined}>
              <div
                className={
                  scrolls
                    ? 'bg-background sticky bottom-0 z-10 order-last -mx-2 grid grid-cols-2 gap-2 border-t px-2 pt-3 sm:contents'
                    : 'contents'
                }
              >
                <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={record.isSubmitting || submitDisabled}>
                  {record.isSubmitting ? <Spinner /> : submitIcon}
                  {submitLabel}
                </Button>
              </div>
              {actions && <div className={scrolls ? 'flex flex-wrap gap-2 sm:contents' : 'contents'}>{actions}</div>}
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
