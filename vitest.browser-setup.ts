// Loads the app's CSS and fails any browser test that logs an error or a ui-sdk warning (as e2e/session.ts does for pages).
import { afterEach, beforeEach, expect } from "vitest"

import "./src/styles/app.css"

const problems: string[] = []
const original = { error: console.error, warn: console.warn }

beforeEach(() => {
  problems.length = 0
  console.error = (...args: unknown[]) => {
    problems.push(`console.error: ${args.map(String).join(" ")}`)
    original.error(...args)
  }
  console.warn = (...args: unknown[]) => {
    const text = args.map(String).join(" ")
    if (text.startsWith("[ui-sdk]")) problems.push(`console.warn: ${text}`)
    original.warn(...args)
  }
})

afterEach(() => {
  console.error = original.error
  console.warn = original.warn
  expect(problems).toEqual([])
})
