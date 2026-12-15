import { z } from "zod"

import { isValidCheckoutPhone } from "@/lib/helpers/bangladesh-phone"

export const addressSchema = z
  .object({
    addressId: z.string().optional(),
    addressName: z.string().nonempty("Address name is required"),
    firstName: z.string().nonempty("First name is required"),
    lastName: z.string().nonempty("Last name is required"),
    address: z.string().nonempty("Address is required"),
    city: z.string().nonempty("City is required"),
    countryCode: z.string().nonempty("Country is required"),
    postalCode: z.string().optional(),
    company: z.string().optional(),
    province: z.string().optional(),
    phone: z.string().nonempty("Phone number is required"),
    metadata: z.record(z.string(), z.any()).optional(),
  })
  .refine(
    data => isValidCheckoutPhone(data.phone, data.countryCode),
    {
      message:
        "Enter a valid mobile number (e.g. 01812345678 for Bangladesh).",
      path: ["phone"],
    }
  )

export type AddressFormData = z.infer<typeof addressSchema>
