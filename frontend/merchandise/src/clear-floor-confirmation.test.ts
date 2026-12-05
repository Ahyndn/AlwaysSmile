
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
    floor: '/merchandise/floors/1/',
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

describe('Clear Floor Confirmation', () => {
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
      vi.fn().mockReturnValue(false)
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
            fixtures: [
              {
                id: 10,
                name: 'Test Fixture',
                type: 'shelf',
                x: 10,
                y: 10,
                width: 20,
                depth: 10,
                room_id: null,
              },
            ],
          } as never
        }

        return {} as never
      }
    )
  })

  it('does not clear the floor when confirmation is cancelled', async () => {
    const wrapper = mount(App)

    try {
      await flushPromises()

      const clearButton = wrapper.findAll('button').find(
        button => button.text().trim() === 'Clear Floor'
      )

      expect(clearButton).toBeDefined()

      await clearButton!.trigger('click')

      await flushPromises()

      expect(window.confirm).toHaveBeenCalled()

      expect(apiRequest).not.toHaveBeenCalledWith(
        expect.stringContaining('/clear/'),
        expect.anything()
      )

      expect(wrapper.text()).toContain('Test Floor')

      expect(wrapper.text()).toContain('Test Fixture')
    } finally {
      wrapper.unmount()
      vi.unstubAllGlobals()
    }
  })
})
