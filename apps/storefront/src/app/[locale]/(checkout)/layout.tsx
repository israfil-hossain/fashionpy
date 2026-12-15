import LocalizedClientLink from "@/components/molecules/LocalizedLink/LocalizedLink"

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <>
      <header>
        <div className="relative w-full px-4 py-3 lg:px-8">
          <div className="flex items-center gap-2">
            <LocalizedClientLink
              href="/cart"
              aria-label="Back to cart"
              className="flex h-8 w-8 items-center justify-center text-lg text-gray-900"
            >
              ‹
            </LocalizedClientLink>
            <h1 className="text-lg font-semibold text-gray-900">Checkout</h1>
          </div>
        </div>
      </header>
      {children}
    </>
  )
}
