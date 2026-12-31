export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

export async function api<T>(
  path: string,
  options: { method?: string; body?: unknown } = {},
): Promise<T> {
  let response: Response
  try {
    response = await fetch(path, {
      method: options.method || 'GET',
      credentials: 'same-origin',
      headers:
        options.body !== undefined
          ? { 'Content-Type': 'application/json' }
          : undefined,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    })
  } catch {
    throw new ApiError(
      'Could not reach the server. Check your connection and try again.',
      0,
    )
  }
  const data = (await response.json().catch(() => null)) as
    | (T & { error?: string })
    | null
  if (!response.ok) {
    throw new ApiError(
      data?.error || 'The request failed. Please try again.',
      response.status,
    )
  }
  if (data === null) {
    throw new ApiError('The server sent an unexpected response.', response.status)
  }
  return data
}

export function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message
  return 'Something went wrong. Please try again.'
}

export const MAX_FILE_BYTES = 1_250_000
export const MAX_FILE_LABEL = '1.2 MB'
export const ACCEPTED_FILE_TYPES = [
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
]
export const ACCEPTED_FILES_ATTR = ACCEPTED_FILE_TYPES.join(',')
export const ACCEPTED_FILES_LABEL = 'PDF, PNG, JPG, WEBP or GIF files up to 1.2 MB'

export type UploadFile = {
  name: string
  mime: string
  data: string
  size: number
}

export async function fileToUpload(file: File): Promise<UploadFile> {
  if (!ACCEPTED_FILE_TYPES.includes(file.type)) {
    throw new Error(
      `${file.name} is not a supported file type. Use ${ACCEPTED_FILES_LABEL}.`,
    )
  }
  if (file.size > MAX_FILE_BYTES) {
    throw new Error(`${file.name} is larger than ${MAX_FILE_LABEL}.`)
  }
  const data = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error(`Could not read ${file.name}.`))
    reader.readAsDataURL(file)
  })
  return { name: file.name, mime: file.type, data, size: file.size }
}

export function refreshBadges(): void {
  window.dispatchEvent(new Event('hh:refresh-badges'))
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (!parts.length) return 'HH'
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase()
  return (parts[0]![0]! + parts[parts.length - 1]![0]!).toUpperCase()
}
