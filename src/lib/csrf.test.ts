import { afterEach, describe, expect, it } from 'vitest'
import { isAllowedOrigin } from './csrf'

describe('isAllowedOrigin', () => {
  const originalNextAuthUrl = process.env.NEXTAUTH_URL

  afterEach(() => {
    if (originalNextAuthUrl === undefined) {
      delete process.env.NEXTAUTH_URL
    } else {
      process.env.NEXTAUTH_URL = originalNextAuthUrl
    }
  })

  it('allows requests with no Origin header', () => {
    const req = new Request('http://localhost:3456/api/admin/forms', {
      method: 'POST',
    })
    expect(isAllowedOrigin(req)).toBe(true)
  })

  it('allows requests with an empty Origin header', () => {
    const req = new Request('http://localhost:3456/api/admin/forms', {
      method: 'POST',
      headers: { origin: '   ' },
    })
    expect(isAllowedOrigin(req)).toBe(true)
  })

  it('allows same-origin requests matching request.url', () => {
    const req = new Request('http://localhost:3456/api/admin/forms', {
      method: 'POST',
      headers: {
        origin: 'http://localhost:3456',
        'sec-fetch-site': 'same-origin',
      },
    })
    expect(isAllowedOrigin(req)).toBe(true)
  })

  it('allows requests matching NEXTAUTH_URL origin', () => {
    process.env.NEXTAUTH_URL = 'https://form.ppkasn.id/app'
    const req = new Request('http://127.0.0.1:3456/api/admin/forms', {
      method: 'POST',
      headers: { origin: 'https://form.ppkasn.id' },
    })
    expect(isAllowedOrigin(req)).toBe(true)
  })

  it('rejects cross-origin requests', () => {
    process.env.NEXTAUTH_URL = 'https://form.ppkasn.id'
    const req = new Request('http://localhost:3456/api/admin/forms', {
      method: 'POST',
      headers: { origin: 'https://evil.example.com' },
    })
    expect(isAllowedOrigin(req)).toBe(false)
  })

  it('rejects malformed Origin headers', () => {
    const malformed = ['not-a-url', 'null', 'data:text/html,hi']
    for (const origin of malformed) {
      const req = new Request('http://localhost:3456/api/admin/forms', {
        method: 'POST',
        headers: { origin },
      })
      expect(isAllowedOrigin(req)).toBe(false)
    }
  })

  it('rejects requests with Sec-Fetch-Site: cross-site even without Origin or with matching Origin', () => {
    const withoutOrigin = new Request('http://localhost:3456/api/admin/forms', {
      method: 'POST',
      headers: { 'sec-fetch-site': 'cross-site' },
    })
    expect(isAllowedOrigin(withoutOrigin)).toBe(false)

    const withMatchingOrigin = new Request('http://localhost:3456/api/admin/forms', {
      method: 'POST',
      headers: {
        origin: 'http://localhost:3456',
        'sec-fetch-site': 'CROSS-SITE',
      },
    })
    expect(isAllowedOrigin(withMatchingOrigin)).toBe(false)
  })

  it('ignores an invalid NEXTAUTH_URL while still validating against request.url', () => {
    process.env.NEXTAUTH_URL = 'not-a-valid-url'
    const sameOrigin = new Request('http://localhost:3456/api/admin/forms', {
      method: 'POST',
      headers: { origin: 'http://localhost:3456' },
    })
    const crossOrigin = new Request('http://localhost:3456/api/admin/forms', {
      method: 'POST',
      headers: { origin: 'https://other.example.com' },
    })
    expect(isAllowedOrigin(sameOrigin)).toBe(true)
    expect(isAllowedOrigin(crossOrigin)).toBe(false)
  })
})
