//  @ts-check

import { tanstackConfig } from "@tanstack/eslint-config"

export default [
  ...tanstackConfig,
  {
    rules: {
      "import/no-cycle": "off",
      "import/order": "off",
      "import/consistent-type-specifier-style": "off",
      "sort-imports": "off",
      "@typescript-eslint/array-type": "off",
      "@typescript-eslint/require-await": "off",
      "pnpm/json-enforce-catalog": "off",
    },
  },
  {
    // src/components/ui is generated and updated by the shadcn CLI
    // (`shadcn add`); it is kept as generated instead of being hand-edited.
    ignores: [
      "eslint.config.js",
      ".prettierrc",
      "src/components/ui/**",
      "dist/**",
      "src/routeTree.gen.ts",
    ],
  },
]
