import { medusaIntegrationTestRunner } from "@medusajs/test-utils"
import { MedusaContainer } from "@medusajs/framework/types"
import {
  adminHeaders,
  createAdminUser,
  generatePublishableKey,
  generateStoreHeaders,
} from "../../../helpers/create-admin-user"

jest.setTimeout(240000)

medusaIntegrationTestRunner({
  testSuite: ({ getContainer, api, dbConnection }) => {
    describe("Store - Store settings (social links)", () => {
      let appContainer: MedusaContainer
      let storeHeaders: { headers: Record<string, string> }
      let storeId: string

      beforeAll(async () => {
        appContainer = getContainer()
        await createAdminUser(dbConnection, adminHeaders, appContainer)
        const apiKey = await generatePublishableKey(appContainer)
        storeHeaders = generateStoreHeaders({ publishableKey: apiKey })

        const stores = await api.get("/admin/stores", adminHeaders)
        storeId = stores.data.stores[0].id
      })

      it("returns the shipped social links before an admin saves any", async () => {
        const response = await api.get("/store/store-settings", storeHeaders)
        expect(response.status).toEqual(200)
        expect(response.data.social_links).toEqual(
          expect.arrayContaining([
            expect.objectContaining({ icon: "facebook", label: "Facebook" }),
          ])
        )
      })

      it("round-trips admin-managed links through store metadata", async () => {
        const links = [
          {
            id: "a",
            icon: "instagram",
            label: "Our Instagram",
            url: "https://instagram.com/fashionpy",
          },
          {
            id: "b",
            icon: "whatsapp",
            label: "Chat with us",
            url: "https://wa.me/8801805101868",
          },
        ]

        const update = await api.post(
          `/admin/stores/${storeId}`,
          { metadata: { social_links: links } },
          adminHeaders
        )
        expect(update.status).toEqual(200)

        const response = await api.get("/store/store-settings", storeHeaders)
        expect(response.data.social_links).toEqual(links)
      })

      it("lets an admin hide every social link", async () => {
        await api.post(
          `/admin/stores/${storeId}`,
          { metadata: { social_links: [] } },
          adminHeaders
        )
        const response = await api.get("/store/store-settings", storeHeaders)
        expect(response.data.social_links).toEqual([])
      })
    })
  },
})
