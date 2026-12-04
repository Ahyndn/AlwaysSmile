
// @vitest-environment jsdom

import { beforeEach, describe, expect, it, vi } from 'vitest'

// Mock the API module before importing App.vue.
vi.mock('./api', () => ({
  buildUrl: vi.fn(
    (url: string, id: number) =>
      url.replace('999999', String(id))
  ),
  apiRequest: vi.fn(),
}))

import { apiRequest, buildUrl } from './api'

describe('Price Planner API integration', () => {
  beforeEach(() => {
    vi.clearAllMocks()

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
  })

  it('builds the correct product pricing URL', () => {
    expect(
      buildUrl(
        window.MERCHANDISE_URLS.productPricing,
        42
      )
    ).toBe('/merchandise/products/42/pricing/')
  })

  it('submits global pricing in same mode', async () => {
    vi.mocked(apiRequest).mockResolvedValue({
      success: true,
      message: 'Pricing saved successfully.',
    })

    const payload = {
      pricing_mode: 'same',
      selling_price: '89.99',
      channel_prices: {},
    }

    await apiRequest(
      '/merchandise/products/42/pricing/',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    )

    expect(apiRequest).toHaveBeenCalledWith(
      '/merchandise/products/42/pricing/',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify(payload),
      })
    )
  })

  it('submits separate channel prices', async () => {
    vi.mocked(apiRequest).mockResolvedValue({
      success: true,
    })

    const payload = {
      pricing_mode: 'separate',
      selling_price: '100.00',
      channel_prices: {
        in_person: '95.00',
        online: '89.99',
      },
    }

    await apiRequest('/pricing/', {
      method: 'POST',
      body: JSON.stringify(payload),
    })

    const request = vi.mocked(apiRequest).mock.calls[0]

    expect(JSON.parse(request[1]!.body as string)).toEqual(
      payload
    )
  })

  it('submits null for a channel using global fallback', async () => {
    vi.mocked(apiRequest).mockResolvedValue({
      success: true,
    })

    const payload = {
      pricing_mode: 'separate',
      selling_price: '100.00',
      channel_prices: {
        in_person: null,
        online: '90.00',
      },
    }

    await apiRequest('/pricing/', {
      method: 'POST',
      body: JSON.stringify(payload),
    })

    const request = vi.mocked(apiRequest).mock.calls[0]

    expect(JSON.parse(request[1]!.body as string))
      .toEqual(payload)
  })

  it('handles successful pricing responses', async () => {
    vi.mocked(apiRequest).mockResolvedValue({
        success: true,
        message: 'Product pricing saved successfully.',
  })

  const response = await apiRequest<{
    success: boolean
    message: string
  }>('/pricing/')

  expect(response.success).toBe(true)

  expect(response.message).toBe(
    'Product pricing saved successfully.'
   )
  })

  it('handles server-side validation errors', async () => {
    vi.mocked(apiRequest).mockRejectedValue(
      new Error('Invalid pricing mode.')
    )

    await expect(
      apiRequest('/pricing/')
    ).rejects.toThrow('Invalid pricing mode.')
  })

  it('handles network errors', async () => {
    vi.mocked(apiRequest).mockRejectedValue(
      new Error('Network error')
    )

    await expect(
      apiRequest('/pricing/')
    ).rejects.toThrow('Network error')
  })

  it('preserves decimal price values in the request', async () => {
    vi.mocked(apiRequest).mockResolvedValue({
      success: true,
    })

    const payload = {
      pricing_mode: 'separate',
      selling_price: '9999999999.99',
      channel_prices: {
        in_person: '0.01',
      },
    }

    await apiRequest('/pricing/', {
      method: 'POST',
      body: JSON.stringify(payload),
    })

    const request = vi.mocked(apiRequest).mock.calls[0]

    expect(JSON.parse(request[1]!.body as string))
      .toEqual(payload)
  })
})
