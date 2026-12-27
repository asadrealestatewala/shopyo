import type { ReactNode } from 'react'
import { DirectionProvider } from '@base-ui/react/direction-provider'
import { addAdminTexts, adminDirection } from '@/lib/tr'
import { addServerErrors } from '@/lib/server-errors'
import ur from '@/lib/locales/ur.json'
import urErrors from '@/lib/locales/ur-errors.json'

// Loaded with the admin's pages only, so a customer's checkout never downloads the seller's texts
addAdminTexts('ur', ur)
addServerErrors('ur', urErrors)

/** Menus, tabs and sliders open and move the way the page is read */
export function AdminLanguageProvider({ children }: { children: ReactNode }) {
  return <DirectionProvider direction={adminDirection()}>{children}</DirectionProvider>
}
