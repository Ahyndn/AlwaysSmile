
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

import { nextTick } from 'vue'

const { merchandiseUrls, apiRequest } = vi.hoisted(() => ({
  merchandiseUrls: {
    floor: '/merchandise/floors/1/',
    products: '/merchandise/products/',
    fixturePlanogram: '/merchandise/fixtures/10/planogram/',
    addFixture: '/merchandise/floors/1/fixtures/add/',
    deleteFixture: '',
    clearFloor: '',
    addFixtureProduct: '',
    updateFixtureProduct: '',
    removeFixtureProduct: '',
    reorderFixtureProducts: '',
    productPricing: '',
    addFixtureComponent: '',
    updateFixtureComponent: '',
    deleteFixtureComponent: '',
  },
  apiRequest: vi.fn(),
}))

vi.mock('./api', () => ({
  merchandiseUrls,

  buildUrl: vi.fn((url: string, ...ids: number[]) => {
    let result = url

    ids.forEach(id => {
      result = result.replace(/999999|888888/, String(id))
    })

    return result
  }),

  apiRequest,
}))

import App from './App.vue'

describe('Fixture floor create and clear integration', () => {
  beforeEach(() => {
    vi.clearAllMocks()

    window.MERCHANDISE_FLOORS = [
      {
        id: 1,
        number: 1,
        name: 'Ground Floor',
      },
    ]

    window.MERCHANDISE_URLS = {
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

    apiRequest.mockImplementation(async (url: string) => {
      if (url === merchandiseUrls.products) {
        return { products: [] }
      }

      if (url === merchandiseUrls.floor) {
        return {
          floor: {
            id: 1,
            name: 'Ground Floor',
            width: 100,
            height: 100,
          },
          rooms: [],
          fixtures: [],
        }
      }

      return { success: true }
    })
  })

  async function mountApp() {
    const wrapper = mount(App)

    await flushPromises()
    await nextTick()

    return wrapper
  }

  it('loads the floor when the application mounts', async () => {
    const wrapper = await mountApp()

    try {
      expect(apiRequest).toHaveBeenCalledWith(
        merchandiseUrls.floor,
      )
    } finally {
      wrapper.unmount()
    }
  })

  it('loads merchandise products when the application mounts', async () => {
    const wrapper = await mountApp()

    try {
      expect(apiRequest).toHaveBeenCalledWith(
        merchandiseUrls.products,
      )
    } finally {
      wrapper.unmount()
    }
  })
})
