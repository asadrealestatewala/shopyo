import { useState } from 'react'
import { Trash2Icon } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { tr } from '@/lib/tr'

export function DeleteSelectedButton({
  ids,
  entity,
  remove,
  onDeleted,
}: {
  ids: string[]
  entity: string
  remove: (ids: string[]) => Promise<unknown>
  onDeleted: () => void | Promise<void>
}) {
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState(false)
  async function deleteRows() {
    setBusy(true)
    try {
      for (let start = 0; start < ids.length; start += 100) await remove(ids.slice(start, start + 100))
      toast.success(tr('Deleted {count} {entity}', { count: ids.length, entity }))
      await onDeleted()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : tr('Could not delete selected {entity}.', { entity }))
    } finally {
      setBusy(false)
      setOpen(false)
    }
  }
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!busy) setOpen(next)
      }}
    >
      <DialogTrigger render={<Button size="sm" variant="destructive" disabled={ids.length === 0} />}>
        <Trash2Icon />
        {tr('Delete selected')}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{tr('Delete {count} {entity}?', { count: ids.length, entity })}</DialogTitle>
          <DialogDescription>
            {tr('This permanently deletes the selected {entity}. This cannot be undone.', { entity })}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" disabled={busy} onClick={() => setOpen(false)}>
            {tr('Cancel')}
          </Button>
          <Button variant="destructive" disabled={busy} onClick={() => void deleteRows()}>
            {busy ? tr('Deleting…') : tr('Delete {count}', { count: ids.length })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
