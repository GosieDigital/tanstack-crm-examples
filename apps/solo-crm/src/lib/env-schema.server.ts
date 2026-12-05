import { z } from "zod"

/**
 * Validation of the server environment (pure, no side effects: tested in
 * isolation). `env.server.ts` applies it to `process.env` at startup.
 *
 * Server-only (`.server.ts`): never bundled for the browser.
 */
const envSchema = z.object({
  BETTER_AUTH_SECRET: z
    .string({
      error:
        "BETTER_AUTH_SECRET is not set. Generate one with: openssl rand -base64 32",
    })
    .min(
      32,
      "BETTER_AUTH_SECRET must be at least 32 characters. Generate one with: openssl rand -base64 32"
    ),
  BETTER_AUTH_URL: z
    .url({
      protocol: /^https?$/,
      error:
        "BETTER_AUTH_URL must be the app's public origin, e.g. http://localhost:3000",
    })
    // Better Auth compares request origins with this value: a path or a
    // trailing slash would make every browser sign-in fail as INVALID_ORIGIN.
    .refine((value) => new URL(value).origin === value.replace(/\/$/, ""), {
      message:
        "BETTER_AUTH_URL must be an origin only (scheme, host and port), without a path",
    })
    .transform((value) => new URL(value).origin),
  DATABASE_PATH: z.string().min(1).default("./data/solo-crm.db"),
})

export type ServerEnv = z.infer<typeof envSchema>

export function parseServerEnv(
  source: Record<string, string | undefined>
): ServerEnv {
  const result = envSchema.safeParse(source)
  if (!result.success) {
    const problems = result.error.issues
      .map((issue) => `  - ${issue.message}`)
      .join("\n")
    throw new Error(
      `Invalid server environment (see apps/solo-crm/.env.example):\n${problems}`
    )
  }
  return result.data
}
