import { describe, expect, test } from "vitest"

import {
  isValidBangladeshPhone,
  isValidCheckoutPhone,
  normalizeBangladeshPhone
} from "../bangladesh-phone"

describe("bangladesh phone", () => {
  test("accepts national and +880 forms and normalizes to +880", () => {
    expect(isValidBangladeshPhone("01812345678")).toBe(true)
    expect(isValidBangladeshPhone("+8801812345678")).toBe(true)
    expect(isValidBangladeshPhone("8801812345678")).toBe(true)
    expect(normalizeBangladeshPhone("01812-345 678")).toBe("+8801812345678")
    expect(normalizeBangladeshPhone("+880 1812-345678")).toBe("+8801812345678")
  })

  test("rejects empty, short, and non-mobile numbers", () => {
    expect(isValidBangladeshPhone("")).toBe(false)
    expect(isValidBangladeshPhone(undefined)).toBe(false)
    expect(isValidBangladeshPhone("0181234567")).toBe(false)
    expect(isValidBangladeshPhone("01212345678")).toBe(false)
    expect(isValidBangladeshPhone("+880212345678")).toBe(false)
    expect(isValidBangladeshPhone("phone")).toBe(false)
  })

  test("checkout validation is strict for bd and lenient elsewhere", () => {
    expect(isValidCheckoutPhone("01812345678", "bd")).toBe(true)
    expect(isValidCheckoutPhone("", "bd")).toBe(false)
    expect(isValidCheckoutPhone("+14155552671", "us")).toBe(true)
    expect(isValidCheckoutPhone("123", "us")).toBe(false)
  })
})
