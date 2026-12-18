import { cookies } from 'next/headers'
import { NextRequest, NextResponse } from 'next/server'

const backend = process.env.BACKEND_URL ?? 'http://127.0.0.1:8010'
const allowed =
  /^(workspace|projects|events|endpoints)(\/[a-f0-9-]{36})?(\/replay)?$/

async function proxy(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> },
) {
  const hosted = process.env.VERCEL === '1'
  const proxySecret = process.env.BACKEND_PROXY_SECRET
  if (
    hosted &&
    (!process.env.BACKEND_URL || !process.env.APP_ORIGIN || !proxySecret)
  )
    return NextResponse.json(
      { error: 'The demo is waiting for its backend configuration.' },
      { status: 503 },
    )
  if (hosted && !backend.startsWith('https://'))
    return NextResponse.json(
      { error: 'A secure backend connection is required.' },
      { status: 503 },
    )
  const { path } = await context.params
  const resource = path.join('/')
  const isSession = resource === 'session' && request.method === 'POST'
  if (!allowed.test(resource) && !isSession)
    return NextResponse.json({ error: 'Not found.' }, { status: 404 })
  if (request.method !== 'GET') {
    const origin = request.headers.get('origin')
    const expected =
      process.env.APP_ORIGIN ??
      `${request.nextUrl.protocol}//${request.headers.get('host')}`
    if (origin !== expected)
      return NextResponse.json(
        { error: 'Origin not allowed.' },
        { status: 403 },
      )
    if (Number(request.headers.get('content-length') ?? 0) > 32768)
      return NextResponse.json(
        { error: 'Request is too large.' },
        { status: 413 },
      )
  }
  const token = (await cookies()).get('webhooklab_session')?.value
  if (!isSession && !token)
    return NextResponse.json(
      { error: 'Start a demo session first.' },
      { status: 401 },
    )
  try {
    const body = request.method === 'GET' ? undefined : await request.text()
    if (body && Buffer.byteLength(body) > 32768)
      return NextResponse.json(
        { error: 'Request is too large.' },
        { status: 413 },
      )
    const response = await fetch(
      `${backend}/api/${isSession ? 'demo-session' : resource}/`,
      {
        method: request.method,
        headers: {
          'Content-Type': 'application/json',
          ...(proxySecret ? { 'X-WebhookLab-Proxy-Key': proxySecret } : {}),
          ...(token && !isSession ? { Authorization: `Token ${token}` } : {}),
        },
        body,
        cache: 'no-store',
        signal: AbortSignal.timeout(25000),
      },
    )
    const data = await response.json()
    if (isSession && response.ok) {
      const result = NextResponse.json({ ready: true }, { status: 201 })
      result.cookies.set('webhooklab_session', data.token, {
        httpOnly: true,
        sameSite: 'lax',
        secure: hosted || process.env.COOKIE_SECURE === '1',
        path: '/',
        maxAge: 86400,
      })
      return result
    }
    return NextResponse.json(data, {
      status: response.status,
      headers: { 'Cache-Control': 'no-store' },
    })
  } catch {
    return NextResponse.json(
      {
        error: 'The delivery API is temporarily unavailable. Please try again.',
      },
      { status: 503 },
    )
  }
}

export const GET = proxy
export const POST = proxy
export const PATCH = proxy
export const maxDuration = 60
