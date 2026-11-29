import { defineConfig, type DummyRuleMap } from "oxlint"

// Lint: @shadcn/lint design-system rules (DESIGN.md), React and a11y, complexity limits; components/ui relaxes no-restyle.
const shadcnRules: DummyRuleMap = {
  "shadcn/no-raw-colors": "error",
  "shadcn/no-arbitrary-values": "error",
  "shadcn/no-inline-styles": "error",
  "shadcn/no-unknown-classes": "error",
  "shadcn/require-static-classes": "error",
}

const reactRules: DummyRuleMap = {
  "react/rules-of-hooks": "error",
  "react/exhaustive-deps": "error",
  "react/set-state-in-effect": "error",
  // React Compiler's own diagnostics, the ones the code passes today. purity, refs, immutability, todo and exhaustive-effect-dependencies flag about fifteen spots where the compiler skips a component; each needs its own look.
  "react/capitalized-calls": "error",
  "react/error-boundaries": "error",
  "react/globals": "error",
  "react/incompatible-library": "error",
  "react/invariant": "error",
  "react/memo-dependencies": "error",
  "react/preserve-manual-memoization": "error",
  "react/rule-suppression": "error",
  "react/set-state-in-render": "error",
  "react/static-components": "error",
  "react/syntax": "error",
  "react/jsx-key": "error",
  "react/no-children-prop": "error",
  "react/no-danger-with-children": "error",
  "react/no-direct-mutation-state": "error",
  "react/no-unescaped-entities": "error",
  "jsx-a11y/alt-text": "error",
  "jsx-a11y/aria-props": "error",
  "jsx-a11y/aria-proptypes": "error",
  "jsx-a11y/aria-unsupported-elements": "error",
  "jsx-a11y/role-has-required-aria-props": "error",
  "jsx-a11y/role-supports-aria-props": "error",
}

const typedRules: DummyRuleMap = {
  "typescript/no-floating-promises": "error",
  "typescript/no-misused-promises": "error",
  "typescript/await-thenable": "error",
  "typescript/no-unnecessary-type-assertion": "error",
  "typescript/strict-boolean-expressions": "error",
  "typescript/no-unnecessary-condition": "error",
  "typescript/prefer-nullish-coalescing": "error",
}

const shapeRules: DummyRuleMap = {
  eqeqeq: "error",
  "no-else-return": ["error", { allowElseIf: false }],
  "no-param-reassign": ["error", { props: true }],
  complexity: ["error", 10],
  "max-depth": ["error", 3],
  "max-lines": [
    "error",
    { max: 750, skipBlankLines: true, skipComments: true },
  ],
  "import/no-cycle": "error",
  "unicorn/filename-case": ["error", { case: "kebabCase" }],
  "typescript/no-explicit-any": "error",
  "typescript/no-non-null-assertion": "error",
  "typescript/consistent-type-assertions": [
    "error",
    { assertionStyle: "never" },
  ],
}

// One icon per meaning: a chat and a private chat come from
// components/ui/chat-icons, never lucide's own, or they drift (DESIGN.md).
const uiSdkOnlyViaComponents = {
  group: ["@ui-sdk/**"],
  message:
    "Use components/ui, not ui-sdk directly. Add or extend a component there (DESIGN.md).",
}

const chatIconsOnly = {
  name: "lucide-react",
  importNames: [
    "MessageCircleIcon",
    "MessageSquareIcon",
    "MessagesSquareIcon",
    "MessageCircle",
    "MessageSquare",
    "MessagesSquare",
    "CircleDashedIcon",
    "CircleDashed",
  ],
  message:
    "Use ChatIcon or PrivateChatIcon from @/components/ui/chat-icons, so each meaning has one icon.",
}

export default defineConfig({
  plugins: ["typescript", "react", "jsx-a11y", "import", "oxc", "unicorn"],
  jsPlugins: ["@shadcn/lint", "./lint/ui-plugin.js"],
  categories: { correctness: "error" },
  options: { typeAware: true },
  env: { browser: true, worker: true, es2024: true },
  ignorePatterns: [
    "**/dist/**",
    "**/.wrangler/**",
    "**/routeTree.gen.ts",
    "**/worker-configuration.d.ts",
    "**/coverage/**",
    "**/playwright-report/**",
    "**/test-results/**",
    "**/blob-report/**",
    "docs/**",
    ".agents/**",
    ".claude/**",
    "artifacts/**",
  ],
  settings: {
    shadcn: { ui: ["@/components/ui"] },
  },
  rules: {
    // React Compiler's rules; the app doesn't use the compiler.
    "react/refs": "off",
    "react/immutability": "off",
    "react/purity": "off",
    // role="status" and friends on a span are right; <output> and the rest aren't drop-in replacements.
    "jsx-a11y/prefer-tag-over-role": "off",
    "no-unused-vars": "error",
    "no-debugger": "error",
    "no-undef": "off",
    "no-var": "error",
    "prefer-const": "error",
    ...shadcnRules,
    ...typedRules,
    ...reactRules,
    ...shapeRules,
    "no-restricted-imports": [
      "error",
      {
        paths: [chatIconsOnly],
        patterns: [uiSdkOnlyViaComponents],
      },
    ],
    "ui/no-raw-button": "error",
    "ui/no-bare-field": "error",
    "ui/no-hand-rolled-role": "error",
    "ui/button-icon-data-icon": "error",
    "ui/type-scale": "error",
    "ui/motion-tokens": "error",
    "ui/no-leading-tracking": "error",
    "shadcn/no-restyle": [
      "error",
      {
        allow: ["layout"],
      },
    ],
  },
  overrides: [
    {
      files: ["e2e/**"],
      rules: {
        "no-restricted-properties": [
          "error",
          {
            property: "waitForTimeout",
            message:
              "Don't sleep: wait on what the page shows, or on settled() (e2e/session.ts).",
          },
        ],
        "no-restricted-imports": [
          "error",
          {
            patterns: [uiSdkOnlyViaComponents],
            paths: [
              {
                name: "@playwright/test",
                importNames: ["test", "expect"],
                message:
                  "Import test and expect from ./session: it fails on page errors and shares sign-in.",
              },
            ],
          },
        ],
      },
    },
    {
      // Lint can't see `it.only.prop`, but Vitest fails a focused test in CI.
      files: ["src/**/*.test.ts"],
      plugins: ["vitest"],
      rules: {
        "vitest/expect-expect": [
          "error",
          {
            assertFunctionNames: ["expect"],
            additionalTestBlockFunctions: ["it.prop"],
          },
        ],
        "vitest/no-focused-tests": "error",
        "vitest/no-disabled-tests": "error",
        "vitest/no-identical-title": "error",
        "vitest/no-conditional-expect": "error",
        "vitest/no-standalone-expect": [
          "error",
          { additionalTestBlockFunctions: ["it.prop"] },
        ],
        "vitest/valid-expect": "error",
        "vitest/valid-title": "error",
        "vitest/no-commented-out-tests": "error",
      },
    },
    {
      files: ["e2e/session.ts"],
      rules: {
        "no-restricted-imports": [
          "error",
          {
            patterns: [uiSdkOnlyViaComponents],
          },
        ],
      },
    },
    {
      files: ["src/components/ui/**"],
      rules: {
        "ui/no-raw-button": "off",
        "ui/no-bare-field": "off",
        "ui/button-icon-data-icon": "off",
        "no-restricted-imports": [
          "error",
          {
            paths: [
              {
                name: "@ui-sdk/react",
                message:
                  "Import each component from its own entry, like @ui-sdk/react/select.",
              },
              {
                name: "@ui-sdk/core",
                // bindViewport has no entry of its own (ui-sdk core docs › Follow the Viewport).
                allowImportNames: ["bindViewport"],
                message: "Import from its own entry, like @ui-sdk/core/agent.",
              },
            ],
            patterns: [
              {
                group: ["@ui-sdk/*/internal/**"],
                message: "ui-sdk's internals aren't API.",
              },
            ],
          },
        ],
        "ui/no-leading-tracking": "off",
        "shadcn/no-restyle": "off",
      },
    },
  ],
})
