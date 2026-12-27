import { createFileRoute } from '@tanstack/react-router'
import { ShopnexBrand } from '@/components/admin/shopnex-logo'
import { ForgotPasswordForm } from '@/screens/auth/forgot-password-form'

export const Route = createFileRoute('/admin/forgot-password')({
  staticData: { standalone: true },
  component: () => (
    <div className="flex min-h-svh w-full items-center justify-center p-6 md:p-10">
      <div className="w-full max-w-md">
        <ShopnexBrand />
        <ForgotPasswordForm />
      </div>
    </div>
  ),
})
