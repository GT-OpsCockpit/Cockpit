import { useEffect, useState } from 'react'
import { EyeIcon, EyeOffIcon } from 'lucide-react'
import { BrandLogo } from '@/components/brand-logo'
import cockpitPhoto from '@cockpit/shared/brand/cockpit-photo.jpg'
import { useNavigate } from 'react-router'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import {
  useAuthControllerLogin,
  useAuthControllerVerify,
  getAuthControllerMeQueryKey,
} from '@cockpit/shared/api'
import { queryClient } from '@/lib/query-client'
import { getApiErrorMessage } from '@/lib/api-error'
import { requiredEmail } from '@/lib/contact-fields'
import { OtpForm } from './otp-form'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from '@/components/ui/input-group'
import { Spinner } from '@/components/ui/spinner'
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'

const credentialsSchema = z.object({
  // requiredEmail, not z.email(): the API checks the address with the shared
  // isValidEmail, and zod's own regex disagrees with it on edge cases.
  email: requiredEmail('Email is required.'),
  password: z.string().min(1, 'Password is required.'),
})

type Step =
  | { kind: 'credentials' }
  | { kind: 'otp'; email: string; devCode?: string }

export function LoginPage() {
  const navigate = useNavigate()
  const [step, setStep] = useState<Step>({ kind: 'credentials' })
  const verify = useAuthControllerVerify()

  async function signIn(email: string, code: string) {
    await verify.mutateAsync({ data: { email, code } })
    await queryClient.invalidateQueries({ queryKey: getAuthControllerMeQueryKey() })
    void navigate('/bookings', { replace: true })
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/40 px-4">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle className="flex items-center gap-3">
            <img
              src={cockpitPhoto}
              alt=""
              className="size-[78px] rounded-md object-cover"
            />
            <BrandLogo size="signIn" />
          </CardTitle>
          <CardDescription>
            {step.kind === 'credentials'
              ? 'Sign in to your dispatch account.'
              : `Enter the code we sent to ${step.email}.`}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {/* Hidden rather than unmounted: the OTP step is where a mistyped
              address is noticed, and "Back" used to hand back an empty form
              because CredentialsForm's state died with it. Keeping it mounted
              also keeps the password inside the component that collected it,
              instead of lifting it into LoginPage for the whole OTP step.
              The `hidden` attribute rather than a class: it also takes the
              fields out of the tab order and the accessibility tree, which a
              bare display:none would only do by side effect. */}
          <div hidden={step.kind !== 'credentials'}>
            <CredentialsForm visible={step.kind === 'credentials'} onCodeSent={setStep} />
          </div>
          {step.kind === 'otp' && (
            <OtpForm
              devCode={step.devCode}
              onBack={() => setStep({ kind: 'credentials' })}
              onVerify={(code) => signIn(step.email, code)}
            />
          )}
        </CardContent>
      </Card>
    </div>
  )
}

function CredentialsForm({
  visible,
  onCodeSent,
}: {
  /** False while the OTP step is up — the form stays mounted, just out of the way. */
  visible: boolean
  onCodeSent: (step: Step) => void
}) {
  const [passwordVisible, setPasswordVisible] = useState(false)
  const form = useForm({
    resolver: zodResolver(credentialsSchema),
    defaultValues: { email: '', password: '' },
  })
  const login = useAuthControllerLogin()

  // Replaces the email field's autoFocus, which only ever fired on mount and
  // so did nothing on the way back from the OTP step.
  useEffect(() => {
    if (visible) form.setFocus('email')
  }, [visible, form])

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      const result = await login.mutateAsync({ data: values })
      onCodeSent({ kind: 'otp', email: values.email, devCode: result.devCode })
    } catch (error) {
      form.setError('root', { message: getApiErrorMessage(error, 'Invalid email or password.') })
    }
  })

  return (
    <Form {...form}>
      <form onSubmit={onSubmit} className="grid gap-4" noValidate>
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
        <FormField
          control={form.control}
          name="password"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Password</FormLabel>
              <InputGroup>
                <FormControl>
                  <InputGroupInput
                    type={passwordVisible ? 'text' : 'password'}
                    autoComplete="current-password"
                    {...field}
                  />
                </FormControl>
                <InputGroupAddon align="inline-end">
                  <InputGroupButton
                    size="icon-xs"
                    aria-label={passwordVisible ? 'Hide password' : 'Show password'}
                    aria-pressed={passwordVisible}
                    onClick={() => setPasswordVisible((visible) => !visible)}
                  >
                    {passwordVisible ? <EyeOffIcon /> : <EyeIcon />}
                  </InputGroupButton>
                </InputGroupAddon>
              </InputGroup>
              <FormMessage />
            </FormItem>
          )}
        />
        {form.formState.errors.root && (
          <p className="text-destructive text-sm">{form.formState.errors.root.message}</p>
        )}
        <Button type="submit" disabled={login.isPending} className="w-full">
          {login.isPending && <Spinner />}
          {login.isPending ? 'Signing in…' : 'Continue'}
        </Button>
      </form>
    </Form>
  )
}
