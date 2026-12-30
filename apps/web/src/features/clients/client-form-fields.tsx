import type { UseFormReturn } from 'react-hook-form'
import { ClientEntityBilling, ClientEntityClientType } from '@cockpit/shared/api'
import { CUSTOMER_TYPES } from '@cockpit/shared'
import { SearchCombobox } from '@/components/search-combobox'
import { EmailInput } from '@/components/email-input'
import { FormSection } from '@/components/form-section'
import { useCountryOptions } from '@/hooks/use-country-options'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form'
import type { ClientFormValues } from './client-form-schema'

export function ClientFormFields({
  form,
  disabled = false,
}: {
  form: UseFormReturn<ClientFormValues>
  disabled?: boolean
}) {
  const clientType = form.watch('clientType')
  const isCompany = clientType === ClientEntityClientType.COMPANY

  const countryOptions = useCountryOptions()

  return (
    <fieldset disabled={disabled} className="contents">
      <div className="grid gap-6">
        <FormSection title="Account">
          <FormField
            control={form.control}
            name="clientType"
            render={({ field }) => (
              <FormItem className="col-span-6 sm:col-span-2 lg:col-span-4">
                <FormLabel>Account type</FormLabel>
                <Select value={field.value} onValueChange={field.onChange}>
                  <FormControl>
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    <SelectItem value={ClientEntityClientType.INDIVIDUAL}>Individual</SelectItem>
                    <SelectItem value={ClientEntityClientType.COMPANY}>Company</SelectItem>
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="customerType"
            render={({ field }) => (
              <FormItem className="col-span-6 sm:col-span-2 lg:col-span-4">
                <FormLabel>Customer type</FormLabel>
                <Select value={field.value || undefined} onValueChange={field.onChange}>
                  <FormControl>
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="Select a customer type" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {CUSTOMER_TYPES.map((type) => (
                      <SelectItem key={type} value={type}>
                        {type}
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
            name="billing"
            render={({ field }) => (
              <FormItem className="col-span-6 sm:col-span-2 lg:col-span-4">
                <FormLabel>Payment</FormLabel>
                <Select value={field.value} onValueChange={field.onChange}>
                  <FormControl>
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    <SelectItem value={ClientEntityBilling.ACCOUNT}>Central</SelectItem>
                    <SelectItem value={ClientEntityBilling.CARD}>Card</SelectItem>
                    <SelectItem value={ClientEntityBilling.CASH}>Cash</SelectItem>
                  </SelectContent>
                </Select>
              </FormItem>
            )}
          />
          {!isCompany && (
            <>
              <FormField
                control={form.control}
                name="contactFirstName"
                render={({ field }) => (
                  <FormItem className="col-span-6 sm:col-span-2 lg:col-span-4">
                    <FormLabel>First name</FormLabel>
                    <FormControl>
                      <Input {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="contactLastName"
                render={({ field }) => (
                  <FormItem className="col-span-6 sm:col-span-2 lg:col-span-4">
                    <FormLabel>Last name</FormLabel>
                    <FormControl>
                      <Input {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </>
          )}
          {isCompany && (
            <FormField
              control={form.control}
              name="company"
              render={({ field }) => (
                <FormItem className="col-span-6 sm:col-span-4 lg:col-span-8">
                  <FormLabel>Company name</FormLabel>
                  <FormControl>
                    <Input {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          )}
          <FormField
            control={form.control}
            name="acronym"
            render={({ field }) => (
              <FormItem className="col-span-6 sm:col-span-2 lg:col-span-4">
                <FormLabel>Acronym</FormLabel>
                <FormControl>
                  <Input {...field} />
                </FormControl>
                {/* The 4-character cap (restored 2026-08-29) had nowhere to
                    report itself, so a longer acronym made Create do nothing. */}
                <FormMessage />
              </FormItem>
            )}
          />
        </FormSection>

        <FormSection title="Emails">
          <FormField
            control={form.control}
            name="email"
            render={({ field }) => (
              <FormItem className="col-span-6 sm:col-span-3 lg:col-span-6">
                <FormLabel>Email</FormLabel>
                <FormControl>
                  <EmailInput value={field.value ?? ''} onChange={field.onChange} />
                </FormControl>
                <FormDescription>Main email: receives the booking confirmations.</FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="accountingEmail"
            render={({ field }) => (
              <FormItem className="col-span-6 sm:col-span-3 lg:col-span-6">
                <FormLabel>Accounting email</FormLabel>
                <FormControl>
                  <EmailInput value={field.value ?? ''} onChange={field.onChange} />
                </FormControl>
                <FormDescription>Invoices only. If empty, they go to the main email.</FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />
        </FormSection>

        <FormSection title="Billing details">
          <FormField
            control={form.control}
            name="vatNumber"
            render={({ field }) => (
              <FormItem className="col-span-6 sm:col-span-3 lg:col-span-6">
                <FormLabel>VAT number</FormLabel>
                <FormControl>
                  <Input {...field} />
                </FormControl>
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="refPoOther"
            render={({ field }) => (
              <FormItem className="col-span-6 sm:col-span-3 lg:col-span-6">
                <FormLabel>Ref. / PO / Other</FormLabel>
                <FormControl>
                  <Input {...field} />
                </FormControl>
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="address"
            render={({ field }) => (
              <FormItem className="col-span-6 lg:col-span-12">
                <FormLabel>Address</FormLabel>
                <FormControl>
                  <Input {...field} />
                </FormControl>
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="postalCode"
            render={({ field }) => (
              <FormItem className="col-span-2 lg:col-span-3">
                <FormLabel>Postal code</FormLabel>
                <FormControl>
                  <Input {...field} />
                </FormControl>
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="city"
            render={({ field }) => (
              <FormItem className="col-span-4 lg:col-span-5">
                <FormLabel>City</FormLabel>
                <FormControl>
                  <Input {...field} />
                </FormControl>
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="countryCode"
            render={({ field }) => (
              <FormItem className="col-span-6 lg:col-span-4">
                <FormLabel>Country</FormLabel>
                <FormControl>
                  <SearchCombobox
                    value={field.value ?? ''}
                    onChange={field.onChange}
                    options={countryOptions}
                    placeholder="Country…"
                    searchPlaceholder="Search country…"
                  />
                </FormControl>
              </FormItem>
            )}
          />
        </FormSection>
      </div>
    </fieldset>
  )
}
