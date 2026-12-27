import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CopyIcon, PlusIcon } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { domainInput } from '@shopnex/tenancy/contract'
import { DataTable, columnHelper } from '@/components/admin/data-table'
import { FormError, TextField, setServerError, useZodForm } from '@/components/admin/form'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { Field, FieldGroup } from '@/components/ui/field'
import { formatDate } from '@/lib/format'
import { orpc, type Outputs } from '@/lib/orpc'
import { tr } from '@/lib/tr'
import { trParts } from '@/components/admin/tr-parts'

type Domain = Outputs['admin']['domains']['list']['domains'][number]

export function DomainsCard() {
  const { data, error, isPending } = useQuery(orpc.admin.domains.list.queryOptions())

  const col = columnHelper<Domain>()
  const columns = [
    col.accessor('domain', {
      header: tr('Domain'),
      cell: ({ row: { original: d } }) => <span className="font-medium">{d.domain}</span>,
    }),
    col.display({
      id: 'status',
      header: tr('Status'),
      cell: ({ row: { original: d } }) =>
        d.verified ? (
          <span className="flex items-center gap-2">
            <Badge variant="secondary">{tr('Verified')}</Badge>
            <span className="text-xs text-muted-foreground">{formatDate(d.verifiedAt!)}</span>
          </span>
        ) : (
          <Badge variant="outline">{tr('Pending verification')}</Badge>
        ),
    }),
    col.display({
      id: 'actions',
      cell: ({ row: { original: d } }) => (
        <span className="flex justify-end gap-1">
          {!d.verified && <VerifyButton domain={d} />}
          <DeleteDomainButton domain={d} />
        </span>
      ),
      meta: { className: 'text-end' },
    }),
  ]

  return (
    <Card>
      <CardHeader>
        <CardTitle>{tr('Domains')}</CardTitle>
        <CardDescription>
          {tr(
            'Add the address your storefront lives on, create the DNS record shown to prove you own it, then verify.',
          )}
        </CardDescription>
        <CardAction>
          <NewDomainButton />
        </CardAction>
      </CardHeader>
      <CardContent className="space-y-4">
        {data && !data.routing && (
          <p className="rounded-md border bg-muted/50 p-3 text-sm text-muted-foreground">
            {trParts(
              tr(
                'This install serves one shop on every address, so your storefront already answers on any domain that points here. Domains choose the shop per address when the server runs with {setting}.',
              ),
              { setting: <code className="font-mono text-xs">TENANCY_MODE=multi</code> },
            )}
          </p>
        )}
        <DataTable
          columns={columns}
          data={data?.domains}
          getRowId={(d) => d.id}
          isPending={isPending}
          error={error}
          empty={tr('No domains yet.')}
        />
      </CardContent>
    </Card>
  )
}

function CopyValue({ label, value }: { label: string; value: string }) {
  return (
    <div className="space-y-1">
      <div className="text-xs font-medium text-muted-foreground">{label}</div>
      <div className="flex items-center gap-2">
        <code className="min-w-0 flex-1 break-all rounded bg-muted px-2 py-1 font-mono text-xs">{value}</code>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={tr('Copy {x}', { x: label.toLowerCase() })}
          onClick={async () => {
            await navigator.clipboard.writeText(value)
            toast.success(tr('Copied'))
          }}
        >
          <CopyIcon />
        </Button>
      </div>
    </div>
  )
}

function NewDomainButton() {
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  // After adding: the record to create
  const [added, setAdded] = useState<Domain | null>(null)
  const form = useZodForm(domainInput, { defaultValues: { domain: '' } })
  const create = useMutation(orpc.admin.domains.create.mutationOptions())

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      setAdded(await create.mutateAsync(values))
      await queryClient.invalidateQueries({ queryKey: orpc.admin.domains.key() })
      form.reset()
    } catch (error) {
      setServerError(form, error, { CONFLICT: 'domain', BAD_REQUEST: 'domain' })
    }
  })

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (!next) setAdded(null)
      }}
    >
      <DialogTrigger render={<Button variant="outline" size="sm" />}>
        <PlusIcon />
        {tr('Add domain')}
      </DialogTrigger>
      <DialogContent>
        {added ? (
          <>
            <DialogHeader>
              <DialogTitle>{tr('Verify {domain}', { domain: added.domain })}</DialogTitle>
              <DialogDescription>
                {tr(
                  'Add this TXT record at your DNS provider, then press Verify on the domain. DNS changes can take a while to show up.',
                )}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3">
              <CopyValue label={tr('Type')} value={added.record.type} />
              <CopyValue label={tr('Name')} value={added.record.name} />
              <CopyValue label={tr('Value')} value={added.record.value} />
            </div>
            <DialogFooter>
              <DialogClose render={<Button />}>{tr('Done')}</DialogClose>
            </DialogFooter>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>{tr('Add domain')}</DialogTitle>
              <DialogDescription>{tr('The address people will visit, like shop.example.com.')}</DialogDescription>
            </DialogHeader>
            <form onSubmit={onSubmit} noValidate>
              <FieldGroup>
                <TextField
                  control={form.control}
                  name="domain"
                  label={tr('Domain')}
                  placeholder="shop.example.com"
                  autoComplete="off"
                />
                <FormError form={form} />
                <Field orientation="horizontal" className="justify-end">
                  <Button type="submit" disabled={form.formState.isSubmitting}>
                    {form.formState.isSubmitting ? tr('Adding…') : tr('Add domain')}
                  </Button>
                </Field>
              </FieldGroup>
            </form>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}

function VerifyButton({ domain }: { domain: Domain }) {
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const verify = useMutation(orpc.admin.domains.verify.mutationOptions())

  async function onVerify() {
    try {
      const result = await verify.mutateAsync({ id: domain.id })
      if (result.verified) {
        await queryClient.invalidateQueries({ queryKey: orpc.admin.domains.key() })
        toast.success(tr('{domain} verified', { domain: domain.domain }))
        setOpen(false)
      } else {
        toast.error(tr('We couldn’t find the TXT record yet. DNS changes can take a while; try again shortly.'))
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : tr('Could not verify domain'))
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="outline" size="sm" />}>{tr('Verify')}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{tr('Verify {domain}', { domain: domain.domain })}</DialogTitle>
          <DialogDescription>{tr('Create this TXT record at your DNS provider, then check it.')}</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <CopyValue label={tr('Type')} value={domain.record.type} />
          <CopyValue label={tr('Name')} value={domain.record.name} />
          <CopyValue label={tr('Value')} value={domain.record.value} />
        </div>
        <DialogFooter>
          <DialogClose render={<Button variant="ghost" />}>{tr('Close')}</DialogClose>
          <Button onClick={onVerify} disabled={verify.isPending}>
            {verify.isPending ? tr('Checking…') : tr('Check record')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function DeleteDomainButton({ domain }: { domain: Domain }) {
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const remove = useMutation(orpc.admin.domains.delete.mutationOptions())

  async function onDelete() {
    try {
      await remove.mutateAsync({ id: domain.id })
      await queryClient.invalidateQueries({ queryKey: orpc.admin.domains.key() })
      toast.success(tr('Domain removed'))
      setOpen(false)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : tr('Could not remove domain'))
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="ghost" size="sm" />}>{tr('Remove')}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{tr('Remove {domain}?', { domain: domain.domain })}</DialogTitle>
          <DialogDescription>
            {domain.verified
              ? tr(
                  'In multi-shop mode the storefront stops responding on this address right away. You can add it again later, but will need to verify it again.',
                )
              : tr('The pending verification is discarded.')}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose render={<Button variant="ghost" />}>{tr('Cancel')}</DialogClose>
          <Button variant="destructive" onClick={onDelete} disabled={remove.isPending}>
            {remove.isPending ? tr('Removing…') : tr('Remove domain')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
