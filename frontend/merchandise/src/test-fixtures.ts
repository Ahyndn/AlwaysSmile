import type { MerchandiseUrls } from './api'

export const testMerchandiseUrls: MerchandiseUrls = {
  floor: '/floor/',
  products: '/products/',
  productPricing: '/pricing/',
  addFixture: '/fixtures/add/',
  deleteFixture: '/fixtures/999999/delete/',
  clearFloor: '/floor/999999/clear/',
  addItem: '/items/add/',
  deleteItem: '/items/999999/delete/',
  exportFloor: '/floor/999999/export/',
  fixturePlanogram: '/fixtures/999999/planogram/',
  addFixtureProduct: '/fixtures/999999/products/add/',
  updateFixtureProduct: '/fixtures/999999/products/888888/update/',
  removeFixtureProduct: '/fixtures/999999/products/888888/remove/',
  reorderFixtureProducts: '/fixtures/999999/products/reorder/',
  fixtureComponents: '/fixtures/999999/components/',
  addFixtureComponent: '/fixtures/999999/components/add/',
  updateFixtureComponent: '/fixtures/999999/components/888888/update/',
  deleteFixtureComponent: '/fixtures/999999/components/888888/delete/',
}
