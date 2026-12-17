'use client'

import { useMemo, useState } from 'react'

import { useElements, useStripe } from '@stripe/react-stripe-js'
import { useRouter } from 'next/navigation'

import { Button } from '@/components/atoms/Button/Button'
import { useLocale } from '@/components/providers/Locale/LocaleProvider'
import {
  BangladeshLocationSelects,
  type BangladeshLocationValues,
} from '@/components/molecules/BangladeshLocationSelects/BangladeshLocationSelects'
import { PromoCode } from '@/components/organisms/PromoCode/PromoCode'
import { StripeCardContainer } from '@/components/organisms/PaymentContainer/PaymentContainer'
import type { StoreCardShippingMethod } from '@/components/sections/CartShippingMethodsSection/CartShippingMethodsSection'
import { CartItems } from '@/components/sections/CartReview/CartItems'
import { PointsRedemption } from '@/components/sections/CartReview/PointsRedemption'
import {
  initiatePaymentSession,
  placeOrder,
  setAddresses,
  setShippingMethod,
} from '@/lib/data/cart'
import { listCartShippingMethods } from '@/lib/data/fulfillment'
import { isValidBangladeshPhone, normalizeBangladeshPhone } from '@/lib/helpers/bangladesh-phone'
import {
  fromLocationMetadata,
  splitFullName,
  toLocationMetadata,
  type BangladeshAddressMetadata,
} from '@/lib/helpers/checkout-address'
import { convertToLocale } from '@/lib/helpers/money'
import { isStripe, paymentInfoMap } from '@/lib/constants'
import { flashToast } from '@/lib/helpers/toast'
import { cn } from '@/lib/utils'

type PaymentMethod = { id: string }

type Props = {
  cart: any
  customer: any
  availableShippingMethods: StoreCardShippingMethod[] | null
  availablePaymentMethods: PaymentMethod[] | null
  availablePoints?: number
}

const parseMetadata = (value: unknown): BangladeshAddressMetadata => {
  if (!value) return { division: '', district: '', thana: '' }
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value) as Partial<BangladeshAddressMetadata>
      return {
        division: parsed.division ?? '',
        district: parsed.district ?? '',
        thana: parsed.thana ?? '',
      }
    } catch {
      return { division: '', district: '', thana: '' }
    }
  }
  const meta = value as Partial<BangladeshAddressMetadata>
  return {
    division: meta.division ?? '',
    district: meta.district ?? '',
    thana: meta.thana ?? '',
  }
}

const inputClass =
  'h-10 w-full rounded-md border border-gray-200 bg-white px-3 text-sm text-gray-900 placeholder:text-gray-400 focus:border-pink-500 focus:outline-none'
const requiredMark = <span className="text-red-500"> *</span>

const groupBySeller = (methods: StoreCardShippingMethod[] | null) => {
  const groups: Record<string, StoreCardShippingMethod[]> = {}
  for (const method of methods ?? []) {
    const key = method.seller_id ?? 'default'
    ;(groups[key] ??= []).push(method)
  }
  return groups
}

export const OnePageCheckout = ({
  cart,
  customer,
  availableShippingMethods,
  availablePaymentMethods,
  availablePoints = 0,
}: Props) => {
  const router = useRouter()
  const locale = useLocale()
  const address = cart?.shipping_address
  const initialLocation: BangladeshLocationValues = {
    division: address?.province ?? '',
    district: address?.city ?? '',
    upazila: fromLocationMetadata(parseMetadata(address?.metadata)).upazila,
  }

  const [fullName, setFullName] = useState(
    [address?.first_name, address?.last_name].filter(Boolean).join(' ')
  )
  const [phone, setPhone] = useState(address?.phone ?? '')
  const [location, setLocation] = useState<BangladeshLocationValues>(initialLocation)
  const [locationOpen, setLocationOpen] = useState(!initialLocation.upazila)
  const [addressLine, setAddressLine] = useState(address?.address_1 ?? '')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [shippingOpen, setShippingOpen] = useState(false)
  const [stripePhase, setStripePhase] = useState(false)
  const [cardComplete, setCardComplete] = useState(false)

  const paidByGiftcard =
    Boolean(cart?.gift_cards?.length) && (cart?.total ?? 0) === 0

  // COD is the BD default: listed first and preselected. Manual Payment is
  // the same flow, so it is hidden whenever COD exists. Any further
  // providers configured on the region appear below automatically.
  const orderedPaymentMethods = useMemo(() => {
    const methods = availablePaymentMethods ?? []
    const hasCod = methods.some(m => m.id === 'pp_cod')
    return [
      ...methods.filter(m => m.id === 'pp_cod'),
      ...methods.filter(m => m.id !== 'pp_cod' && !(hasCod && m.id === 'pp_system_default')),
    ]
  }, [availablePaymentMethods])

  const activeSession = cart?.payment_collection?.payment_sessions?.find(
    (s: any) => s.status === 'pending'
  )
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState(
    activeSession?.provider_id ?? orderedPaymentMethods[0]?.id ?? ''
  )

  const shippingGroups = useMemo(
    () => groupBySeller(availableShippingMethods),
    [availableShippingMethods]
  )
  const [selectedShipping, setSelectedShipping] = useState<Record<string, string>>(() => {
    const selected: Record<string, string> = {}
    for (const method of cart?.shipping_methods ?? []) {
      if (method.shipping_option_id) {
        for (const [sellerId, options] of Object.entries(shippingGroups)) {
          if (options.some(o => o.id === method.shipping_option_id)) {
            selected[sellerId] = method.shipping_option_id
          }
        }
      }
    }
    return selected
  })

  const currency = cart?.currency_code || 'bdt'
  const money = (amount: number) =>
    convertToLocale({ amount, currency_code: currency })

  const validate = (): string | null => {
    if (!fullName.trim()) return 'Please enter your full name.'
    if (!isValidBangladeshPhone(phone)) {
      return 'Please enter a valid mobile number (e.g. 01812345678).'
    }
    if (!location.division) return 'Please select your division.'
    if (!location.district) return 'Please select your district.'
    if (!location.upazila) return 'Please select your thana / upazila.'
    if (!addressLine.trim()) return 'Please enter your address.'
    if (!paidByGiftcard && !selectedPaymentMethod) {
      return 'Please choose a payment method.'
    }
    return null
  }

  const finishOrder = async () => {
    const result = await placeOrder()
    if (!result.ok) {
      setError(result.error?.message ?? 'Could not place your order. Please try again.')
      return
    }
    flashToast.success({
      title: 'Order placed',
      description: 'We received your order and will keep you posted.',
    })
    router.push(
      `/${locale}${
        result.isLoggedIn
          ? `/user/orders/${result.orderGroupId}`
          : `/order/${result.orderGroupId}/confirmed`
      }`
    )
  }

  const handlePlaceOrder = async () => {
    const validationError = validate()
    if (validationError) {
      setError(validationError)
      return
    }
    setError(null)
    setSubmitting(true)
    try {
      const { firstName, lastName } = splitFullName(fullName)
      const formData = new FormData()
      formData.set('shipping_address.first_name', firstName)
      formData.set('shipping_address.last_name', lastName)
      formData.set('shipping_address.address_1', addressLine.trim())
      formData.set('shipping_address.company', '')
      formData.set('shipping_address.postal_code', '')
      formData.set('shipping_address.city', location.district)
      formData.set('shipping_address.province', location.division)
      formData.set('shipping_address.country_code', 'bd')
      formData.set('shipping_address.phone', normalizeBangladeshPhone(phone) ?? phone)
      formData.set('email', cart?.email || customer?.email || '')
      formData.set(
        'shipping_address.metadata',
        JSON.stringify(toLocationMetadata(location))
      )

      const addressResult = await setAddresses('success', formData)
      if (addressResult !== 'success') {
        setError(addressResult || 'Could not save your address.')
        return
      }

      // Delivery: first option per seller (or the buyer's expandable-summary
      // choice), fetched fresh now that the district is on the cart.
      const freshMethods =
        (await listCartShippingMethods(cart.id, false)) ?? availableShippingMethods
      const freshGroups = groupBySeller(freshMethods)
      if (!Object.keys(freshGroups).length) {
        setError(
          'No delivery options for this address yet. Please check your division/district, or message us on WhatsApp.'
        )
        return
      }
      for (const [sellerId, options] of Object.entries(freshGroups)) {
        const optionId =
          options.find(o => o.id === selectedShipping[sellerId])?.id ?? options[0].id
        const res = await setShippingMethod({ cartId: cart.id, shippingMethodId: optionId })
        if (!res.ok) {
          setError(res.error?.message ?? 'Could not set the delivery method.')
          return
        }
      }
      router.refresh()

      if (!paidByGiftcard) {
        await initiatePaymentSession(cart, { provider_id: selectedPaymentMethod })
        if (isStripe(selectedPaymentMethod)) {
          // Card entry needs the Stripe wrapper the refreshed cart activates.
          setStripePhase(true)
          router.refresh()
          return
        }
      }

      await finishOrder()
    } catch (err: any) {
      if (err?.message !== 'NEXT_REDIRECT') {
        setError(err?.message ?? 'Could not place your order. Please try again.')
      }
    } finally {
      setSubmitting(false)
    }
  }

  const locationLabel = [location.division, location.district, location.upazila]
    .filter(Boolean)
    .join(' / ')

  return (
    <div className="grid items-start gap-4 lg:grid-cols-11">
      <div className="flex flex-col gap-4 lg:col-span-7" data-testid="checkout-steps-container">
        <section className="rounded-lg border bg-white p-4 sm:p-5" data-testid="checkout-form-card">
          <div className="flex flex-col gap-3">
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-gray-900">
                Full Name{requiredMark}
              </span>
              <input
                className={inputClass}
                name="full_name"
                autoComplete="name"
                placeholder="Enter your full name"
                value={fullName}
                required
                onChange={e => setFullName(e.target.value)}
                data-testid="checkout-full-name-input"
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-gray-900">
                Phone Number{requiredMark}
              </span>
              <input
                className={inputClass}
                name="phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                placeholder="Enter your phone number"
                value={phone}
                required
                onChange={e => setPhone(e.target.value)}
                data-testid="shipping-phone-input"
              />
            </label>

            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-gray-900">
                Division / District{requiredMark}
              </span>
              <button
                type="button"
                onClick={() => setLocationOpen(open => !open)}
                aria-expanded={locationOpen}
                className={cn(
                  inputClass,
                  'flex items-center justify-between text-left',
                  !locationLabel && 'text-gray-400'
                )}
                data-testid="checkout-location-button"
              >
                <span className="truncate">
                  {locationLabel || 'Select division / district / thana'}
                </span>
                <span aria-hidden className="shrink-0 text-gray-500">
                  {locationOpen ? '▾' : '›'}
                </span>
              </button>
              {locationOpen && (
                <div className="rounded-md border border-gray-200 p-3">
                  <BangladeshLocationSelects values={location} onChange={setLocation} />
                </div>
              )}
            </div>

            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-gray-900">
                Address{requiredMark}
              </span>
              <textarea
                className="w-full rounded-md border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 placeholder:text-gray-400 focus:border-pink-500 focus:outline-none"
                name="address"
                rows={2}
                autoComplete="street-address"
                placeholder="House, road, area…"
                value={addressLine}
                required
                onChange={e => setAddressLine(e.target.value)}
                data-testid="shipping-address-input"
              />
            </label>
          </div>

          {error && (
            <p
              className="mt-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-600"
              role="alert"
              data-testid="checkout-error"
            >
              {error}
            </p>
          )}
        </section>

        <section className="rounded-lg border bg-white p-4 sm:p-5" data-testid="checkout-items-card">
          <CartItems cart={cart} />
        </section>
      </div>

      <div className="flex flex-col gap-4 lg:col-span-4 lg:sticky lg:top-24" data-testid="checkout-review-container">
        <section className="rounded-lg border bg-white p-4 sm:p-5" data-testid="checkout-summary-card">
          <PromoCode cart={cart} defaultOpen />

          {customer && availablePoints >= 100 && (
            <div className="mt-4">
              <PointsRedemption
                cartId={cart.id}
                itemSubtotal={cart.item_subtotal || 0}
                availablePoints={availablePoints}
              />
            </div>
          )}

          {!paidByGiftcard && (
            <div className="mt-5">
              <h3 className="mb-3 text-sm font-semibold text-gray-900">
                Choose Payment Method
              </h3>
              {!orderedPaymentMethods.length ? (
                <p className="text-sm text-gray-500" data-testid="checkout-no-payment-methods">
                  No payment methods are configured for this region. Please contact support.
                </p>
              ) : (
                <div className="flex flex-col gap-2" role="radiogroup" aria-label="Payment method">
                  {orderedPaymentMethods.map(method => {
                    const selected = selectedPaymentMethod === method.id
                    return (
                      <label
                        key={method.id}
                        className={cn(
                          'flex cursor-pointer items-center gap-3 rounded-md border px-3 py-3 text-sm',
                          selected
                            ? 'border-pink-500 bg-pink-50/40 text-gray-900'
                            : 'border-gray-200 text-gray-700 hover:border-gray-300'
                        )}
                        data-testid={`payment-method-${method.id}`}
                      >
                        <input
                          type="radio"
                          name="payment_method"
                          className="accent-pink-600"
                          checked={selected}
                          onChange={() => {
                            setSelectedPaymentMethod(method.id)
                            setStripePhase(false)
                          }}
                        />
                        <span className="flex-1">
                          {paymentInfoMap[method.id]?.title || method.id}
                        </span>
                        {paymentInfoMap[method.id]?.icon}
                      </label>
                    )
                  })}
                </div>
              )}

              {stripePhase && isStripe(selectedPaymentMethod) && (
                <StripeCardContainer
                  paymentProviderId={selectedPaymentMethod}
                  selectedPaymentOptionId={selectedPaymentMethod}
                  paymentInfoMap={paymentInfoMap}
                  setCardBrand={() => undefined}
                  setError={message => setError(message)}
                  setCardComplete={setCardComplete}
                />
              )}
            </div>
          )}

          <div className="mt-5 border-t pt-4" data-testid="checkout-summary">
            <h3 className="mb-3 text-sm font-semibold text-gray-900">Summary</h3>
            <div className="flex flex-col gap-2 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-gray-600">Product Price</span>
                <span className="text-gray-900">{money(cart?.item_subtotal ?? 0)}</span>
              </div>
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setShippingOpen(open => !open)}
                  aria-expanded={shippingOpen}
                  className="flex items-center gap-1 text-gray-600"
                  data-testid="checkout-shipping-toggle"
                >
                  Shipping Fee
                  <span aria-hidden className="text-xs">{shippingOpen ? '▴' : '▾'}</span>
                </button>
                <span className="text-gray-900">{money(cart?.shipping_subtotal ?? 0)}</span>
              </div>
              {shippingOpen && (
                <div className="flex flex-col gap-2 rounded-md bg-gray-50 p-3 text-xs text-gray-600">
                  {Object.entries(shippingGroups).map(([sellerId, options]) => (
                    <div key={sellerId} className="flex items-center justify-between gap-2">
                      <span>{options[0]?.seller_name ?? 'Delivery'}</span>
                      {options.length > 1 ? (
                        <select
                          aria-label={`Delivery option for ${options[0]?.seller_name ?? 'seller'}`}
                          className="max-w-[180px] rounded border border-gray-200 bg-white px-2 py-1 text-xs"
                          value={selectedShipping[sellerId] ?? options[0].id}
                          onChange={e =>
                            setSelectedShipping(prev => ({ ...prev, [sellerId]: e.target.value }))
                          }
                          data-testid={`checkout-shipping-select-${sellerId}`}
                        >
                          {options.map(option => (
                            <option key={option.id} value={option.id}>
                              {option.name}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span>{options[0]?.name}</span>
                      )}
                    </div>
                  ))}
                  {!Object.keys(shippingGroups).length && (
                    <span>Delivery charge is calculated once your district is selected.</span>
                  )}
                </div>
              )}
              {!!cart?.discount_total && (
                <div className="flex items-center justify-between">
                  <span className="text-gray-600">Discount</span>
                  <span className="text-pink-600">−{money(cart.discount_total)}</span>
                </div>
              )}
              <div className="flex items-center justify-between border-t pt-3 text-base font-semibold">
                <span className="text-gray-900">Total Amount</span>
                <span className="text-gray-900">{money(cart?.total ?? 0)}</span>
              </div>
            </div>
          </div>

          {stripePhase && isStripe(selectedPaymentMethod) ? (
            <StripePlaceOrderButton cart={cart} disabled={!cardComplete} submitting={submitting} />
          ) : (
            <Button
              type="button"
              onClick={() => void handlePlaceOrder()}
              loading={submitting}
              disabled={submitting}
              className="mt-4 h-12 w-full rounded-md text-sm font-semibold uppercase tracking-wide"
              data-testid="submit-order-button"
            >
              {submitting ? 'Placing order…' : 'Place Order'}
            </Button>
          )}
        </section>
      </div>
    </div>
  )
}

const StripePlaceOrderButton = ({
  cart,
  disabled,
  submitting,
}: {
  cart: any
  disabled: boolean
  submitting: boolean
}) => {
  const stripe = useStripe()
  const elements = useElements()
  const router = useRouter()
  const locale = useLocale()
  const [placing, setPlacing] = useState(false)

  const handlePayment = async () => {
    const card = elements?.getElement('card')
    const session = cart?.payment_collection?.payment_sessions?.find(
      (s: any) => s.status === 'pending'
    )
    if (!stripe || !elements || !card || !session?.data?.client_secret) return
    setPlacing(true)
    try {
      const { error, paymentIntent } = await stripe.confirmCardPayment(
        session.data.client_secret,
        {
          payment_method: {
            card,
            billing_details: {
              name:
                `${cart.billing_address?.first_name ?? ''} ${cart.billing_address?.last_name ?? ''}`.trim(),
              address: {
                city: cart.billing_address?.city ?? undefined,
                country: cart.billing_address?.country_code ?? undefined,
                line1: cart.billing_address?.address_1 ?? undefined,
                line2: cart.billing_address?.address_2 ?? undefined,
                postal_code: cart.billing_address?.postal_code ?? undefined,
                state: cart.billing_address?.province ?? undefined,
              },
              email: cart.email,
              phone: cart.billing_address?.phone ?? undefined,
            },
          },
        }
      )
      if (error) throw error
      if (paymentIntent) {
        const result = await placeOrder()
        if (!result.ok) {
          throw new Error(
            result.error?.message ?? 'Could not place your order. Please try again.'
          )
        }
        flashToast.success({
          title: 'Order placed',
          description: 'We received your order and will keep you posted.',
        })
        router.push(
          `/${locale}${
            result.isLoggedIn
              ? `/user/orders/${result.orderGroupId}`
              : `/order/${result.orderGroupId}/confirmed`
          }`
        )
      }
    } catch (err: any) {
      if (err?.message !== 'NEXT_REDIRECT') {
        // Surfaced via console; the card container already shows Stripe errors.
        console.error('[checkout] stripe confirm failed:', err?.message)
      }
    } finally {
      setPlacing(false)
    }
  }

  return (
    <Button
      type="button"
      onClick={() => void handlePayment()}
      loading={placing || submitting}
      disabled={disabled || placing || submitting}
      className="mt-4 h-12 w-full rounded-md text-sm font-semibold uppercase tracking-wide"
      data-testid="submit-order-button"
    >
      {placing ? 'Placing order…' : 'Place Order'}
    </Button>
  )
}
