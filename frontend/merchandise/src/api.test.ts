
 // @vitest-environment jsdom

import {
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'

let buildUrl: typeof import('./api').buildUrl
let apiRequest: typeof import('./api').apiRequest

beforeAll(async () => {
  window.MERCHANDISE_URLS = {
    floor: '',
    products: '',
    productPricing: '/merchandise/products/999999/pricing/',
    addFixture: '',
    deleteFixture: '',
    clearFloor: '',
    addItem: '',
    deleteItem: '',
    exportFloor: '',
    fixturePlanogram: '',
    addFixtureProduct: '',
    updateFixtureProduct: '',
    removeFixtureProduct: '',
    reorderFixtureProducts: '',
    fixtureComponents: '',
    addFixtureComponent: '',
    updateFixtureComponent: '',
    deleteFixtureComponent: '',
  }

  const api = await import('./api')

  buildUrl = api.buildUrl
  apiRequest = api.apiRequest
})

beforeEach(() => {
  vi.restoreAllMocks()
})

describe('Merchandise API', () => {
  it('replaces product ID in pricing URL', () => {
    expect(
      buildUrl(
        window.MERCHANDISE_URLS.productPricing,
        42
      )
    ).toBe('/merchandise/products/42/pricing/')
  })

  it('sends JSON requests with correct headers', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      status: 200,
      ok: true,
      headers: {
        get: () => 'application/json',
      },
      json: async () => ({
        success: true,
        message: 'Pricing saved successfully.',
      }),
    })

    vi.stubGlobal('fetch', fetchMock)

    const result = await apiRequest<{
      success: boolean
    }>('/pricing/', {
      method: 'POST',
      body: JSON.stringify({
        pricing_mode: 'same',
        selling_price: '89.99',
      }),
    })

    expect(result.success).toBe(true)

    const [, options] = fetchMock.mock.calls[0]

    expect(options.method).toBe('POST')
    expect(options.credentials).toBe('same-origin')
    expect(options.headers.get('Content-Type')).toContain(
      'application/json'
    )
    expect(options.headers.get('Accept')).toBe(
      'application/json'
    )
  })

  it('handles successful empty responses', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        status: 204,
        ok: true,
        headers: {
          get: () => null,
        },
      })
    )

    const result = await apiRequest<void>('/pricing/')

    expect(result).toBeUndefined()
  })

  it('propagates server errors', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        status: 400,
        ok: false,
        headers: {
          get: () => 'application/json',
        },
        json: async () => ({
          error: 'Invalid pricing mode.',
        }),
      })
    )

    await expect(
      apiRequest('/pricing/', {
        method: 'POST',
        body: JSON.stringify({}),
      })
    ).rejects.toThrow('Invalid pricing mode.')
  })
})
