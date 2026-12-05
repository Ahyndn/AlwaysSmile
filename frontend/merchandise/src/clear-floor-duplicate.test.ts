
// @vitest-environment jsdom

import {
  describe,
  it,
  expect,
  vi,
  beforeEach,
} from 'vitest'

import {
  mount,
  flushPromises,
} from '@vue/test-utils'

import App from './App.vue'
import { apiRequest } from './api'
import { testMerchandiseUrls } from './test-fixtures'

const { merchandiseUrls } = vi.hoisted(() => ({
  merchandiseUrls: {
    floor: '/merchandise/floors/999999/',
    products: '/merchandise/products/',
    clearFloor: '/merchandise/floors/999999/clear/',
  },
}))

vi.mock('./api', () => ({
  merchandiseUrls,

  buildUrl: vi.fn((url: string, id: number) =>
    url.replace('999999', String(id))
  ),

  apiRequest: vi.fn(),
}))

describe('Clear Floor Duplicate Submission', () => {
  beforeEach(() => {
    vi.clearAllMocks()

    window.MERCHANDISE_URLS = {
         ...testMerchandiseUrls,
        floor: '/merchandise/floor/',
        products: '/merchandise/products/',
        productPricing: '/merchandise/products/999999/pricing/',
        addFixture: '/merchandise/fixtures/add/',
        deleteFixture: '/merchandise/fixtures/999999/delete/',
        clearFloor: '/merchandise/floor/999999/clear/',
        addItem: '/merchandise/floor/999999/items/add/',
        deleteItem: '/merchandise/floor/items/999999/delete/',
        exportFloor: '/merchandise/floor/999999/export/',
        fixturePlanogram: '/merchandise/fixtures/999999/planogram/',
        addFixtureProduct: '/merchandise/fixtures/999999/products/add/',
        updateFixtureProduct: '/merchandise/fixtures/products/999999/update/',
        removeFixtureProduct: '/merchandise/fixtures/products/999999/remove/',
        reorderFixtureProducts: '/merchandise/fixtures/999999/products/reorder/',
        fixtureComponents: '/merchandise/fixtures/999999/components/',
        addFixtureComponent: '/merchandise/fixtures/999999/components/add/',
        updateFixtureComponent: '/merchandise/fixtures/components/999999/update/',
        deleteFixtureComponent: '/merchandise/fixtures/components/999999/delete/',
    }

    window.MERCHANDISE_FLOORS = [
      {
        id: 1,
        number: 1,
        name: 'Test Floor',
      },
    ]

    vi.stubGlobal(
      'confirm',
      vi.fn().mockReturnValue(true)
    )

    vi.mocked(apiRequest).mockImplementation(
      async (url: string) => {
        if (url === merchandiseUrls.products) {
          return { products: [] } as never
        }

        if (url === '/merchandise/floors/1/') {
          return {
            floor: {
              id: 1,
              name: 'Test Floor',
              width: 100,
              height: 100,
            },
            rooms: [],
            fixtures: [],
          } as never
        }

        return {} as never
      }
    )
  })

  it('prevents duplicate clear requests while the first request is pending', async () => {
    let resolveClear!: (value: unknown) => void

    const pendingClear = new Promise(resolve => {
      resolveClear = resolve
    })

    vi.mocked(apiRequest).mockImplementation(
      async (url: string) => {
        if (url === merchandiseUrls.products) {
          return { products: [] } as never
        }

        if (url === '/merchandise/floors/1/') {
          return {
            floor: {
              id: 1,
              name: 'Test Floor',
              width: 100,
              height: 100,
            },
            rooms: [],
            fixtures: [],
          } as never
        }

        if (url === '/merchandise/floors/1/clear/') {
          return pendingClear as never
        }

        return {} as never
      }
    )

    const wrapper = mount(App)

    try {
      await flushPromises()

      const getClearButton = () =>
        wrapper.findAll('button').find(
          button => button.text().trim() === 'Clear Floor' ||
            button.text().trim() === 'Clearing...'
        )

      const clearButton = getClearButton()

      expect(clearButton).toBeDefined()

      await clearButton!.trigger('click')

      await flushPromises()

      expect(window.confirm).toHaveBeenCalledTimes(1)

      const pendingButton = getClearButton()

      expect(pendingButton).toBeDefined()
      expect(pendingButton!.text()).toContain('Clearing...')
      expect(pendingButton!.attributes('disabled')).toBeDefined()

      // Attempt another click while the first request is pending.
      await pendingButton!.trigger('click')

      const clearRequests = vi.mocked(apiRequest).mock.calls.filter(
        call => call[0] === '/merchandise/floors/1/clear/'
      )

      expect(clearRequests).toHaveLength(1)

      expect(window.confirm).toHaveBeenCalledTimes(1)

      resolveClear({
        success: true,
        message: 'Floor cleared successfully.',
      })

      await flushPromises()

      expect(
        vi.mocked(apiRequest).mock.calls.filter(
          call => call[0] === '/merchandise/floors/1/clear/'
        )
      ).toHaveLength(1)

      expect(getClearButton()!.text()).toBe('Clear Floor')
    } finally {
      // Ensure the pending promise cannot leak into another test.
      resolveClear({
        success: true,
        message: 'Floor cleared successfully.',
      })

      await flushPromises()

      wrapper.unmount()
      vi.unstubAllGlobals()
    }
  })
})
