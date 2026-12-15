import { HttpTypes } from "@medusajs/types"
import { Container } from "@medusajs/ui"
import { mapKeys } from "lodash"
import React, { useEffect, useMemo, useState } from "react"
import { Input } from '@/components/atoms/Input/Input';
import AddressSelect from "@/components/cells/AddressSelect/AddressSelect"
import CountrySelect from "@/components/cells/CountrySelect/CountrySelect"
import { usePathname } from "next/navigation"
import { BangladeshLocationSelects, type BangladeshLocationValues } from "@/components/molecules/BangladeshLocationSelects/BangladeshLocationSelects"
import { fromLocationMetadata, toLocationMetadata } from "@/lib/helpers/checkout-address"

const ShippingAddress = ({
  customer,
  cart,
  checked,
  onChange,
}: {
  customer: HttpTypes.StoreCustomer | null
  cart: HttpTypes.StoreCart | null
  checked: boolean
  onChange: () => void
}) => {
  const pathname = usePathname()

  const locale = pathname.split("/")[1]
  const [formData, setFormData] = useState<Record<string, any>>({
    "shipping_address.first_name": cart?.shipping_address?.first_name || "",
    "shipping_address.last_name": cart?.shipping_address?.last_name || "",
    "shipping_address.address_1": cart?.shipping_address?.address_1 || "",
    "shipping_address.company": cart?.shipping_address?.company || "",
    "shipping_address.postal_code": cart?.shipping_address?.postal_code || "",
    "shipping_address.city": cart?.shipping_address?.city || "",
    "shipping_address.country_code":
      cart?.shipping_address?.country_code || "bd",
    "shipping_address.province": cart?.shipping_address?.province || "",
    "shipping_address.phone": cart?.shipping_address?.phone || "",
    email: cart?.email || "",
  })

  const addressesInRegion = useMemo(
    () =>
      customer?.addresses.filter(
        (a) => a.country_code && a.country_code === locale
      ),
    [customer?.addresses]
  )

  // Create a stable reference that only changes when address data actually changes
  const addressSnapshot = useMemo(
    () =>
      JSON.stringify({
        shipping_address: cart?.shipping_address,
        email: cart?.email || customer?.email,
      }),
    [
      cart?.shipping_address?.first_name,
      cart?.shipping_address?.last_name,
      cart?.shipping_address?.address_1,
      cart?.shipping_address?.company,
      cart?.shipping_address?.postal_code,
      cart?.shipping_address?.city,
      cart?.shipping_address?.country_code,
      cart?.shipping_address?.province,
      cart?.shipping_address?.phone,
      cart?.email,
      customer?.email,
    ]
  )

  const locationValues = useMemo<BangladeshLocationValues>(() => {
    let metadata: { division?: string; district?: string; thana?: string } = {}
    try {
      metadata = JSON.parse(formData["shipping_address.metadata"] || "{}")
    } catch {
      metadata = {}
    }

    return {
      division: formData["shipping_address.province"] || "",
      district: formData["shipping_address.city"] || "",
      upazila: fromLocationMetadata({
        division: metadata.division || "",
        district: metadata.district || "",
        thana: metadata.thana || "",
      }).upazila,
    }
  }, [
    formData["shipping_address.province"],
    formData["shipping_address.city"],
    formData["shipping_address.metadata"],
  ])

  const handleLocationChange = (values: BangladeshLocationValues) => {
    setFormData((prevState: Record<string, any>) => ({
      ...prevState,
      "shipping_address.province": values.division,
      "shipping_address.city": values.district,
      "shipping_address.metadata": JSON.stringify(toLocationMetadata(values)),
    }))
  }

  const setFormAddress = (
    address?: HttpTypes.StoreCartAddress,
    email?: string
  ) => {
    const metadata = (address?.metadata ?? {}) as { thana?: string }

    address &&
      setFormData((prevState: Record<string, any>) => ({
        ...prevState,
        "shipping_address.first_name": address?.first_name || "",
        "shipping_address.last_name": address?.last_name || "",
        "shipping_address.address_1": address?.address_1 || "",
        "shipping_address.company": address?.company || "",
        "shipping_address.postal_code": address?.postal_code || "",
        "shipping_address.city": address?.city || "",
        "shipping_address.country_code": address?.country_code || "bd",
        "shipping_address.province": address?.province || "",
        "shipping_address.metadata": JSON.stringify(
          toLocationMetadata({
            division: address?.province || "",
            district: address?.city || "",
            upazila: metadata.thana || "",
          })
        ),
        "shipping_address.phone": address?.phone || "",
      }))

    email &&
      setFormData((prevState: Record<string, any>) => ({
        ...prevState,
        email: email,
      }))
  }

  useEffect(() => {
    if (cart?.shipping_address) {
      setFormAddress(cart.shipping_address, cart.email)
    }

    if (cart && !cart.email && customer?.email) {
      setFormAddress(undefined, customer.email)
    }
  }, [addressSnapshot])

  const handleChange = (
    e: React.ChangeEvent<
      HTMLInputElement | HTMLInputElement | HTMLSelectElement
    >
  ) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value,
    })
  }

  return (
    <>
      {customer && (addressesInRegion?.length || 0) > 0 && (
        <Container className="mb-6 flex flex-col gap-y-4 p-0">
          <p className="text-small-regular">
            {`Hi ${customer.first_name}, do you want to use one of your saved addresses?`}
          </p>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-x-4">
            <AddressSelect
              addresses={addressesInRegion || []}
              addressInput={
                mapKeys(formData, (_, key) =>
                  key.replace("shipping_address.", "")
                ) as HttpTypes.StoreCartAddress
              }
              onSelect={setFormAddress}
            />
          </div>
        </Container>
      )}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Input
          label="First name"
          name="shipping_address.first_name"
          autoComplete="given-name"
          value={formData["shipping_address.first_name"]}
          onChange={handleChange}
          required
          data-testid="shipping-first-name-input"
        />
        <Input
          label="Last name"
          name="shipping_address.last_name"
          autoComplete="family-name"
          value={formData["shipping_address.last_name"]}
          onChange={handleChange}
          required
          data-testid="shipping-last-name-input"
        />
        <Input
          label="Address"
          name="shipping_address.address_1"
          autoComplete="address-line1"
          value={formData["shipping_address.address_1"]}
          onChange={handleChange}
          required
          data-testid="shipping-address-input"
        />
        <Input
          label="Company"
          name="shipping_address.company"
          value={formData["shipping_address.company"]}
          onChange={handleChange}
          autoComplete="organization"
          data-testid="shipping-company-input"
        />
        <Input
          label="Postal code (optional)"
          name="shipping_address.postal_code"
          autoComplete="postal-code"
          value={formData["shipping_address.postal_code"]}
          onChange={handleChange}
          data-testid="shipping-postal-code-input"
        />
        <CountrySelect
          name="shipping_address.country_code"
          autoComplete="country"
          region={cart?.region}
          value={formData["shipping_address.country_code"]}
          onChange={handleChange}
          required
          data-testid="shipping-country-select"
        />
        <BangladeshLocationSelects
          values={locationValues}
          onChange={handleLocationChange}
        />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 my-4">
        <Input
          label="Phone"
          name="shipping_address.phone"
          type="tel"
          inputMode="tel"
          placeholder="01XXXXXXXXX"
          title="Enter a valid mobile number, e.g. 01812345678"
          autoComplete="tel"
          value={formData["shipping_address.phone"]}
          onChange={handleChange}
          required
          pattern={
            (formData["shipping_address.country_code"] || "bd") === "bd"
              ? "(\\+880|880|0)1[3-9][0-9]{8}"
              : undefined
          }
          data-testid="shipping-phone-input"
        />
        <Input
          label="Email (optional)"
          name="email"
          type="email"
          title="Enter a valid email address."
          autoComplete="email"
          value={formData.email}
          onChange={handleChange}
          data-testid="shipping-email-input"
        />
      </div>
      <p className="label-sm text-secondary -mt-2 mb-4">
        We use your phone number for delivery and order confirmation.
      </p>
      {customer && (
        <div className="my-4 flex flex-wrap items-center gap-4 rounded-sm border p-4">
          <label className="flex items-center gap-2 label-md">
            <input
              type="checkbox"
              name="save_address"
              data-testid="shipping-save-address"
            />
            Save this address for next time
          </label>
          <label className="flex items-center gap-2 label-md">
            Label
            <select
              name="address_name"
              className="label-sm h-9 rounded-sm border border-primary bg-component px-2"
              defaultValue="Home"
              data-testid="shipping-address-label"
            >
              <option value="Home">Home</option>
              <option value="Office">Office</option>
              <option value="Other">Other</option>
            </select>
          </label>
        </div>
      )}
    </>
  )
}

export default ShippingAddress
