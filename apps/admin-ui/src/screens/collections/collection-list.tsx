import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { PlusIcon, LayersIcon } from 'lucide-react'
import { publishedOn } from '@/components/admin/channel-picker'
import { DataTable, columnHelper } from '@/components/admin/data-table'
import { EmptyState } from '@/components/admin/empty-state'
import { PageHeader } from '@/components/admin/page-header'
import { Button } from '@/components/ui/button'
import { client, orpc, type Outputs } from '@/lib/orpc'
import { tr } from '@/lib/tr'

type Collection = Outputs['admin']['collections']['list'][number]

export function CollectionList() {
  const { data, error, isPending } = useQuery(orpc.admin.collections.list.queryOptions({ input: { limit: 100 } }))

  const channels = useQuery(orpc.admin.channels.list.queryOptions())
  const col = columnHelper<Collection>()
  const columns = [
    col.accessor('title', {
      header: tr('Title'),
      cell: ({ row: { original: c } }) => (
        <span className="flex items-center gap-2">
          <span className="font-medium">{c.title}</span>
          <span dir="ltr" className="font-mono text-xs text-muted-foreground">
            /{c.slug}
          </span>
        </span>
      ),
    }),
    col.display({
      id: 'channels',
      header: tr('Sales channels'),
      cell: ({ row: { original: c } }) =>
        publishedOn(c.publications, channels.data) ?? (
          <span className="text-muted-foreground">{tr('Not published')}</span>
        ),
    }),
    col.accessor('productCount', {
      header: tr('Products'),
      cell: ({ row: { original: c } }) => c.productCount,
      meta: { className: 'text-end tabular-nums' },
    }),
  ]

  const createButton = (
    <Button render={<Link to="/admin/collections/new" />}>
      <PlusIcon />
      {tr('Create collection')}
    </Button>
  )

  return (
    <div className="space-y-4">
      <PageHeader title={tr('Collections')} actions={createButton} />
      <DataTable
        countKey="collections"
        columns={columns}
        data={data}
        getRowId={(c) => c.id}
        rowLink={(c) => ({ to: '/admin/collections/$id', params: { id: c.id } })}
        isPending={isPending}
        error={error}
        blank={
          <EmptyState icon={LayersIcon} title={tr('Group your products into collections')} action={createButton}>
            {tr('Collections organize your products in your store and navigation.')}
          </EmptyState>
        }
        bulkDelete={{
          entity: 'collection',
          remove: (ids) => client.admin.collections.deleteMany({ ids }),
          invalidate: orpc.admin.collections.key(),
        }}
      />
    </div>
  )
}
