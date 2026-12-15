import { Suspense } from "react"
import { RouteFallback } from "@/components/molecules/RouteFallback/RouteFallback"
import { RegisterForm } from '@/components/molecules/RegisterForm/RegisterForm';
import { retrieveCustomer } from "@/lib/data/customer"
import type { Metadata } from "next"
import { redirect } from "next/navigation"

export const metadata: Metadata = {
  title: "Register",
  robots: { index: false, follow: false },
}

export default function RegisterPage(props: {
  searchParams: Promise<{ redirect?: string }>
}) {
  return (
    <Suspense fallback={<RouteFallback />}>
      <RegisterPageContent {...props} />
    </Suspense>
  )
}

async function RegisterPageContent(props: {
  searchParams: Promise<{ redirect?: string }>
}) {
  const user = await retrieveCustomer()

  if (user) {
    const { redirect: returnTo } = await props.searchParams
    const safeReturnTo =
      returnTo && returnTo.startsWith("/") && !returnTo.startsWith("//")
        ? returnTo
        : "/user"
    redirect(safeReturnTo)
  }

  return <RegisterForm />
}

