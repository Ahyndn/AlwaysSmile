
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

const { merchandiseUrls } = vi.hoisted(() => ({
  merchandiseUrls: {
    floor: '',
    products: '/merchandise/products/',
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
  },
}))

vi.mock('./api', () => ({
  merchandiseUrls,

  buildUrl: vi.fn((url: string, id: number) =>
    url.replace('999999', String(id))
  ),

  apiRequest: vi.fn(),
}))

import { apiRequest } from './api'
import App from './App.vue'

describe('Price Planner UI', () => {
  beforeEach(() => {
    vi.clearAllMocks()

    window.MERCHANDISE_URLS = { ...merchandiseUrls }

    vi.mocked(apiRequest).mockImplementation(async (url: string) => {
      if (url === merchandiseUrls.products) {
        return {
          products: [
            {
              id: 1,
              external_id: 9001,
              title: 'Test Product',
              category: 'Electronics',
              price: '100.00',
              stock: 10,
              sales_channels: ['in_person', 'online'],
              pricing_mode: 'same',
              selling_price: '89.99',
              effective_price: '89.99',
              actual_discount_percentage: '10.01',
              channel_price_overrides: {},
            },
          ],
        } as never
      }

      if (url === '/merchandise/products/1/pricing/') {
        return {
          success: true,
          product_id: 1,
          pricing_mode: 'same',
          selling_price: '89.99',
          effective_price: '89.99',
          message: 'Pricing saved successfully.',
        } as never
      }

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
    })
  })

  async function mountPlanner() {
    const wrapper = mount(App)

    await flushPromises()
    await nextTick()

    return wrapper
  }

  function getSaveButton(wrapper: ReturnType<typeof mount>) {
    return wrapper.findAll('button').find(
      button => button.text().includes('Save Pricing')
    )!
  }

  it('renders the price planner when a pricing draft exists', async () => {
    const wrapper = await mountPlanner()

    try {
      expect(wrapper.text()).toContain('Test Product')
      expect(wrapper.text()).toContain('Price Planner')
    } finally {
      wrapper.unmount()
    }
  })

  it('contains the expected pricing arrangement options', async () => {
    const wrapper = await mountPlanner()

    try {
      const options = wrapper.findAll('option')

      expect(options).toHaveLength(2)

      expect(
        options.find(option => option.element.value === 'same')
          ?.text().trim()
      ).toBe('Same price across channels')

      expect(
        options.find(option => option.element.value === 'separate')
          ?.text().trim()
      ).toBe('Different prices by channel')
    } finally {
      wrapper.unmount()
    }
  })

  it('saves global pricing successfully', async () => {
    const wrapper = await mountPlanner()

    try {
      const globalInput = wrapper.find(
        'input[placeholder="Use API discounted price"]'
      )

      await globalInput.setValue('79.99')
      await getSaveButton(wrapper).trigger('click')

      await flushPromises()

      const pricingCall = vi.mocked(apiRequest).mock.calls.find(
        call => call[0] === '/merchandise/products/1/pricing/'
      )

      expect(pricingCall).toBeDefined()

      expect(
        JSON.parse(pricingCall![1]!.body as string)
      ).toEqual({
        pricing_mode: 'same',
        selling_price: '79.99',
        channel_prices: {},
      })

      expect(wrapper.text()).toContain(
        'Pricing saved successfully.'
      )
    } finally {
      wrapper.unmount()
    }
  })

  it('saves separate channel prices successfully', async () => {
    const wrapper = await mountPlanner()

    try {
      const pricingModeSelect = wrapper.findAll('select').find(
  select => select.find('option[value="same"]').exists()
)

expect(pricingModeSelect).toBeDefined()
await pricingModeSelect!.setValue('separate')

      const globalInput = wrapper.find(
        'input[placeholder="Use API discounted price"]'
      )

      await globalInput.setValue('100.00')

      const channelInputs = wrapper.findAll(
        'input[placeholder="Use global fallback price"]'
      )

      expect(channelInputs).toHaveLength(2)

      await channelInputs[0].setValue('95.00')
      await channelInputs[1].setValue('89.99')

      await getSaveButton(wrapper).trigger('click')

      await flushPromises()

      const pricingCall = vi.mocked(apiRequest).mock.calls.find(
        call => call[0] === '/merchandise/products/1/pricing/'
      )

      expect(pricingCall).toBeDefined()

      expect(
        JSON.parse(pricingCall![1]!.body as string)
      ).toEqual({
        pricing_mode: 'separate',
        selling_price: '100.00',
        channel_prices: {
          in_person: '95.00',
          online: '89.99',
        },
      })

      expect(wrapper.text()).toContain(
        'Pricing saved successfully.'
      )
    } finally {
      wrapper.unmount()
    }
  })

  it('submits null for a blank channel price', async () => {
    const wrapper = await mountPlanner()

    try {
      const pricingModeSelect = wrapper.findAll('select').find(
  select => select.find('option[value="same"]').exists()
)

expect(pricingModeSelect).toBeDefined()
await pricingModeSelect!.setValue('separate')

      const channelInputs = wrapper.findAll(
        'input[placeholder="Use global fallback price"]'
      )

      await channelInputs[1].setValue('90.00')

      await getSaveButton(wrapper).trigger('click')

      await flushPromises()

      const pricingCall = vi.mocked(apiRequest).mock.calls.find(
        call => call[0] === '/merchandise/products/1/pricing/'
      )

      expect(pricingCall).toBeDefined()

      expect(
        JSON.parse(pricingCall![1]!.body as string)
      ).toEqual({
        pricing_mode: 'separate',
        selling_price: '89.99',
        channel_prices: {
          in_person: null,
          online: '90.00',
        },
      })
    } finally {
      wrapper.unmount()
    }
  })

  it('rejects invalid global prices without calling the API', async () => {
    const wrapper = await mountPlanner()

    try {
      const globalInput = wrapper.find(
        'input[placeholder="Use API discounted price"]'
      )

      await globalInput.setValue('-10')

      await getSaveButton(wrapper).trigger('click')

      await flushPromises()

      expect(
        wrapper.text()
      ).toContain(
        'Enter a valid global price with no more than two decimal places.'
      )

      expect(
        vi.mocked(apiRequest).mock.calls.some(
          call => call[0] === '/merchandise/products/1/pricing/'
        )
      ).toBe(false)
    } finally {
      wrapper.unmount()
    }
  })

  it('displays pricing errors returned by the API', async () => {
    const wrapper = await mountPlanner()

    try {
      vi.mocked(apiRequest).mockImplementation(
        async (url: string) => {
          if (url === merchandiseUrls.products) {
            return {
              products: [
                {
                  id: 1,
                  title: 'Test Product',
                  category: 'Electronics',
                  price: '100.00',
                  stock: 10,
                  sales_channels: ['in_person', 'online'],
                  pricing_mode: 'same',
                  selling_price: '89.99',
                },
              ],
            } as never
          }

          if (url === '/merchandise/products/1/pricing/') {
            return {
              success: false,
              error: 'Invalid pricing mode.',
            } as never
          }

          return {} as never
        }
      )

      const globalInput = wrapper.find(
        'input[placeholder="Use API discounted price"]'
      )

      await globalInput.setValue('79.99')

      await getSaveButton(wrapper).trigger('click')

      await flushPromises()

      expect(wrapper.text()).toContain(
        'Invalid pricing mode.'
      )
    } finally {
      wrapper.unmount()
    }
  })

  it('preserves the API discounted price when global price is blank', async () => {
    const wrapper = await mountPlanner()

    try {
      const globalInput = wrapper.find(
        'input[placeholder="Use API discounted price"]'
      )

      await globalInput.setValue('')

      await getSaveButton(wrapper).trigger('click')

      await flushPromises()

      const pricingCall = vi.mocked(apiRequest).mock.calls.find(
        call => call[0] === '/merchandise/products/1/pricing/'
      )

      expect(pricingCall).toBeDefined()

      expect(
        JSON.parse(pricingCall![1]!.body as string).selling_price
      ).toBeNull()
    } finally {
      wrapper.unmount()
    }
  })
})
