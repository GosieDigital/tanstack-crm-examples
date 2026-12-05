// Validate the environment before serving anything: a missing or weak
// BETTER_AUTH_SECRET or a malformed BETTER_AUTH_URL stops the server at
// startup with a readable message.
import "./lib/env.server"
import handler, { createServerEntry } from "@tanstack/react-start/server-entry"

export default createServerEntry({
  fetch(request, opts) {
    return handler.fetch(request, opts)
  },
})
