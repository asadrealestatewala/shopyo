import { Button } from '@/components/ui/button'
import { ADMIN_LANGUAGES, adminLanguage, setAdminLanguage } from '@/lib/tr'

/** One tap to the other language, on the pages without the sidebar (log in, open a shop…), whose user menu has the choice */
export function LanguageSwitch() {
  const other = ADMIN_LANGUAGES.find((l) => l.code !== adminLanguage())!
  return (
    <Button
      variant="ghost"
      className="absolute end-2 top-2 z-10 min-h-11 min-w-11"
      onClick={() => setAdminLanguage(other.code)}
    >
      <span lang={other.code}>{other.name}</span>
    </Button>
  )
}
