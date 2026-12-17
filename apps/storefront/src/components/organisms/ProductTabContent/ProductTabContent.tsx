import { ProductPageDetails } from '@/components/cells/ProductPageDetails/ProductPageDetails';
import { ProductAdditionalAttributes } from '@/components/cells/ProductAdditionalAttributes/ProductAdditionalAttributes';
import { ProductDeliveryPanel } from '@/components/cells/ProductDeliveryPanel/ProductDeliveryPanel';
import { ProductTabs } from '@/components/organisms/ProductTabs/ProductTabs';
import { SellerDTO } from '@mercurjs/types';
import { HttpTypes } from '@medusajs/types';
import { AdditionalAttributeProps } from '@/types/product';

/**
 * About / Delivery tab body for the PDP. Replaces the old stacked
 * accordion sections (description + attributes + shipping).
 */
export const ProductTabContent = ({
  product,
  seller,
  leadtimeDays,
}: {
  product: HttpTypes.StoreProduct & {
    attribute_values?: AdditionalAttributeProps[]
  }
  seller?: SellerDTO
  leadtimeDays?: number | null
}) => {
  const attributes = (product?.attribute_values || []).filter(
    attribute => !!attribute && attribute.id && attribute.value
  )

  const about = (
    <div
      className={
        attributes.length
          ? "grid gap-6 lg:grid-cols-[minmax(0,1fr)_280px]"
          : "grid gap-6"
      }
    >
      <ProductPageDetails details={product?.description || ""} />
      {attributes.length > 0 && (
        <div>
          <ProductAdditionalAttributes attributes={attributes} />
        </div>
      )}
    </div>
  )

  const delivery = (
    <ProductDeliveryPanel seller={seller} leadtimeDays={leadtimeDays} />
  )

  return <ProductTabs about={about} delivery={delivery} />
}
