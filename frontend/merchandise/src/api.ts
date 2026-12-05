
export interface MerchandiseUrls {
  floor: string
  products: string
  productPricing: string
  addFixture: string
  deleteFixture: string
  clearFloor: string
  addItem: string
  deleteItem: string
  exportFloor: string
  fixturePlanogram: string
  addFixtureProduct: string
  updateFixtureProduct: string
  removeFixtureProduct: string
  reorderFixtureProducts: string
  fixtureComponents: string
  addFixtureComponent: string
  updateFixtureComponent: string
  deleteFixtureComponent: string
}

export interface MerchandiseFloorOption {
  id: number
  number: number
  name: string
}

declare global {
  interface Window {
    MERCHANDISE_URLS: MerchandiseUrls
    MERCHANDISE_FLOORS?: MerchandiseFloorOption[]
  }
}

function getCsrfToken(): string | null {
  const cookie = document.cookie
    .split('; ')
    .find(row => row.startsWith('csrftoken='))

  return cookie
    ? decodeURIComponent(cookie.split('=').slice(1).join('='))
    : null
}

export function buildUrl(
  template: string,
  ...ids: number[]
): string {
  const placeholders = ['999999', '888888']
  let result = template

  ids.forEach((id, index) => {
    const placeholder = placeholders[index]

    if (placeholder) {
      result = result.replaceAll(
        placeholder,
        encodeURIComponent(String(id))
      )
    }
  })

  return result
}

export async function apiRequest<T>(
  url: string,
  options: RequestInit = {}
): Promise<T> {
  const method = (options.method ?? 'GET').toUpperCase()

  const headers = new Headers(options.headers)

  headers.set('Accept', 'application/json')
  headers.set('X-Requested-With', 'XMLHttpRequest')

  if (options.body instanceof URLSearchParams) {
    headers.set('Content-Type', 'application/x-www-form-urlencoded;charset=UTF-8')
  } else if (options.body && !(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }

  if (!['GET', 'HEAD', 'OPTIONS', 'TRACE'].includes(method)) {
    const csrfToken = getCsrfToken()

    if (csrfToken) {
      headers.set('X-CSRFToken', csrfToken)
    }
  }

  const response = await fetch(url, {
    ...options,
    method,
    headers,
    credentials: 'same-origin',
  })

  if (response.status === 204) {
    return undefined as T
  }

  const contentType = response.headers.get('content-type') ?? ''

  const data = contentType.includes('application/json')
    ? await response.json()
    : await response.text()

  if (!response.ok) {
    const message =
      typeof data === 'object' && data !== null
        ? data.detail ?? data.error ?? JSON.stringify(data)
        : data

    throw new Error(
      `Request failed (${response.status}): ${message}`
    )
  }

  return data as T
}

export const merchandiseUrls = window.MERCHANDISE_URLS
