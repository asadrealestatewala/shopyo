// ✨ Generate for collections: description and search listing. "Use" puts the suggestion into the collection form
// as an unsaved change; nothing is saved until staff press Save.
import { AI_LENGTHS, AI_TONES, aiCapabilities } from '@shopnex/marketplace-sdk/ai'
import { AiDialog, options } from '@/components/admin/ai-dialog'
import { SelectField, TextareaField, useZodForm } from '@/components/admin/form'
import { tr } from '@/lib/tr'

const descriptionInput = aiCapabilities['collection.description'].input

export function GenerateCollectionDescription({
  collectionId,
  onUse,
}: {
  collectionId: string
  onUse: (descriptionHtml: string) => void
}) {
  const form = useZodForm(descriptionInput, { defaultValues: { tone: 'neutral', length: 'short', instructions: '' } })
  return (
    <AiDialog
      capability="collection.description"
      subject={{ collectionId }}
      title={tr('Generate a description')}
      description={tr("Written from the collection's title and the products in it.")}
      input={() => new Promise((resolve) => void form.handleSubmit(resolve, () => resolve(null))())}
      fields={
        <>
          <div className="grid grid-cols-2 gap-4">
            <SelectField control={form.control} name="tone" label={tr('Tone')} options={options(AI_TONES)} />
            <SelectField control={form.control} name="length" label={tr('Length')} options={options(AI_LENGTHS)} />
          </div>
          <TextareaField
            control={form.control}
            name="instructions"
            label={tr('Instructions')}
            description={tr('Optional, e.g. “mention free returns”')}
            rows={2}
          />
        </>
      }
      // Sanitized by Shopyo before it gets here
      preview={(output) => (
        <div
          className="[&_p]:my-2 [&_ul]:my-2 [&_ul]:list-disc [&_ul]:ps-6 [&_ol]:my-2 [&_ol]:list-decimal [&_ol]:ps-6 [&_strong]:font-semibold [&_em]:italic"
          dangerouslySetInnerHTML={{ __html: output.descriptionHtml }}
        />
      )}
      onUse={(output) => onUse(output.descriptionHtml)}
    />
  )
}

const seoInput = aiCapabilities['collection.seo'].input

export function GenerateCollectionSeo({
  collectionId,
  onUse,
}: {
  collectionId: string
  onUse: (seo: { title: string; description: string }) => void
}) {
  const form = useZodForm(seoInput, { defaultValues: { instructions: '' } })
  return (
    <AiDialog
      capability="collection.seo"
      subject={{ collectionId }}
      title={tr('Generate a search listing')}
      description={tr('A page title and meta description for search engines.')}
      input={() => new Promise((resolve) => void form.handleSubmit(resolve, () => resolve(null))())}
      fields={
        <TextareaField
          control={form.control}
          name="instructions"
          label={tr('Instructions')}
          description={tr('Optional, e.g. “target ‘linen summer dresses’”')}
          rows={2}
        />
      }
      preview={(output) => (
        <div className="space-y-1">
          <p className="font-medium text-primary">{output.title}</p>
          <p className="text-muted-foreground">{output.description}</p>
        </div>
      )}
      onUse={onUse}
    />
  )
}
