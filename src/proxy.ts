import { NextRequest, NextResponse } from 'next/server'
import { buildContentSecurityPolicy, generateCspNonce, isHttpsRequest } from '@/lib/csp'

export function proxy(request: NextRequest) {
  const nonce = generateCspNonce()
  const cspHeader = buildContentSecurityPolicy(nonce, {
    isDev: process.env.NODE_ENV === 'development',
    upgradeInsecureRequests: isHttpsRequest(request.headers, request.nextUrl.protocol),
  })

  const requestHeaders = new Headers(request.headers)
  requestHeaders.set('x-nonce', nonce)
  requestHeaders.set('Content-Security-Policy', cspHeader)

  const response = NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  })
  response.headers.set('Content-Security-Policy', cspHeader)

  return response
}

export const config = {
  matcher: [
    {
      source: '/((?!api|_next/static|_next/image|.*\\.(?:ico|png|svg|jpg|jpeg|webp|woff2?|json)$).*)',
      missing: [
        { type: 'header', key: 'next-router-prefetch' },
        { type: 'header', key: 'purpose', value: 'prefetch' },
      ],
    },
  ],
}
