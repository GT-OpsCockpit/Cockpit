import { useState } from 'react'
import { Plus } from 'lucide-react'
import { useRecordForm } from '@/lib/use-record-form'
import { RecordFormDialog } from '@/components/record-form-dialog'
import { Button } from '@/components/ui/button'
import { VipProviderFormFields } from './vip-provider-form-fields'
import { vipProviderFormDefaults, vipProviderFormSchema, type VipProviderFormValues } from './vip-provider-form-schema'
import { toVipProviderDto } from './vip-provider-form-mapping'
import { useVipProviderCreate, vipProvidersListQueryKeyPrefix } from './vip-providers-api'

export function VipProviderCreateDialog() {
  const [open, setOpen] = useState(false)
  const createProvider = useVipProviderCreate()

  const record = useRecordForm<VipProviderFormValues, unknown>({
    schema: vipProviderFormSchema,
    defaultValues: vipProviderFormDefaults(),
    submit: (values) => createProvider.mutateAsync(toVipProviderDto(values)),
    success: () => 'VIP M&G provider created.',
    error: 'Error creating the provider.',
    invalidate: [vipProvidersListQueryKeyPrefix],
    close: () => setOpen(false),
  })

  const onOpenChange = (next: boolean) => {
    setOpen(next)
    if (!next) record.reset()
  }

  return (
    <RecordFormDialog
      open={open}
      onOpenChange={onOpenChange}
      title="New VIP M&G provider"
      trigger={
        <Button>
          <Plus className="size-4" />
          New provider
        </Button>
      }
      record={record}
      contentClassName="sm:max-w-2xl"
      submitLabel="Create"
      submitIcon={<Plus className="size-4" />}
    >
      <VipProviderFormFields form={record.form} />
    </RecordFormDialog>
  )
}
