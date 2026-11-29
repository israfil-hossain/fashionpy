const links = {
  brand: [
    {
      logo: "/f_logo.svg",
      tagline: "FashionPy — Bangladesh's Fashion Marketplace",
      badges: [
        { href: "https://apps.apple.com/app/id", label: "App Store" },
        { href: "https://play.google.com/store/apps", label: "Get it on" },
      ],
    },
  ],
  policies: [
    { label: "Return & Refund Policy", path: "/policies/return-refund" },
    { label: "Exchange Policy", path: "/policies/exchange" },
    { label: "Shipping & Delivery Policy", path: "/policies/shipping" },
    { label: "Cancellation Policy", path: "/policies/cancellation" },
    { label: "Privacy Policy", path: "/policies/privacy" },
    { label: "Terms & Conditions", path: "/policies/terms" },
  ],
  seller: [
    {
      label: "Become A Seller",
      path: `${process.env.NEXT_PUBLIC_VENDOR_URL || "http://localhost:7002"}/register`,
    },
    { label: "Seller Policy", path: "/policies/seller-policy" },
    { label: "Product Policy", path: "/policies/product-policy" },
    { label: "Pickup & Delivery Policy", path: "/policies/pickup-delivery" },
    { label: "Blog", path: "/blog" },
  ],
}

export default links