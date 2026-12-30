import { NextResponse } from 'next/server'
import { checkHealth } from '@/lib/health'

export async function GET() {
  try {
    const result = await checkHealth()
    if (result.status === 'degraded') {
      console.warn('[health] Storage degraded:', result.storage.reason)
    }
    return NextResponse.json({ status: result.status }, { status: 200 })
  } catch (error) {
    console.error('Health check failed', error)
    return NextResponse.json({ status: 'error' }, { status: 503 })
  }
}
