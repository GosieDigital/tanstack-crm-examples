/**
 * Client IP for Better Auth's rate limiter (review finding F8).
 *
 * Better Auth only reads the client IP from request headers. By default it
 * trusts `x-forwarded-for`, which any client can send when the app is exposed
 * directly, and without such a header it puts every client in ONE shared
 * bucket (so anyone could lock the owner out of signing in).
 *
 * - Without a reverse proxy (`TRUSTED_IP_HEADER` unset): the server entry
 *   writes the socket's peer address into `CLIENT_IP_HEADER`, after
 *   discarding any value the client sent, and Better Auth reads only that.
 * - Behind a reverse proxy: set `TRUSTED_IP_HEADER` to the header the proxy
 *   sets to the client's IP (e.g. `x-real-ip`, `cf-connecting-ip`). The
 *   request is passed on unchanged and Better Auth reads only that header.
 */
export const CLIENT_IP_HEADER = "x-solo-crm-client-ip"

/** The header Better Auth reads the client IP from. */
export function clientIpHeader(trustedIpHeader: string | undefined): string {
  return trustedIpHeader ?? CLIENT_IP_HEADER
}

/**
 * Returns the request Start should handle: unchanged behind a trusted proxy,
 * otherwise with `CLIENT_IP_HEADER` set to the peer address (or removed when
 * it is unknown, e.g. in `vite dev`).
 */
export function withClientIp(
  request: Request,
  peerAddress: string | undefined,
  trustedIpHeader: string | undefined
): Request {
  if (trustedIpHeader) return request
  if (!peerAddress && !request.headers.has(CLIENT_IP_HEADER)) return request
  const headers = new Headers(request.headers)
  headers.delete(CLIENT_IP_HEADER)
  if (peerAddress) headers.set(CLIENT_IP_HEADER, peerAddress)
  // Built from its parts: srvx passes its own lightweight request class,
  // which `new Request(request, init)` cannot copy.
  const hasBody = request.method !== "GET" && request.method !== "HEAD"
  return new Request(request.url, {
    method: request.method,
    headers,
    body: hasBody ? request.body : null,
    signal: request.signal,
    // Required by Node to stream a request body.
    duplex: hasBody ? "half" : undefined,
  } as RequestInit & { duplex?: "half" })
}
