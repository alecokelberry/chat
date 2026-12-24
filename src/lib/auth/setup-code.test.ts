import { describe, expect, it } from "vitest"

import { readSetupCode, SETUP_COOKIE, setupCookie } from "./setup-code"

describe("readSetupCode", () => {
  it("finds the code among other cookies", () => {
    expect(readSetupCode(`a=1; ${SETUP_COOKIE}=abc%20d; b=2`)).toBe("abc d")
  })
  it("round-trips what setupCookie writes", () => {
    const pair = setupCookie("x y;z=1").split(";")[0] ?? ""
    expect(readSetupCode(pair)).toBe("x y;z=1")
  })
  it("is null without the cookie, or with a broken one", () => {
    expect(readSetupCode(null)).toBeNull()
    expect(readSetupCode("a=1")).toBeNull()
    expect(readSetupCode(`${SETUP_COOKIE}=%E0%A4%A`)).toBeNull()
  })
})
