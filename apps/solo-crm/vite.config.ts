import { defineConfig, loadEnv } from "vite"
import { tanstackStart } from "@tanstack/react-start/plugin/vite"
import viteReact from "@vitejs/plugin-react"
import tailwindcss from "@tailwindcss/vite"
import { redact } from "@tanstack/redact/vite"

export default defineConfig(({ mode }) => {
  // Expose `.env` values (BETTER_AUTH_SECRET, DATABASE_PATH…) to server code
  // via `process.env` during `vite dev` / `vite build`. Never read on the client.
  Object.assign(process.env, {
    ...loadEnv(mode, process.cwd(), ""),
    ...process.env,
  })

  return {
    server: { port: 3000 },
    resolve: { tsconfigPaths: true },
    // TanStack Redact: bundle server dependencies so their `react` /
    // `react-dom` imports are redirected to the Redact runtime during SSR too.
    ssr: { noExternal: true },
    // Plugin order per the TanStack Redact "Start" guide: Start, then React,
    // then Redact last. Tailwind is runtime-independent (shadcn template order).
    plugins: [tailwindcss(), tanstackStart(), viteReact(), redact()],
  }
})
