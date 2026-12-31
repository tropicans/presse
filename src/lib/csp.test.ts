import { describe, expect, it } from 'vitest'
import { buildContentSecurityPolicy, generateCspNonce, isHttpsRequest } from './csp'

describe('csp helper', () => {
  it('generates unique 128-bit base64 nonces', () => {
    const first = generateCspNonce()
    const second = generateCspNonce()

    expect(first).toMatch(/^[A-Za-z0-9+/]{22}==$/)
    expect(second).toMatch(/^[A-Za-z0-9+/]{22}==$/)
    expect(first).not.toBe(second)
  })

  it('builds strict production CSP without unsafe-inline or unsafe-eval in script-src', () => {
    const nonce = 'testNonce1234567890=='
    const csp = buildContentSecurityPolicy(nonce, {
      isDev: false,
      upgradeInsecureRequests: false,
    })

    const directives = Object.fromEntries(
      csp.split(';').map((part) => {
        const trimmed = part.trim()
        const spaceIdx = trimmed.indexOf(' ')
        if (spaceIdx === -1) return [trimmed, '']
        return [trimmed.slice(0, spaceIdx), trimmed.slice(spaceIdx + 1)]
      }),
    )

    expect(directives['default-src']).toBe("'self'")
    expect(directives['script-src']).toBe(`'self' 'nonce-${nonce}' 'strict-dynamic'`)
    expect(directives['script-src']).not.toContain('unsafe-inline')
    expect(directives['script-src']).not.toContain('unsafe-eval')
    expect(directives['style-src']).toBe("'self' 'unsafe-inline'")
    expect(directives['img-src']).toBe("'self' blob: data:")
    expect(directives['font-src']).toBe("'self' data:")
    expect(directives['connect-src']).toBe("'self'")
    expect(directives['object-src']).toBe("'none'")
    expect(directives['base-uri']).toBe("'self'")
    expect(directives['form-action']).toBe("'self' https://accounts.google.com")
    expect(directives['frame-ancestors']).toBe("'none'")
    expect(csp).not.toContain('upgrade-insecure-requests')
  })

  it('adds unsafe-eval only in dev and upgrade-insecure-requests only for HTTPS', () => {
    const devCsp = buildContentSecurityPolicy('nonceA==', {
      isDev: true,
      upgradeInsecureRequests: true,
    })

    expect(devCsp).toContain("'unsafe-eval'")
    expect(devCsp).toContain('upgrade-insecure-requests')
  })

  it('detects HTTPS from x-forwarded-proto before URL protocol', () => {
    expect(isHttpsRequest(new Headers({ 'x-forwarded-proto': 'https, http' }), 'http:')).toBe(true)
    expect(isHttpsRequest(new Headers({ 'x-forwarded-proto': 'http' }), 'https:')).toBe(false)
    expect(isHttpsRequest(new Headers(), 'https:')).toBe(true)
    expect(isHttpsRequest(new Headers(), 'http:')).toBe(false)
  })
})
