"use client"

import { AuthProvider, CartProvider, WishlistProvider } from "@/components/providers"
import { Cart } from "@/types/cart"
import type React from "react"

import { PropsWithChildren } from "react"

interface ProvidersProps extends PropsWithChildren {
  cartPromise: Promise<Cart | null>
}

export function Providers({ children, cartPromise }: ProvidersProps) {
  return (
    <AuthProvider>
      <CartProvider cartPromise={cartPromise}>
        <WishlistProvider>{children}</WishlistProvider>
      </CartProvider>
    </AuthProvider>
  )
}
