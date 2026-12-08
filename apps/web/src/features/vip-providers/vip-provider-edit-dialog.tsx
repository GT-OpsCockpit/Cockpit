import { useRecordForm } from '@/lib/use-record-form'
import { RecordFormDialog } from '@/components/record-form-dialog'
import { PermanentDeleteAction } from '@/components/permanent-delete-action'
import { VipProviderFormFields } from './vip-provider-form-fields'
import { vipProviderFormDefaults, vipProviderFormSchema, type VipProviderFormValues } from './vip-provider-form-schema'
import { toVipProviderDto, vipProviderToFormValues } from './vip-provider-form-mapping'
import {
  useVipProviderDelete,
  useVipProviderUpdate,
  vipProvidersListQueryKeyPrefix,
  type VipProviderEntity,
} from './vip-providers-api'

export function VipProviderEditDialog({
  provider,
  onOpenChange,
}: {
  provider: VipProviderEntity | null
  onOpenChange: (open: boolean) => void
}) {
  const updateProvider = useVipProviderUpdate()
  const deleteProvider = useVipProviderDelete()

  const record = useRecordForm<VipProviderFormValues, unknown>({
    schema: vipProviderFormSchema,
    values: provider ? vipProviderToFormValues(provider) : vipProviderFormDefaults(),
    submit: (values) => updateProvider.mutateAsync({ id: provider!.id, data: toVipProviderDto(values) }),
    success: () => `${provider?.name} updated.`,
    error: 'Error updating the provider.',
    invalidate: [vipProvidersListQueryKeyPrefix],
    close: () => onOpenChange(false),
    disabled: !provider,
  })

  return (
    <RecordFormDialog
      open={!!provider}
      onOpenChange={onOpenChange}
      title={`Edit VIP M&G provider${provider ? ` — ${provider.name}` : ''}`}
      record={record}
      contentClassName="sm:max-w-2xl"
      actions={
        provider && (
          <PermanentDeleteAction
            label={`provider ${provider.name}`}
            description={`${provider.name} will be removed from the list for good, with its airports and rates.`}
            onDelete={() => deleteProvider.mutateAsync({ id: provider.id })}
            invalidateKey={vipProvidersListQueryKeyPrefix}
            onDeleted={() => onOpenChange(false)}
          />
        )
      }
    >
      <VipProviderFormFields form={record.form} />
    </RecordFormDialog>
  )
}
