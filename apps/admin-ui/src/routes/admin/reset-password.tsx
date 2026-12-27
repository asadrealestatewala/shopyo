import { createFileRoute } from '@tanstack/react-router'
import { ShopnexBrand } from '@/components/admin/shopnex-logo'
import { ResetPasswordForm } from '@/screens/auth/reset-password-form'

// The link in the reset email ends here: ?token=… when it is good, ?error=INVALID_TOKEN when it is old or used
export const Route = createFileRoute('/admin/reset-password')({
  staticData: { standalone: true },
  validateSearch: (search: Record<string, unknown>): { token?: string } => ({
    token: typeof search.token === 'string' ? search.token : undefined,
  }),
  component: ResetPasswordPage,
})

function ResetPasswordPage() {
  const { token } = Route.useSearch()
  return (
    <div className="flex min-h-svh w-full items-center justify-center p-6 md:p-10">
      <div className="w-full max-w-md">
        <ShopnexBrand />
        <ResetPasswordForm token={token} />
      </div>
    </div>
  )
}
