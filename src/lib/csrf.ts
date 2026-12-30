function parseOrigin(value: string | null | undefined): string | null {
  if (!value) return null
  const trimmed = value.trim()
  if (!trimmed) return null

  try {
    const parsed = new URL(trimmed)
    return parsed.origin === 'null' ? null : parsed.origin
  } catch {
    return null
  }
}

export function isAllowedOrigin(request: Request): boolean {
  const secFetchSite = request.headers.get('sec-fetch-site')?.trim().toLowerCase()
  if (secFetchSite === 'cross-site') {
    return false
  }

  const rawOrigin = request.headers.get('origin')?.trim()
  if (!rawOrigin) {
    return true
  }

  const origin = parseOrigin(rawOrigin)
  if (!origin) {
    return false
  }

  const allowedOrigins = new Set<string>()
  const requestOrigin = parseOrigin(request.url)
  if (requestOrigin) {
    allowedOrigins.add(requestOrigin)
  }

  const nextAuthOrigin = parseOrigin(process.env.NEXTAUTH_URL)
  if (nextAuthOrigin) {
    allowedOrigins.add(nextAuthOrigin)
  }

  return allowedOrigins.has(origin)
}
