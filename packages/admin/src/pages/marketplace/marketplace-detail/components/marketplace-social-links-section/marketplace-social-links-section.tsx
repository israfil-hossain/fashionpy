import { zodResolver } from "@hookform/resolvers/zod"
import { Trash } from "@medusajs/icons"
import {
  Button,
  Container,
  Heading,
  IconButton,
  Input,
  Select,
  Text,
  toast,
} from "@medusajs/ui"
import { useFieldArray, useForm } from "react-hook-form"
import { z } from "zod"

import type { HttpTypes } from "@medusajs/types"
import { usePermissionGate } from "@mercurjs/dashboard-shared"
import {
  normalizeSocialLinks,
  SOCIAL_ICON_IDS,
  SOCIAL_ICON_OPTIONS,
} from "@mercurjs/types"

import { Form } from "../../../../../components/common/form"
import { useUpdateStore } from "../../../../../hooks/api/store"

const Schema = z.object({
  links: z.array(
    z.object({
      id: z.string(),
      icon: z.enum([...SOCIAL_ICON_IDS]),
      label: z.string().min(1),
      url: z.string().min(1),
    })
  ),
})

type FormValues = z.infer<typeof Schema>

type MarketplaceSocialLinksSectionProps = {
  store: HttpTypes.AdminStore
}

export const MarketplaceSocialLinksSection = ({
  store,
}: MarketplaceSocialLinksSectionProps) => {
  const { allowed } = usePermissionGate("store:edit")
  const updateStore = useUpdateStore(store.id)

  const saved = normalizeSocialLinks(
    (store.metadata?.social_links ?? null) as unknown
  )

  const form = useForm<FormValues>({
    defaultValues: { links: saved.map((link) => ({ ...link })) },
    resolver: zodResolver(Schema),
  })
  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: "links",
  })

  const onSubmit = form.handleSubmit(async (values) => {
    const links = normalizeSocialLinks(values.links)
    try {
      await updateStore.mutateAsync({
        metadata: { ...store.metadata, social_links: links },
      })
      toast.success("Social links saved")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to save")
    }
  })

  return (
    <Container className="divide-y p-0" data-testid="marketplace-social-links-section">
      <div className="flex items-center justify-between px-6 py-4">
        <div>
          <Heading level="h2" data-testid="marketplace-social-links-heading">
            Social media links
          </Heading>
          <Text className="text-ui-fg-subtle" size="small">
            Choose an icon, set the label and the URL. These links appear in the
            storefront footer.
          </Text>
        </div>
        {allowed && (
          <Button
            size="small"
            variant="secondary"
            isLoading={updateStore.isPending}
            onClick={onSubmit}
            data-testid="marketplace-social-links-save"
          >
            Save
          </Button>
        )}
      </div>
      <Form {...form}>
        <form
          onSubmit={onSubmit}
          className="flex flex-col gap-4 px-6 py-4"
          data-testid="marketplace-social-links-form"
        >
          {fields.map((field, index) => (
            <div
              key={field.id}
              className="grid grid-cols-1 gap-3 md:grid-cols-[180px_1fr_1.5fr_auto] md:items-start"
            >
              <Form.Field
                control={form.control}
                name={`links.${index}.icon`}
                render={({ field: iconField }) => (
                  <Form.Item>
                    <Form.Label>Icon</Form.Label>
                    <Form.Control>
                      <Select
                        value={iconField.value}
                        onValueChange={iconField.onChange}
                        disabled={!allowed}
                      >
                        <Select.Trigger>
                          <Select.Value />
                        </Select.Trigger>
                        <Select.Content>
                          {SOCIAL_ICON_OPTIONS.map((option) => (
                            <Select.Item key={option.value} value={option.value}>
                              {option.label}
                            </Select.Item>
                          ))}
                        </Select.Content>
                      </Select>
                    </Form.Control>
                    <Form.ErrorMessage />
                  </Form.Item>
                )}
              />
              <Form.Field
                control={form.control}
                name={`links.${index}.label`}
                render={({ field: labelField }) => (
                  <Form.Item>
                    <Form.Label>Label</Form.Label>
                    <Form.Control>
                      <Input {...labelField} disabled={!allowed} placeholder="Instagram" />
                    </Form.Control>
                    <Form.ErrorMessage />
                  </Form.Item>
                )}
              />
              <Form.Field
                control={form.control}
                name={`links.${index}.url`}
                render={({ field: urlField }) => (
                  <Form.Item>
                    <Form.Label>Link URL</Form.Label>
                    <Form.Control>
                      <Input
                        {...urlField}
                        disabled={!allowed}
                        placeholder="https://instagram.com/yourstore"
                      />
                    </Form.Control>
                    <Form.ErrorMessage />
                  </Form.Item>
                )}
              />
              {allowed && (
                <IconButton
                  type="button"
                  size="small"
                  variant="transparent"
                  className="mt-6"
                  aria-label={`Remove link ${index + 1}`}
                  onClick={() => remove(index)}
                >
                  <Trash />
                </IconButton>
              )}
            </div>
          ))}
          {allowed && (
            <Button
              type="button"
              size="small"
              variant="transparent"
              onClick={() =>
                append({ id: crypto.randomUUID(), icon: "facebook", label: "", url: "" })
              }
            >
              Add link
            </Button>
          )}
        </form>
      </Form>
    </Container>
  )
}
