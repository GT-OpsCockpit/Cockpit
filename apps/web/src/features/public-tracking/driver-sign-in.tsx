import { useState } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { useDriverAuthControllerRequestCode, useDriverAuthControllerVerify } from '@cockpit/shared/api'
import { getApiErrorMessage } from '@/lib/api-error'
import { requiredEmail } from '@/lib/contact-fields'
import { OtpForm } from '@/features/auth/otp-form'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form'
import { saveDriverSession, type DriverSession } from './driver-session'
import { CockpitBand, PublicPageShell } from './public-trip-ui'

const emailSchema = z.object({ email: requiredEmail('Email is required.') })

/** The driver's sign-in before their link opens: same email and code as the Cockpit Driver app. */
export function DriverSignIn({ onSignedIn }: { onSignedIn: (session: DriverSession) => void }) {
  const [sent, setSent] = useState<{ email: string; devCode?: string } | null>(null)
  const form = useForm({ resolver: zodResolver(emailSchema), defaultValues: { email: '' } })
  const requestCode = useDriverAuthControllerRequestCode()
  const verify = useDriverAuthControllerVerify()

  const onSubmit = form.handleSubmit(async ({ email }) => {
    try {
      const { devCode } = await requestCode.mutateAsync({ data: { email } })
      setSent({ email, devCode })
    } catch (error) {
      form.setError('root', { message: getApiErrorMessage(error, 'The code could not be sent.') })
    }
  })

  async function signIn(email: string, code: string) {
    onSignedIn(saveDriverSession(await verify.mutateAsync({ data: { email, code, viaLink: true } })))
  }

  return (
    <PublicPageShell>
      <CockpitBand>
        <h1 className="mt-4 text-lg font-semibold">Driver sign-in</h1>
        <p className="mt-1 text-sm opacity-80">
          {sent ? `Enter the code we sent to ${sent.email}.` : 'Sign in to open your trip.'}
        </p>
      </CockpitBand>
      <div className="px-6 py-5">
        {sent ? (
          <OtpForm devCode={sent.devCode} onBack={() => setSent(null)} onVerify={(code) => signIn(sent.email, code)} />
        ) : (
          <Form {...form}>
            <form onSubmit={(event) => void onSubmit(event)} className="grid gap-4" noValidate>
              <FormField
                control={form.control}
                name="email"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Email</FormLabel>
                    <FormControl>
                      <Input type="email" autoComplete="email" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              {form.formState.errors.root && (
                <p className="text-destructive text-sm">{form.formState.errors.root.message}</p>
              )}
              <Button type="submit" disabled={requestCode.isPending} className="w-full">
                {requestCode.isPending && <Spinner />}
                {requestCode.isPending ? 'Sending…' : 'Send me a code'}
              </Button>
            </form>
          </Form>
        )}
      </div>
    </PublicPageShell>
  )
}
