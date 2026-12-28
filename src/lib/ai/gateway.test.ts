import { expect, test } from "vitest"

import { gatewayHeaders } from "@/lib/ai/gateway"

test("the gateway call carries its token and asks for metadata-only logs", () => {
  expect(gatewayHeaders("abc")).toEqual({
    "cf-aig-authorization": "Bearer abc",
    "cf-aig-collect-log-payload": "false",
  })
})
