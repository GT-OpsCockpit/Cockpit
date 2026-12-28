import { useEffect, useState } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { getApiErrorMessage } from '@/lib/api-error'
import { Button } from '@/components/ui/button'
import { InputOTP, InputOTPGroup, InputOTPSlot } from '@/components/ui/input-otp'
import { Spinner } from '@/components/ui/spinner'
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'

// Mirrors the server's OTP_TTL_MINUTES (see apps/api/src/auth/auth.service.ts).
const OTP_TTL_SECONDS = 5 * 60

const codeSchema = z.object({
  code: z.string().regex(/^\d{6}$/, 'Enter the 6-digit code.'),
})

function formatCountdown(seconds: number): string {
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  return `${m}:${String(s).padStart(2, '0')}`
}

/**
 * The code emailed at sign-in, for the dispatch team and for a driver opening
 * their link: same length, same lifetime.
 */
export function OtpForm({
  devCode,
  onBack,
  onVerify,
}: {
  devCode?: string
  onBack: () => void
  /** Signs in with the code; what it throws is shown under the field. */
  onVerify: (code: string) => Promise<void>
}) {
  const form = useForm({
    resolver: zodResolver(codeSchema),
    defaultValues: { code: devCode ?? '' },
  })
  const [secondsLeft, setSecondsLeft] = useState(OTP_TTL_SECONDS)

  useEffect(() => {
    if (secondsLeft <= 0) return
    const id = setInterval(() => setSecondsLeft((s) => s - 1), 1000)
    return () => clearInterval(id)
  }, [secondsLeft])

  const expired = secondsLeft <= 0

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      await onVerify(values.code)
    } catch (error) {
      form.setError('root', { message: getApiErrorMessage(error, 'Invalid or expired code.') })
    }
  })

  return (
    <Form {...form}>
      <form onSubmit={onSubmit} className="grid gap-4" noValidate>
        {devCode && (
          <p className="rounded-md bg-accent px-3 py-2 text-accent-foreground text-sm">
            Dev mode: code auto-filled ({devCode}).
          </p>
        )}
        <FormField
          control={form.control}
          name="code"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Verification code</FormLabel>
              <FormControl>
                <InputOTP
                  maxLength={6}
                  autoComplete="one-time-code"
                  autoFocus
                  disabled={expired}
                  {...field}
                >
                  <InputOTPGroup>
                    {[0, 1, 2, 3, 4, 5].map((index) => (
                      <InputOTPSlot key={index} index={index} />
                    ))}
                  </InputOTPGroup>
                </InputOTP>
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        {expired ? (
          <p className="text-destructive text-sm">
            This code has expired. Go back and sign in again.
          </p>
        ) : (
          <p className="text-muted-foreground text-sm">
            Code expires in {formatCountdown(secondsLeft)}.
          </p>
        )}
        {form.formState.errors.root && (
          <p className="text-destructive text-sm">{form.formState.errors.root.message}</p>
        )}
        <div className="grid grid-cols-2 gap-2">
          <Button type="button" variant="outline" onClick={onBack}>
            Back
          </Button>
          <Button type="submit" disabled={expired || form.formState.isSubmitting}>
            {form.formState.isSubmitting && <Spinner />}
            {form.formState.isSubmitting ? 'Verifying…' : 'Verify'}
          </Button>
        </div>
      </form>
    </Form>
  )
}
