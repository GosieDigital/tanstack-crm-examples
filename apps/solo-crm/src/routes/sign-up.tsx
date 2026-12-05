import { useState } from "react"
import { Link, createFileRoute, redirect, useHydrated, useRouter } from "@tanstack/react-router"
import { z } from "zod"

import { AuthLayout } from "@/components/auth-layout"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { authClient } from "@/lib/auth-client"
import { safeRedirect } from "@/lib/safe-redirect"
import { getSessionUser } from "@/server/session.functions"

const MIN_PASSWORD_LENGTH = 8

export const Route = createFileRoute("/sign-up")({
  validateSearch: z.object({ redirect: z.string().optional() }),
  beforeLoad: async ({ search }) => {
    if (await getSessionUser()) throw redirect({ href: safeRedirect(search.redirect) })
  },
  head: () => ({ meta: [{ title: "Create account · Solo CRM" }] }),
  component: SignUpPage,
})

function SignUpPage() {
  const router = useRouter()
  const search = Route.useSearch()
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  // Submitting is enabled once the page is hydrated; before that the form
  // would be posted natively instead of through Better Auth.
  const hydrated = useHydrated()

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const password = String(form.get("password") ?? "")
    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(`Use at least ${MIN_PASSWORD_LENGTH} characters for your password.`)
      return
    }
    setPending(true)
    setError(null)
    const { error: signUpError } = await authClient.signUp.email({
      name: String(form.get("name") ?? "").trim(),
      email: String(form.get("email") ?? "").trim(),
      password,
    })
    if (signUpError) {
      setPending(false)
      setError(signUpError.message ?? "Sign-up failed. Please try again.")
      return
    }
    await router.invalidate()
    await router.navigate({ href: safeRedirect(search.redirect), replace: true })
  }

  return (
    <AuthLayout
      title="Create your account"
      description="Your CRM is private: only you can see your records."
      footer={
        <span>
          Already have an account?{" "}
          <Link
            to="/sign-in"
            search={{ redirect: search.redirect }}
            className="font-medium text-foreground underline-offset-4 hover:underline"
          >
            Sign in
          </Link>
        </span>
      }
    >
      <form method="post" onSubmit={onSubmit}>
        <FieldGroup>
          {error && (
            <Alert variant="destructive" role="alert">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          <Field>
            <FieldLabel htmlFor="name">Name</FieldLabel>
            <Input id="name" name="name" autoComplete="name" required autoFocus maxLength={100} />
          </Field>
          <Field>
            <FieldLabel htmlFor="email">Email</FieldLabel>
            <Input id="email" name="email" type="email" autoComplete="email" required />
          </Field>
          <Field>
            <FieldLabel htmlFor="password">Password</FieldLabel>
            <Input
              id="password"
              name="password"
              type="password"
              autoComplete="new-password"
              required
              minLength={MIN_PASSWORD_LENGTH}
              aria-describedby="password-hint"
            />
            <FieldDescription id="password-hint">
              At least {MIN_PASSWORD_LENGTH} characters.
            </FieldDescription>
          </Field>
          <Button type="submit" disabled={!hydrated || pending} className="w-full">
            {pending && <Spinner />}
            Create account
          </Button>
        </FieldGroup>
      </form>
    </AuthLayout>
  )
}
