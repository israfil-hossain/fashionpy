import { ReactNode, Children } from "react"
import { useLoaderData } from "react-router-dom"

import { WidgetZone } from "@mercurjs/dashboard-shared"
import { SingleColumnPageSkeleton } from "../../../components/common/skeleton"
import { SingleColumnPage } from "../../../components/layout/pages"
import { useStore } from "../../../hooks/api/store"
import { MarketplaceAnnouncementSection } from "./components/marketplace-announcement-section"
import { MarketplaceCurrencySection } from "./components/marketplace-currency-section"
import { MarketplaceGeneralSection } from "./components/marketplace-general-section"
import { MarketplaceHomeLayoutSection } from "./components/marketplace-home-layout-section"
import { MarketplaceSocialLinksSection } from "./components/marketplace-social-links-section"
import { storeLoader } from "./loader"

const Root = ({ children }: { children?: ReactNode }) => {
  const initialData = useLoaderData() as Awaited<ReturnType<typeof storeLoader>>

  const { store, isPending, isError, error } = useStore(undefined, {
    initialData,
  })

  if (isPending || !store) {
    return <SingleColumnPageSkeleton sections={2} showJSON showMetadata />
  }

  if (isError) {
    throw error
  }

  return Children.count(children) > 0 ? (
    <SingleColumnPage data={store} hasOutlet showMetadata showJSON>
      {children}
    </SingleColumnPage>
  ) : (
    <SingleColumnPage data={store} hasOutlet showMetadata showJSON>
      <WidgetZone id="marketplace.detail.main" data={store}>
        <MarketplaceGeneralSection store={store} />
        <MarketplaceAnnouncementSection store={store} />
        <MarketplaceHomeLayoutSection store={store} />
        <MarketplaceSocialLinksSection store={store} />
        <MarketplaceCurrencySection store={store} />
      </WidgetZone>
    </SingleColumnPage>
  )
}

export const MarketplaceDetailPage = Object.assign(Root, {
  GeneralSection: MarketplaceGeneralSection,
  AnnouncementSection: MarketplaceAnnouncementSection,
  HomeLayoutSection: MarketplaceHomeLayoutSection,
  SocialLinksSection: MarketplaceSocialLinksSection,
  CurrencySection: MarketplaceCurrencySection,
})
