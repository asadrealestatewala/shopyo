// Settings → Payments: the seller's own JazzCash, Easypaisa or bank account. Customers see it after ordering, send the money
// themselves and type the transaction ID.
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { PlusIcon } from 'lucide-react'
import { useState } from 'react'
import { useWatch } from 'react-hook-form'
import { toast } from 'sonner'
import { TRANSFER_KINDS, type TransferKind } from '@shopnex/orders/schema'
import { paymentMethodInput, paymentTransferInput } from '@shopnex/payments/contract'
import { DialogDeleteButton } from '@/components/admin/dialog-delete-button'
import { CheckboxField, FormError, TextField, TextareaField, setServerError, useZodForm } from '@/components/admin/form'
import { ImagePickerDialog } from '@/components/admin/image-picker'
import { useListParams } from '@/components/admin/list-params'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldDescription, FieldGroup, FieldLabel } from '@/components/ui/field'
import { storedImageUrl } from '@/lib/image-url'
import { orpc, type Outputs } from '@/lib/orpc'
import { tr } from '@/lib/tr'

type Method = Outputs['admin']['paymentMethods']['list'][number]
type TransferMethod = Method & { transfer: NonNullable<Method['transfer']> }

const KINDS: Record<TransferKind, { name: string; number: string; placeholder: string }> = {
  jazzcash: { name: 'JazzCash', number: 'JazzCash number or till ID', placeholder: '03xx xxxxxxx' },
  easypaisa: { name: 'Easypaisa', number: 'Easypaisa number or till ID', placeholder: '03xx xxxxxxx' },
  bank: { name: 'Bank transfer', number: 'Account number or IBAN', placeholder: 'PK…' },
}

const input = paymentMethodInput.pick({ instructions: true, active: true }).extend({ transfer: paymentTransferInput })

const empty = {
  transfer: { kind: 'jazzcash' as TransferKind, accountName: '', accountNumber: '', bankName: null, qrUrl: null },
  instructions: null,
  active: true,
}

/** Opens by itself when the page is reached from the setup steps (?add=transfer) */
export function AddTransferButton() {
  const { filter, setFilter } = useListParams()
  const [open, setOpen] = useState(filter('add') === 'transfer')
  return (
    <>
      <Button className="min-h-11" onClick={() => setOpen(true)}>
        <PlusIcon />
        {tr('Add JazzCash, Easypaisa or bank')}
      </Button>
      {open && (
        <TransferDialog
          onClose={() => {
            setOpen(false)
            if (filter('add')) setFilter('add', '')
          }}
        />
      )}
    </>
  )
}

/** Adds an account when `method` is omitted, otherwise edits (or deletes) it */
export function TransferDialog({ method, onClose }: { method?: TransferMethod; onClose: () => void }) {
  const queryClient = useQueryClient()
  const form = useZodForm(input, {
    defaultValues: method
      ? { transfer: method.transfer, instructions: method.instructions, active: method.active }
      : empty,
  })
  const [kind = 'jazzcash', qrUrl] = useWatch({ control: form.control, name: ['transfer.kind', 'transfer.qrUrl'] })
  const [picking, setPicking] = useState(false)
  const create = useMutation(orpc.admin.paymentMethods.create.mutationOptions())
  const update = useMutation(orpc.admin.paymentMethods.update.mutationOptions())
  const remove = useMutation(orpc.admin.paymentMethods.delete.mutationOptions())

  async function finish(action: Promise<unknown>, message: string) {
    try {
      await action
      await queryClient.invalidateQueries({ queryKey: orpc.admin.paymentMethods.key() })
      toast.success(message)
      onClose()
    } catch (error) {
      setServerError(form, error)
    }
  }
  const onSubmit = form.handleSubmit(({ transfer, ...rest }) => {
    const values = {
      ...rest,
      name: KINDS[transfer.kind].name,
      additionalDetails: null,
      transfer: { ...transfer, bankName: transfer.kind === 'bank' ? transfer.bankName : null },
    }
    return finish(
      method ? update.mutateAsync({ id: method.id, ...values }) : create.mutateAsync(values),
      method ? tr('Account saved') : tr('{name} added', { name: tr(values.name) }),
    )
  })

  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-h-[90svh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{method ? tr('Your account') : tr('Get paid by transfer')}</DialogTitle>
          <DialogDescription>
            {tr('Customers see this account after they order, send the money to you, and type the transaction ID.')}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} noValidate className="[&_input:not([type=checkbox])]:h-11">
          <FieldGroup>
            <div className="grid grid-cols-3 gap-2" role="group" aria-label={tr('Where is your account?')}>
              {TRANSFER_KINDS.map((k) => (
                <Button
                  key={k}
                  type="button"
                  variant={k === kind ? 'default' : 'outline'}
                  className="h-11 px-2"
                  aria-pressed={k === kind}
                  onClick={() => form.setValue('transfer.kind', k, { shouldDirty: true })}
                >
                  {k === 'bank' ? tr('Bank') : KINDS[k].name}
                </Button>
              ))}
            </div>
            {kind === 'bank' && (
              <TextField
                control={form.control}
                name="transfer.bankName"
                label={tr('Bank’s name')}
                nullable
                autoComplete="off"
              />
            )}
            <TextField
              control={form.control}
              name="transfer.accountNumber"
              label={tr(KINDS[kind].number)}
              placeholder={KINDS[kind].placeholder}
              autoComplete="off"
            />
            <TextField
              control={form.control}
              name="transfer.accountName"
              label={tr('Name on the account')}
              description={tr('Customers check this before they send, so write it exactly as the account shows it.')}
              autoComplete="off"
            />
            <Field>
              <FieldLabel>{tr('QR code (optional)')}</FieldLabel>
              {qrUrl && (
                <img
                  src={qrUrl}
                  alt={tr('Your QR code')}
                  className="size-40 rounded-lg border bg-white object-contain p-2"
                />
              )}
              <div className="flex gap-2">
                <Button type="button" variant="outline" className="min-h-11" onClick={() => setPicking(true)}>
                  {qrUrl ? tr('Change picture') : tr('Add a picture of your QR code')}
                </Button>
                {qrUrl && (
                  <Button
                    type="button"
                    variant="ghost"
                    className="min-h-11"
                    onClick={() => form.setValue('transfer.qrUrl', null, { shouldDirty: true })}
                  >
                    {tr('Remove')}
                  </Button>
                )}
              </div>
              <FieldDescription>
                {tr('From your app’s “receive money” screen, so customers can scan and pay.')}
              </FieldDescription>
            </Field>
            <TextareaField
              control={form.control}
              name="instructions"
              label={tr('Anything else to tell customers (optional)')}
              nullable
              rows={2}
            />
            <CheckboxField control={form.control} name="active" label={tr('Offer at checkout')} />
            <FormError form={form} />
            <Field orientation="horizontal" className="justify-between">
              {method ? (
                <DialogDeleteButton
                  onDelete={() => finish(remove.mutateAsync({ id: method.id }), tr('Account removed'))}
                  pending={remove.isPending}
                />
              ) : (
                <span />
              )}
              <Button type="submit" className="min-h-11" disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting ? tr('Saving…') : method ? tr('Save') : tr('Add account')}
              </Button>
            </Field>
          </FieldGroup>
        </form>
        <ImagePickerDialog
          open={picking}
          onOpenChange={setPicking}
          onPick={(image) =>
            form.setValue('transfer.qrUrl', storedImageUrl(image.url, window.location.origin), { shouldDirty: true })
          }
        />
      </DialogContent>
    </Dialog>
  )
}
