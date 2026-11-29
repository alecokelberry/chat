// The rules the server saves Settings › Customize by (Better Auth's
// validators in ./server.ts): a known style, and Custom's words up to
// CUSTOM_MAX. Anything else is refused with a 400. Kept out of ai/style.ts
// so zod stays out of the browser's bundle.

import { z } from "zod"

import { CUSTOM_MAX, RESPONSE_STYLES } from "@/lib/ai/style"

export const responseStyleSchema = z.enum(RESPONSE_STYLES)
export const customWordsSchema = z.string().max(CUSTOM_MAX)
