import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useRouter } from '@tanstack/react-router'
import { useState, type ReactNode } from 'react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { clearAdminContext } from '@/lib/admin-context'
import { formatDate } from '@/lib/format'
import { ShopPlanActions, planText } from './shop-plan-actions'
import { client, orpc, type Outputs } from '@/lib/orpc'

type PlatformShop = Outputs['admin']['platform']['shops']['items'][number]
type Status = PlatformShop['status']
type Step = 'look' | 'pause' | 'close' | 'reopen' | 'delete'

export function ShopStatusBadge({ status }: { status: Status }) {
  if (status === 'closed') return <Badge variant="destructive">Closed</Badge>
  if (status === 'unpaid') return <Badge className="bg-loss/10 text-loss">Not paid</Badge>
  if (status === 'paused') return <Badge className="bg-marigold/30 text-foreground">Paused</Badge>
  return <Badge className="bg-growth/12 text-growth">Open</Badge>
}

const HEADINGS: Record<Exclude<Step, 'look'>, (name: string) => string> = {
  pause: (name) => `Pause ${name}?`,
  close: (name) => `Close ${name}?`,
  reopen: (name) => `Reopen ${name}?`,
  delete: (name) => `Delete ${name} forever?`,
}

/** One shop on the Platform page: pause, reopen, close and, once it has been closed long enough, delete it */
export function ManageShopDialog({ shop, onClose }: { shop: PlatformShop; onClose: () => void }) {
  const queryClient = useQueryClient()
  const router = useRouter()
  const [step, setStep] = useState<Step>('look')
  const [note, setNote] = useState(shop.statusNote ?? '')
  const [typed, setTyped] = useState('')
  const canDelete = shop.deletableAt !== null && new Date(shop.deletableAt) <= new Date()

  const run = useMutation({
    mutationFn: async (action: Exclude<Step, 'look'>) => {
      const platform = client.admin.platform
      const input = { id: shop.id, note: note.trim() || undefined }
      if (action === 'pause') await platform.pauseShop(input)
      else if (action === 'close') await platform.closeShop(input)
      else if (action === 'reopen') await platform.reopenShop({ id: shop.id })
      else await platform.deleteShop({ id: shop.id, name: typed })
      return action
    },
    onSuccess: async (action) => {
      const done = { pause: 'is paused', close: 'is closed', reopen: 'is open again', delete: 'was deleted' }[action]
      toast.success(`${shop.name} ${done}`)
      onClose()
      await queryClient.invalidateQueries({ queryKey: orpc.admin.platform.key() })
      await queryClient.invalidateQueries({ queryKey: ['switchable-shops'] })
      // It may be the shop this admin is showing
      clearAdminContext(router)
      await router.invalidate()
    },
    onError: (error) => toast.error(error.message),
  })

  const confirm = (action: Exclude<Step, 'look'>, label: string, disabled = false) => (
    <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
      <Button variant="outline" className="h-11 px-4" onClick={() => setStep('look')}>
        Go back
      </Button>
      <Button
        variant={action === 'close' || action === 'delete' ? 'destructive' : 'default'}
        className="h-11 px-4"
        disabled={disabled || run.isPending}
        onClick={() => run.mutate(action)}
      >
        {label}
      </Button>
    </div>
  )

  const message = (
    <div className="grid gap-2">
      <Label htmlFor="status-note">Message to the seller (optional)</Label>
      <Textarea id="status-note" value={note} maxLength={500} rows={3} onChange={(e) => setNote(e.target.value)} />
      <p className="text-muted-foreground">
        They see it in their admin. No email is sent, so write to them yourself if it is urgent.
      </p>
    </div>
  )

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="pe-8 leading-snug break-words">
            {step === 'look' ? shop.name : HEADINGS[step](shop.name)}
          </DialogTitle>
          <DialogDescription render={<div />}>
            {step === 'look' && <ShopStatusBadge status={shop.status} />}
            {step === 'pause' &&
              'Customers can’t open the shop or place new orders. The seller can still sign in and finish the orders they have.'}
            {step === 'close' &&
              'The shop goes offline at once and the seller is locked out of its admin. Its products and orders stay for 30 days, and you can reopen it. After that, a delete button appears here.'}
            {step === 'reopen' && 'Customers can order again, and the seller gets back in. The message is removed.'}
            {step === 'delete' &&
              'Its products, orders, customers and pictures are removed for good. This can’t be undone. Its address becomes free for another seller. People’s logins stay.'}
          </DialogDescription>
        </DialogHeader>

        {step === 'look' && (
          <>
            <dl className="grid gap-2">
              <Fact label="Address">
                <a href={shop.url ?? undefined} target="_blank" rel="noopener" className="underline">
                  {shop.url?.replace(/^https?:\/\//, '') ?? shop.slug}
                </a>
              </Fact>
              <Fact label="Owner">{shop.ownerEmail ?? 'No owner'}</Fact>
              <Fact label="Orders">{shop.orders}</Fact>
              <Fact label="Started">{formatDate(shop.createdAt, 'en')}</Fact>
              {shop.plan && <Fact label="Plan">{planText(shop.plan)}</Fact>}
              {shop.pausedAt && !shop.closedAt && <Fact label="Paused">{formatDate(shop.pausedAt, 'en')}</Fact>}
              {shop.closedAt && <Fact label="Closed">{formatDate(shop.closedAt, 'en')}</Fact>}
              {shop.statusNote && <Fact label="Your message">{shop.statusNote}</Fact>}
            </dl>
            {shop.plan && shop.status !== 'closed' && <ShopPlanActions shop={shop} plan={shop.plan} onDone={onClose} />}
            <div className="grid gap-2">
              {(shop.status === 'paused' || shop.status === 'closed') && (
                <Button className="h-11" onClick={() => setStep('reopen')}>
                  Reopen shop
                </Button>
              )}
              {shop.status !== 'closed' && (
                <Button variant="outline" className="h-11" onClick={() => setStep('pause')}>
                  {shop.status === 'paused' ? 'Change the message' : 'Pause shop'}
                </Button>
              )}
              {shop.status !== 'closed' && (
                <Button variant="destructive" className="h-11" onClick={() => setStep('close')}>
                  Close shop
                </Button>
              )}
              {canDelete && (
                <Button variant="destructive" className="h-11" onClick={() => setStep('delete')}>
                  Delete shop forever
                </Button>
              )}
              {shop.deletableAt && !canDelete && (
                <p className="text-muted-foreground">You can delete it from {formatDate(shop.deletableAt, 'en')}.</p>
              )}
            </div>
          </>
        )}
        {step === 'pause' && (
          <>
            {message}
            {confirm('pause', shop.status === 'paused' ? 'Save message' : 'Pause shop')}
          </>
        )}
        {step === 'close' && (
          <>
            {message}
            {confirm('close', 'Close shop')}
          </>
        )}
        {step === 'reopen' && confirm('reopen', 'Reopen shop')}
        {step === 'delete' && (
          <>
            <div className="grid gap-2">
              <Label htmlFor="typed-name">Type the shop’s name to confirm: {shop.name}</Label>
              <Input
                id="typed-name"
                className="h-11"
                value={typed}
                autoComplete="off"
                onChange={(e) => setTyped(e.target.value)}
              />
            </div>
            {confirm('delete', 'Delete forever', typed.trim() !== shop.name.trim())}
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-end break-words whitespace-pre-line">{children}</dd>
    </div>
  )
}
