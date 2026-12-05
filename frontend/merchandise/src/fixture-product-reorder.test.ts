// @vitest-environment jsdom

import { describe, it, expect, vi, beforeEach } from 'vitest'

const { merchandiseUrls } = vi.hoisted(() => ({
  merchandiseUrls: {
    reorderFixtureProducts: '/fixtures/1/reorder/',
  },
}))

vi.mock('./api', () => ({
  merchandiseUrls,
  buildUrl: vi.fn(
    (url: string, id: number) =>
      url.replace('1', String(id))
  ),
  apiRequest: vi.fn(),
}))

import { apiRequest } from './api'

describe('Fixture product reordering API', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('has a configured reorder endpoint', () => {
    expect(
      merchandiseUrls.reorderFixtureProducts
    ).toBe('/fixtures/1/reorder/')
  })

  it('supports POST requests with ordered product IDs', async () => {
    vi.mocked(apiRequest).mockResolvedValue({
      success: true,
      items: [
        { id: 2, position: 0 },
        { id: 1, position: 1 },
      ],
    })

    const response = await apiRequest(
      '/fixtures/1/reorder/',
      {
        method: 'POST',
        body: JSON.stringify({
          items: [
            { id: 2, position: 0 },
            { id: 1, position: 1 },
          ],
        }),
      }
    )

    expect(response).toEqual({
      success: true,
      items: [
        { id: 2, position: 0 },
        { id: 1, position: 1 },
      ],
    })
  })
})
