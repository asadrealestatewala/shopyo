import { createContext, useContext, useEffect, useMemo, type ReactNode } from 'react'
import { languageDirection } from '@shopnex/storefront-sdk/i18n'
import { checkoutText, type CheckoutTexts, type Say } from './i18n'

const SayContext = createContext<{ language: string; say: Say }>({ language: 'en', say: checkoutText('en') })

/** The checkout's text in the page's language, for everything below */
export function SayProvider({
  language,
  texts,
  children,
}: {
  language: string
  /** The shop's own wording in this language */
  texts: CheckoutTexts
  children: ReactNode
}) {
  const value = useMemo(() => ({ language, say: checkoutText(language, texts) }), [language, texts])
  const direction = languageDirection(language)
  // Screen readers and the browser's translate offer follow the page's language
  useEffect(() => {
    document.documentElement.lang = language
    document.documentElement.dir = direction
  }, [language, direction])
  // The server renders <html lang="en">, so the page's own element carries both from the first paint
  return (
    <SayContext.Provider value={value}>
      <div lang={language} dir={direction} data-checkout className="contents">
        {children}
      </div>
    </SayContext.Provider>
  )
}

export const useSay = () => useContext(SayContext)
