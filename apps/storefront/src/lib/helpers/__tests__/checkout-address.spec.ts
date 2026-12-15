import { describe, expect, test } from "vitest"

import {
  fromLocationMetadata,
  splitFullName,
  toLocationMetadata,
} from "../checkout-address"

describe("checkout address location metadata", () => {
  test("maps upazila to stored thana and back (regression: thana was dropped)", () => {
    const values = { division: "Chattogram", district: "Noakhali", upazila: "Senbagh" }
    const metadata = toLocationMetadata(values)
    expect(metadata).toEqual({
      division: "Chattogram",
      district: "Noakhali",
      thana: "Senbagh",
    })
    expect(fromLocationMetadata(metadata)).toEqual(values)
    // The stored shape must never carry the select-side key.
    expect(metadata).not.toHaveProperty("upazila")
  })

  test("tolerates missing metadata", () => {
    expect(fromLocationMetadata(undefined)).toEqual({
      division: "",
      district: "",
      upazila: "",
    })
    expect(fromLocationMetadata(null).upazila).toBe("")
  })
})

describe("splitFullName", () => {
  test("splits on the first space and keeps the rest as last name", () => {
    expect(splitFullName("Israfil Ahmed Khan")).toEqual({
      firstName: "Israfil",
      lastName: "Ahmed Khan",
    })
  })

  test("single-word and blank names do not produce empty halves", () => {
    expect(splitFullName("Israfil")).toEqual({ firstName: "Israfil", lastName: "Israfil" })
    expect(splitFullName("  ")).toEqual({ firstName: "", lastName: "" })
  })
})
