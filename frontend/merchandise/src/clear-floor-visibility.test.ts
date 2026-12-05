
// @vitest-environment jsdom

import {
  describe,
  it,
  expect,
  vi,
  beforeEach,
  afterEach,
} from 'vitest'

import {
  mount,
  flushPromises,
} from '@vue/test-utils'

import { nextTick } from 'vue'

// Mock API configuration
const { merchandiseUrls } = vi.hoisted(() => ({
  merchandiseUrls: {
    floor: '/merchandise/floors/999999/',
    products: '/merchandise/products/',
    productPricing: '/merchandise/products/999999/pricing/',
    addFixture: '',
    deleteFixture: '',
    clearFloor: '/merchandise/floors/999999/clear/',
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
  },
}))

vi.mock('./api', () => ({
  merchandiseUrls,

  buildUrl: vi.fn((url: string, id: number) =>
    url.replace('999999', String(id))
  ),

  apiRequest: vi.fn(),
}))

// Configure floor data before importing App.vue
;(globalThis as any).MERCHANDISE_FLOORS = [
  {
    id: 1,
    number: 1,
    name: 'Ground Floor',
  },
  {
    id: 2,
    number: 2,
    name: 'First Floor',
  },
]

import { apiRequest } from './api'
import App from './App.vue'

describe('Clear Floor Button Visibility', () => {
  let wrapper: ReturnType<typeof mount> | undefined

  beforeEach(() => {
    vi.clearAllMocks()

    vi.mocked(apiRequest).mockImplementation(
      async (url: string) => {
        if (url === merchandiseUrls.products) {
          return {
            products: [],
          } as never
        }

        return {
          floor: {
            id: 1,
            name: 'Ground Floor',
            width: 100,
            height: 100,
          },
          rooms: [],
          fixtures: [],
        } as never
      }
    )
  })

  afterEach(() => {
    wrapper?.unmount()
    wrapper = undefined
  })

  async function mountApp() {
    wrapper = mount(App)

    await flushPromises()
    await nextTick()

    return wrapper
  }

  it('displays the Clear Floor button in the Architectural Floor Plan section', async () => {
    const component = await mountApp()

    const architecturalSection = component
      .findAll('section')
      .find(section =>
        section.text().includes('Architectural Floor Plan')
      )

    expect(architecturalSection).toBeDefined()

    const clearFloorButton = architecturalSection!
      .findAll('button')
      .find(button =>
        button.text().trim() === 'Clear Floor'
      )

    expect(clearFloorButton).toBeDefined()
    expect(clearFloorButton!.exists()).toBe(true)
    expect(clearFloorButton!.isVisible()).toBe(true)
  })

  it('displays the selected floor in the floor selector', async () => {
    const component = await mountApp()

    const floorSelector = component.find(
      'select[aria-label="Select floor"]'
    )

    expect(floorSelector.exists()).toBe(true)

    expect(
      (floorSelector.element as HTMLSelectElement).value
    ).toBe('1')

    expect(floorSelector.text()).toContain('Ground Floor')
    expect(floorSelector.text()).toContain('First Floor')
  })
})
