export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message)
  }
}

function readableError(error: unknown): string {
  if (typeof error === 'string') return error
  if (Array.isArray(error)) return error.map(readableError).join(' ')
  if (error && typeof error === 'object')
    return Object.entries(error)
      .map(
        ([key, value]) =>
          `${key === 'detail' ? '' : `${key}: `}${readableError(value)}`,
      )
      .join(' ')
  return 'Something went wrong. Please try again.'
}

export async function api<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const response = await fetch(`/api/${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...options.headers },
    cache: 'no-store',
  })
  const data = await response.json()
  if (!response.ok)
    throw new ApiError(readableError(data.error ?? data), response.status)
  return data as T
}
