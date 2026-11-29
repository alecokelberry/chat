import { fc, it } from "@fast-check/vitest"
import { expect } from "vitest"

import { CUSTOM_MAX, isResponseStyle, RESPONSE_STYLES } from "@/lib/ai/style"
import {
  customWordsSchema,
  responseStyleSchema,
} from "@/lib/auth/customize-rules"

it.prop([fc.string({ minLength: 1 }).filter((s) => !isResponseStyle(s))])(
  "the server refuses a response style it doesn't know",
  (style) => {
    expect(responseStyleSchema.safeParse(style).success).toBe(false)
  }
)

it.prop([fc.constantFrom(...RESPONSE_STYLES)])(
  "the server accepts every style Settings offers",
  (style) => {
    expect(responseStyleSchema.safeParse(style).success).toBe(true)
  }
)

it.prop([
  fc
    .integer({ min: CUSTOM_MAX + 1, max: CUSTOM_MAX * 4 })
    .map((n) => "x".repeat(n)),
])("the server refuses Custom words over CUSTOM_MAX characters", (words) => {
  expect(customWordsSchema.safeParse(words).success).toBe(false)
})

it.prop([fc.integer({ min: 0, max: CUSTOM_MAX }).map((n) => "x".repeat(n))])(
  "the server accepts Custom words up to CUSTOM_MAX characters",
  (words) => {
    expect(customWordsSchema.safeParse(words).success).toBe(true)
  }
)
