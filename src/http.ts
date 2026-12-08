import type { PlacesSku } from './sku'

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>

/** What onRequest is told before each attempt */
export interface RequestInfo {
  method: 'GET' | 'POST'
  /** Without the API key */
  url: string
  /** The field mask sent, if any */
  fields?: string
  /** 0 for the first attempt, 1 for the first retry, and so on */
  attempt: number
  /** The billing tier of the field mask, for places.get, searchText and searchNearby */
  sku?: PlacesSku
}

/** What onResponse is told after each attempt */
export interface ResponseInfo extends RequestInfo {
  /** HTTP status, or 0 when no response arrived */
  status: number
  ok: boolean
  /** Milliseconds from sending to the end of the response body */
  duration: number
  /** Set when the attempt failed; it may still be retried */
  error?: MapsError
}

export interface ClientOptions {
  /** Google Maps Platform API key */
  key: string
  /** Defaults to the global fetch */
  fetch?: FetchLike
  /** Milliseconds before a single attempt is abandoned. Default 10000; 0 waits as long as it takes */
  timeout?: number
  /**
   * Extra attempts after a network error, timeout, 429 or 5xx. Default 0.
   * Each retry is a new request: after a timeout Google may already have answered, and billed, the first one.
   */
  retries?: number
  /** Sent with every request */
  headers?: Record<string, string>
  /** Called before every attempt, retries included. Throw to stop the request; it isn't sent or retried */
  onRequest?: (info: RequestInfo) => void
  /** Called after every attempt, retries included. An error thrown here goes to the caller */
  onResponse?: (info: ResponseInfo) => void
}

export interface CallOptions {
  signal?: AbortSignal
  /** Overrides the client's timeout for this call; 0 waits as long as it takes */
  timeout?: number
}

export interface FieldOptions extends CallOptions {
  /** Field mask: which fields Google returns, and so which billing tier you pay for */
  fields?: string | string[]
}

export class MapsError extends Error {
  override name = 'MapsError'
  constructor(
    message: string,
    /** HTTP status, or 0 when no response arrived */
    readonly status: number,
    /** Google's error status, e.g. INVALID_ARGUMENT or REQUEST_DENIED, or TIMEOUT / NETWORK_ERROR */
    readonly code: string,
    /** The response body, if there was one */
    readonly body?: unknown,
  ) {
    super(message)
  }

  /** Same shape as an axios error's response, for code written against axios-based clients */
  get response(): { status: number; data: unknown } | undefined {
    return this.status ? { status: this.status, data: this.body } : undefined
  }
}

export interface Request {
  method: 'GET' | 'POST'
  url: string
  query?: Record<string, string | number | boolean | undefined>
  body?: unknown
  fields?: string | string[]
  /** v1 APIs take the key in a header; the older JSON APIs take it in the query string */
  keyIn?: 'header' | 'query'
  /** Billing tier of the field mask, passed to onRequest and onResponse */
  sku?: PlacesSku
}

export type Send = <T>(request: Request, call?: CallOptions) => Promise<T>

const retryable = new Set([429, 500, 502, 503, 504])

// gRPC status names Google returns in error.status, by HTTP code, for bodies that don't carry one
const httpCodes: Record<number, string> = {
  400: 'INVALID_ARGUMENT',
  401: 'UNAUTHENTICATED',
  403: 'PERMISSION_DENIED',
  404: 'NOT_FOUND',
  429: 'RESOURCE_EXHAUSTED',
  500: 'INTERNAL',
  503: 'UNAVAILABLE',
  504: 'DEADLINE_EXCEEDED',
}

export const fieldMask = (fields: string | string[]) => (Array.isArray(fields) ? fields.join(',') : fields)

export const withQuery = (url: string, query: Request['query'] = {}) => {
  const params = new URLSearchParams()
  for (const [k, v] of Object.entries(query)) if (v !== undefined) params.set(k, String(v))
  const qs = params.toString()
  return qs ? `${url}?${qs}` : url
}

const parse = (text: string): unknown => {
  try {
    return JSON.parse(text)
  } catch {
    return text
  }
}

const wait = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    if (signal?.aborted) return reject(signal.reason)
    const onAbort = () => {
      clearTimeout(timer)
      reject(signal?.reason)
    }
    // taken off again once the wait is over, so a signal shared across many calls doesn't collect listeners
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    signal?.addEventListener('abort', onAbort, { once: true })
  })

// 250ms, 500ms, 1s... with a little jitter so parallel callers don't retry in step
const backoff = (attempt: number) => 250 * 2 ** attempt + Math.random() * 100

// Longest Retry-After worth waiting for. A quota that clears later than this isn't going to be helped by a retry.
const maxRetryAfter = 30_000

/** Milliseconds from a Retry-After header (seconds or an HTTP date), or undefined when there isn't a usable one */
export const retryAfter = (value: string | null): number | undefined => {
  if (!value) return undefined
  const s = Number(value)
  if (!Number.isNaN(s)) return Math.max(0, s * 1000)
  const date = Date.parse(value)
  return Number.isNaN(date) ? undefined : Math.max(0, date - Date.now())
}

export function createTransport({
  key,
  fetch: f = globalThis.fetch,
  timeout = 10_000,
  retries = 0,
  headers = {},
  onRequest,
  onResponse,
}: ClientOptions): Send {
  if (!key) throw new Error('google-maps-fetch: an API key is required')
  if (typeof f !== 'function') throw new Error('google-maps-fetch: no fetch available; pass one with the fetch option')

  return async function send<T>(request: Request, call: CallOptions = {}): Promise<T> {
    const { method, body, fields, keyIn = 'header', sku } = request
    const url = withQuery(request.url, keyIn === 'query' ? { ...request.query, key } : request.query)
    const shownUrl = withQuery(request.url, request.query)
    const requestHeaders: Record<string, string> = { ...headers }
    if (keyIn === 'header') requestHeaders['X-Goog-Api-Key'] = key
    if (fields !== undefined) requestHeaders['X-Goog-FieldMask'] = fieldMask(fields)
    if (body !== undefined) requestHeaders['Content-Type'] = 'application/json'
    const ms = call.timeout ?? timeout

    for (let attempt = 0; ; attempt++) {
      if (call.signal?.aborted) throw call.signal.reason
      const info: RequestInfo = {
        method,
        url: shownUrl,
        ...(fields !== undefined ? { fields: fieldMask(fields) } : {}),
        attempt,
        ...(sku ? { sku } : {}),
      }
      onRequest?.(info)
      const started = Date.now()
      // set once onResponse has run, so an error it throws reaches the caller instead of counting as a network error
      let reported = false
      const report = (status: number, error?: MapsError) => {
        reported = true
        onResponse?.({ ...info, status, ok: !error, duration: Date.now() - started, ...(error ? { error } : {}) })
      }
      const controller = new AbortController()
      let timedOut = false
      const timer =
        ms > 0
          ? setTimeout(() => {
              timedOut = true
              controller.abort()
            }, ms)
          : undefined
      const onAbort = () => controller.abort()
      call.signal?.addEventListener('abort', onAbort, { once: true })

      let error: MapsError
      let delay: number | undefined
      try {
        const res = await f(url, {
          method,
          headers: requestHeaders,
          body: body === undefined ? undefined : JSON.stringify(body),
          signal: controller.signal,
        })
        const text = await res.text()
        const data = text ? parse(text) : undefined
        if (res.ok) {
          report(res.status)
          return data as T
        }
        // the Routes matrix endpoint answers as an array, errors included; the older JSON APIs put status and error_message at the top
        const payload = (Array.isArray(data) ? data[0] : data) as
          { error?: { message?: string; status?: string }; status?: string; error_message?: string } | undefined
        const e = payload?.error
        error = new MapsError(
          e?.message ?? payload?.error_message ?? `HTTP ${res.status}`,
          res.status,
          e?.status ?? payload?.status ?? httpCodes[res.status] ?? 'UNKNOWN',
          data,
        )
        report(res.status, error)
        if (!retryable.has(res.status)) throw error
        delay = retryAfter(res.headers.get('retry-after'))
        // Google says when to come back; if that's too far off, a retry won't help
        if (delay !== undefined && delay > maxRetryAfter) throw error
      } catch (e) {
        if (e instanceof MapsError || reported) throw e
        // the caller cancelled: don't retry, rethrow their reason
        if (call.signal?.aborted) throw call.signal.reason
        error = timedOut
          ? new MapsError(`google-maps-fetch: no response within ${ms}ms`, 0, 'TIMEOUT')
          : new MapsError(`google-maps-fetch: ${(e as Error)?.message ?? 'network error'}`, 0, 'NETWORK_ERROR', e)
        report(0, error)
      } finally {
        clearTimeout(timer)
        call.signal?.removeEventListener('abort', onAbort)
      }
      if (attempt >= retries) throw error
      await wait(delay ?? backoff(attempt), call.signal)
    }
  }
}
