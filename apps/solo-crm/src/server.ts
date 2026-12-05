// Validate the environment before serving anything: a missing or weak
// BETTER_AUTH_SECRET or a malformed BETTER_AUTH_URL stops the server at
// startup with a readable message.
import { serverEnv } from "./lib/env.server"
import handler, { createServerEntry } from "@tanstack/react-start/server-entry"

import { withClientIp } from "./lib/client-ip.server"

export default createServerEntry({
  fetch(request, opts) {
    // srvx exposes the socket's peer address as `request.ip`.
    const peer = (request as Request & { ip?: string }).ip
    return handler.fetch(
      withClientIp(request, peer, serverEnv.TRUSTED_IP_HEADER),
      opts
    )
  },
})
