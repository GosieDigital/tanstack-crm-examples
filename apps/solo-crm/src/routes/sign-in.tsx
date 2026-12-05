import { useState } from "react"
import {
  Link,
  createFileRoute,
  redirect,
  useHydrated,
  useRouter,
} from "@tanstack/react-router"
import { z } from "zod"

import { AuthLayout } from "@/components/auth-layout"
import { focusFirstInvalid } from "@/components/form-utils"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { authClient } from "@/lib/auth-client"
import { safeRedirect } from "@/lib/safe-redirect"
import { getSessionUser, getSignUpOpen } from "@/server/session.functions"

export const Route = createFileRoute("/sign-in")({
  validateSearch: z.object({ redirect: z.string().optional() }),
  beforeLoad: async ({ search }) => {
    if (await getSessionUser())
      throw redirect({ href: safeRedirect(search.redirect) })
  },
  loader: async () => ({ signUpOpen: await getSignUpOpen() }),
  head: () => ({ meta: [{ title: "Sign in · Solo CRM" }] }),
  component: SignInPage,
})

function SignInPage() {
  const router = useRouter()
  const search = Route.useSearch()
  const { signUpOpen } = Route.useLoaderData()
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  // Submitting is enabled once the page is hydrated; before that the form
  // would be posted natively instead of through Better Auth.
  const hydrated = useHydrated()

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const formElement = event.currentTarget
    const form = new FormData(event.currentTarget)
    setPending(true)
    setError(null)
    const { error: signInError } = await authClient.signIn.email({
      email: String(form.get("email") ?? ""),
      password: String(form.get("password") ?? ""),
    })
    if (signInError) {
      setPending(false)
      setError(signInError.message ?? "Sign-in failed. Please try again.")
      focusFirstInvalid(formElement)
      return
    }
    await router.invalidate()
    await router.navigate({
      href: safeRedirect(search.redirect),
      replace: true,
    })
  }

  return (
    <AuthLayout
      title="Sign in"
      description="Welcome back. Sign in to your CRM."
      footer={
        signUpOpen ? (
          <span>
            First time here?{" "}
            <Link
              to="/sign-up"
              search={{ redirect: search.redirect }}
              className="font-medium text-foreground underline-offset-4 hover:underline"
            >
              Create the owner account
            </Link>
          </span>
        ) : undefined
      }
    >
      <form method="post" onSubmit={onSubmit}>
        <FieldGroup>
          {error && (
            <Alert
              variant="destructive"
              role="alert"
              tabIndex={-1}
              data-form-error
            >
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          <Field>
            <FieldLabel htmlFor="email">Email</FieldLabel>
            <Input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              required
              autoFocus
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="password">Password</FieldLabel>
            <Input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
            />
          </Field>
          <Button
            type="submit"
            disabled={!hydrated || pending}
            className="w-full"
          >
            {pending && <Spinner />}
            Sign in
          </Button>
        </FieldGroup>
      </form>
    </AuthLayout>
  )
}
