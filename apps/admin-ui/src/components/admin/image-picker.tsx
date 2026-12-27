// One place to choose an image: the shop's uploads (click one to use it), an Add image tile to upload, a drop zone over
// the whole dialog, and a row to paste an image URL. Fields that hold one image open it; `onPick` gets the URL to store.
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { PlusIcon } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { isShowableImage, thumbnailUrl } from '@/lib/image-url'
import { client, orpc } from '@/lib/orpc'
import { cn } from '@/lib/utils'
import { tr } from '@/lib/tr'

const PAGE = 24
export const IMAGE_ACCEPT = 'image/jpeg,image/png,image/gif,image/webp,image/avif'

export type PickedImage = { url: string; alt: string | null }

/** Uploads one image to the library and answers where it is now (null after an error, which is shown) */
export function useImageUpload() {
  const queryClient = useQueryClient()
  const [uploading, setUploading] = useState(false)
  const upload = async (file: File | undefined): Promise<PickedImage | null> => {
    if (!file) return null
    setUploading(true)
    try {
      const saved = await client.admin.files.upload({ file })
      void queryClient.invalidateQueries({ queryKey: orpc.admin.files.list.key() })
      return { url: saved.url, alt: saved.alt }
    } catch (error) {
      toast.error(`${file.name}: ${error instanceof Error ? error.message : tr('Upload failed')}`)
      return null
    } finally {
      setUploading(false)
    }
  }
  return { upload, uploading }
}

export function ImagePickerDialog({
  open,
  onOpenChange,
  onPick,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onPick: (image: PickedImage) => void
}) {
  const [page, setPage] = useState(0)
  const [url, setUrl] = useState('')
  const [dragging, setDragging] = useState(false)
  const { upload, uploading } = useImageUpload()
  const { data, error, isPending } = useQuery({
    ...orpc.admin.files.list.queryOptions({ input: { limit: PAGE, offset: page * PAGE } }),
    enabled: open,
  })
  const pages = data ? Math.max(1, Math.ceil(data.total / PAGE)) : 1
  const typed = url.trim()
  const usable = isShowableImage(typed)

  const choose = (image: PickedImage) => {
    onPick(image)
    onOpenChange(false)
  }
  const uploadAndChoose = async (file: File | undefined) => {
    const saved = await upload(file)
    if (saved) choose(saved)
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next)
        if (!next) setUrl('')
      }}
    >
      <DialogContent
        className="sm:max-w-3xl"
        onDragOver={(e) => {
          e.preventDefault()
          setDragging(true)
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false)
        }}
        onDrop={(e) => {
          e.preventDefault()
          setDragging(false)
          void uploadAndChoose(e.dataTransfer.files[0])
        }}
      >
        <DialogHeader>
          <DialogTitle>{tr('Choose an image')}</DialogTitle>
          <DialogDescription>{tr('Click one of your images, add a new one, or paste an image URL.')}</DialogDescription>
        </DialogHeader>

        <form
          className="flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            if (usable) choose({ url: typed, alt: null })
          }}
        >
          <Input
            value={url}
            placeholder={tr('Or paste an image URL: https://…')}
            aria-label={tr('Image URL')}
            onChange={(e) => setUrl(e.target.value)}
          />
          <Button type="submit" size="sm" disabled={!usable}>
            {tr('Use URL')}
          </Button>
        </form>

        {error ? (
          <p className="text-sm text-destructive">{error.message}</p>
        ) : (
          <div className="relative">
            {dragging && (
              <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center rounded-md border-2 border-dashed border-primary bg-popover/90 text-base font-medium">
                {tr('Drop to upload')}
              </div>
            )}
            <div className="grid max-h-[55vh] grid-cols-3 gap-2 overflow-y-auto sm:grid-cols-5">
              <label
                className={cn(
                  'flex aspect-square cursor-pointer flex-col items-center justify-center gap-1 rounded-md border border-dashed text-xs text-muted-foreground hover:border-primary hover:text-foreground',
                  uploading && 'pointer-events-none opacity-60',
                )}
              >
                <PlusIcon className="size-5" />
                {uploading ? tr('Uploading…') : tr('Add image')}
                {!uploading && <span className="px-1 text-center text-[11px] opacity-70">{tr('or drop a file')}</span>}
                <input
                  type="file"
                  accept={IMAGE_ACCEPT}
                  hidden
                  onChange={(e) => {
                    void uploadAndChoose(e.target.files?.[0])
                    e.target.value = ''
                  }}
                />
              </label>
              {isPending
                ? Array.from({ length: 7 }, (_, i) => <Skeleton key={i} className="aspect-square" />)
                : data.items.map((file) => (
                    <button
                      key={file.id}
                      type="button"
                      title={file.filename}
                      className="aspect-square overflow-hidden rounded-md border bg-muted outline-none hover:ring-2 hover:ring-primary focus-visible:ring-2 focus-visible:ring-primary"
                      onClick={() => choose({ url: file.url, alt: file.alt })}
                    >
                      <img
                        src={thumbnailUrl(file)}
                        alt={file.alt ?? file.filename}
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                    </button>
                  ))}
            </div>
          </div>
        )}
        {data && data.items.length === 0 && (
          <p className="text-center text-sm text-muted-foreground">{tr('No images yet: add the first one above.')}</p>
        )}
        {pages > 1 && (
          <div className="flex items-center justify-between text-sm text-muted-foreground">
            <Button type="button" variant="outline" size="sm" disabled={page === 0} onClick={() => setPage(page - 1)}>
              {tr('Previous')}
            </Button>
            <span>{tr('Page {page} of {pages}', { page: page + 1, pages })}</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={page + 1 >= pages}
              onClick={() => setPage(page + 1)}
            >
              {tr('Next')}
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
