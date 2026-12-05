
<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { apiRequest, merchandiseUrls, buildUrl } from './api'
import type { MerchandiseFloorOption } from './api'

interface Product {
  id: number
  external_id?: number | null

  title: string
  description?: string

  category: string
  brand?: string | null

  sku?: string | null
  barcode?: string | null

  thumbnail?: string | null

  // Original API pricing
  price: number | string
  original_price?: number | string

  // Discount pricing
  api_discount_percentage?: number | string
  api_discount_price?: number | string

  // AlwaysSmile pricing
  selling_price?: number | string | null
  effective_price?: number | string
  actual_discount_percentage?: number | string

  // Physical dimensions
  weight?: number | string
  width?: number | string
  height?: number | string
  depth?: number | string

  // Inventory
  stock: number
  available?: boolean

  // Sales channels
  sales_channels?: string[]
  is_available_in_store?: boolean
  is_available_online?: boolean
  is_available_mobile?: boolean

  // Price Planner
  pricing_mode?: 'same' | 'separate'

  channel_pricing?: {
    in_person: string
    online: string
    mobile: string
  }

  channel_price_overrides?: Record<string, string>
}

interface FixtureActionResponse {
  success: boolean
  error?: string
  message?: string
}

interface PlanogramItem {
  id: number
  planogram_id: number

  product_id: number
  external_id?: string | null

  title: string
  sku: string
  barcode: string

  category: string
  brand: string

  price: string
  total_price: string

  weight: number
  width: number
  height: number
  depth: number

  thumbnail: string | null
  stock: number

  quantity: number
  facings: number
  position: number
  shelf_id: number | null
  component_id: number | null

  sales_channels: string[]
  is_available_online: boolean
  is_available_in_store: boolean
}

interface PlanogramShelf {
  id: number
  name: string
  width: string
  depth: string
  height: string
  position: number
  items: PlanogramItem[]
}

interface FixturePlanogram {
  success: boolean
  fixture: {
    id: number
    name: string
    type: string
    width: string
    depth: string
  }
  planogram_id: number | null
  components: Array<{
    id: number
    name: string
    type: string
    width: string
    depth: string
    height: string
    position: number
  }>
  total_components: number
  shelves: PlanogramShelf[]
  total_shelves: number
  items: PlanogramItem[]
  unassigned_items: PlanogramItem[]
  total_items: number
}

const planogramData = ref<FixturePlanogram | null>(null)
const planogramLoading = ref(false)

// Fixture product controls

const fixtureQuantities = ref<Record<number, number>>({})
const fixtureFacings = ref<Record<number, number>>({})

const addingProductId = ref<number | null>(null)

const editingQuantity = ref<Record<number, number>>({})
const editingFacings = ref<Record<number, number>>({})
const updatingItemId = ref<number | null>(null)
const removingItemId = ref<number | null>(null)

interface FloorData {
  floor: {
    id: number
    name: string
    width: number
    height: number
  }
  rooms: Array<{
    id: number
    name: string
    x: number
    y: number
    width: number
    height: number
    color: string
  }>
  fixtures: Array<{
    id: number
    name: string
    type: string
    x: number
    y: number
    width: number
    depth: number
    room_id: number | null
  }>
}

const floors: MerchandiseFloorOption[] =
  window.MERCHANDISE_FLOORS ?? []

const selectedFloorId = ref<number | null>(
  floors[0]?.id ?? null
)

const floorData = ref<FloorData | null>(null)
const floorLoading = ref(false)
const floorError = ref('')
const selectedFixture = ref<number | null>(null)

const clearingFloor = ref(false)

async function clearSelectedFloor() {
  const floorId = selectedFloorId.value

  if (!floorId || clearingFloor.value) return

  const confirmed = window.confirm(
    'Are you sure you want to clear all fixtures and planogram data from this floor?'
  )

  if (!confirmed) return

  clearingFloor.value = true
  floorError.value = ''

  try {
    const url = buildUrl(
      merchandiseUrls.clearFloor,
      floorId
    )

    const response = await apiRequest<FixtureActionResponse>(
      url,
      { method: 'POST' }
    )

    if (!response.success) {
      throw new Error(
        response.error || 'Unable to clear floor.'
      )
    }

    await loadFloor()

  } catch (err) {
    floorError.value = err instanceof Error
      ? err.message
      : 'Unable to clear floor.'
  } finally {
    clearingFloor.value = false
  }
}

async function loadFloor() {
  ++planogramRequestId

  if (!selectedFloorId.value) return

  floorLoading.value = true
  floorError.value = ''
  selectedFixture.value = null
  planogramData.value = null

  try {
    const url = buildUrl(
      merchandiseUrls.floor,
      selectedFloorId.value
    )

    floorData.value = await apiRequest<FloorData>(url)
  } catch (err) {
    floorError.value = err instanceof Error
      ? err.message
      : 'Unable to load floor.'
  } finally {
    floorLoading.value = false
  }
}

let planogramRequestId = 0

async function selectFixture(id: number) {
  const requestId = ++planogramRequestId

  selectedFixture.value = id
  planogramData.value = null
  planogramLoading.value = true
  floorError.value = ''

  try {
    const url = buildUrl(
      merchandiseUrls.fixturePlanogram,
      id
    )

    const response = await apiRequest<FixturePlanogram>(url)

    if (requestId !== planogramRequestId) return

    if (!response.success) {
      throw new Error('Unable to retrieve fixture planogram.')
    }

    planogramData.value = response
    initializeEditingState(response)

  } catch (err) {
    if (requestId !== planogramRequestId) return

    floorError.value = err instanceof Error
      ? err.message
      : 'Unable to load fixture planogram.'

  } finally {
    if (requestId === planogramRequestId) {
      planogramLoading.value = false
    }
  }
}


// Universal fixture component editor

const componentTypes = [
  { value: "shelf", label: "Shelf" },
  { value: "rail", label: "Hanging rail" },
  { value: "surface", label: "Display surface" },
  { value: "compartment", label: "Compartment" },
]

const componentDraft = ref({
  id: null as number | null,
  name: "",
  type: "shelf",
  width: "1.20",
  depth: "0.30",
  height: "0.05",
  position: 0,
})

const componentSaving = ref(false)
const deletingComponentId = ref<number | null>(null)
const componentError = ref("")

function resetComponentDraft() {
  componentDraft.value = {
    id: null,
    name: "",
    type: "shelf",
    width: "1.20",
    depth: "0.30",
    height: "0.05",
    position: planogramData.value?.components.length ?? 0,
  }
}

function editFixtureComponent(
  component: FixturePlanogram["components"][number]
) {
  componentError.value = ""

  componentDraft.value = {
    id: component.id,
    name: component.name,
    type: component.type,
    width: component.width,
    depth: component.depth,
    height: component.height,
    position: component.position,
  }
}

async function saveFixtureComponent() {
  const fixtureId = selectedFixture.value
  if (!fixtureId || componentSaving.value) return

  const draft = componentDraft.value

  // Component names are optional.
  // The backend generates a default name when omitted.

  // if (!draft.name.trim()) {
  //  componentError.value = "Enter a component name."
  //  return
  // }

  for (const field of ["width", "depth", "height"] as const) {
    const value = Number(draft[field])

    if (!Number.isFinite(value) || value < 0) {
      componentError.value = `Enter a valid ${field}.`
      return
    }
  }

  componentSaving.value = true
  componentError.value = ""

  try {
    const url = draft.id
      ? buildUrl(
          merchandiseUrls.updateFixtureComponent,
          fixtureId,
          draft.id
        )
      : buildUrl(
          merchandiseUrls.addFixtureComponent,
          fixtureId
        )

    const response = await apiRequest<FixtureActionResponse>(
      url,
      {
        method: "POST",
        body: JSON.stringify({
          name: draft.name.trim() || undefined,
          type: draft.type,
          width: draft.width,
          depth: draft.depth,
          height: draft.height,
          position: Number(draft.position),
        }),
      }
    )

    if (!response.success) {
      throw new Error(response.error || "Unable to save component.")
    }

    resetComponentDraft()
    await selectFixture(fixtureId)

  } catch (error) {
    componentError.value = error instanceof Error
      ? error.message
      : "Unable to save component."
  } finally {
    componentSaving.value = false
  }
}

async function deleteFixtureComponent(componentId: number) {
  const fixtureId = selectedFixture.value

  if (!fixtureId || deletingComponentId.value !== null) return

  if (!window.confirm(
    "Delete this fixture component? Assigned products must be reassigned first."
  )) return

  deletingComponentId.value = componentId
  componentError.value = ""

  try {
    const url = buildUrl(
      merchandiseUrls.deleteFixtureComponent,
      fixtureId,
      componentId
    )

    const response = await apiRequest<FixtureActionResponse>(
      url,
      { method: "POST" }
    )

    if (!response.success) {
      throw new Error(response.error || "Unable to delete component.")
    }

    if (componentDraft.value.id === componentId) {
      resetComponentDraft()
    }

    await selectFixture(fixtureId)

  } catch (error) {
    componentError.value = error instanceof Error
      ? error.message
      : "Unable to delete component."
  } finally {
    deletingComponentId.value = null
  }
}


const editingShelf = ref<Record<number, number | null>>({})
const editingComponent = ref<Record<number, number | null>>({})

function initializeEditingState(data: FixturePlanogram) {
  const quantities: Record<number, number> = {}
  const facings: Record<number, number> = {}
  const shelves: Record<number, number | null> = {}
  const components: Record<number, number | null> = {}

  for (const item of data.items) {
    quantities[item.id] = item.quantity
    facings[item.id] = item.facings
    shelves[item.id] = item.shelf_id
    components[item.id] = item.component_id
  }

  editingQuantity.value = quantities
  editingFacings.value = facings
  editingShelf.value = shelves
  editingComponent.value = components
}

const products = ref<Product[]>([])
const search = ref('')
const selectedCategory = ref('All')
const loading = ref(false)
const error = ref('')

interface ProductPricingDraft {
  pricing_mode: 'same' | 'separate'
  selling_price: string
  channel_prices: Record<string, string>
}

const pricingDrafts = ref<
  Record<number, ProductPricingDraft>
>({})

const savingPricingProductId = ref<number | null>(null)
const pricingSuccess = ref<Record<number, string>>({})
const pricingErrors = ref<Record<number, string>>({})

const categories = computed<string[]>(() => [
  'All',
  ...new Set(products.value.map(p => p.category).filter(Boolean))
])

// Django handles text searching.
// Vue only applies the selected category filter.
const filteredProducts = computed(() => {
  if (selectedCategory.value === 'All') {
    return products.value
  }

  return products.value.filter(
    p => p.category === selectedCategory.value
  )
})

const componentGroups = computed(() => {
  if (!planogramData.value) return []

  return planogramData.value.components.map(component => ({
    ...component,
    items: planogramData.value!.items.filter(
      item => item.component_id === component.id
    ),
  }))
})

const unassignedComponentItems = computed(() => {
  if (!planogramData.value) return []

  return planogramData.value.items.filter(
    item => item.component_id === null
  )
})

function formatPrice(value: number | string | null | undefined): string {
  const amount = Number(value ?? 0)

  if (!Number.isFinite(amount)) {
    return '0.00'
  }

  return amount.toFixed(2)
}


let productsRequestId = 0

async function loadProducts() {
  const requestId = ++productsRequestId

  loading.value = true
  error.value = ''

  try {
    const params = new URLSearchParams()

    if (search.value.trim()) {
      params.set('search', search.value.trim())
    }

    const query = params.toString()

    const url = query
      ? `${merchandiseUrls.products}?${query}`
      : merchandiseUrls.products

    const response = await apiRequest<{ products: Product[] }>(url)

    // Ignore responses from older searches.
    if (requestId !== productsRequestId) return

    const loadedProducts = Array.isArray(response.products)
      ? response.products
      : []

    products.value = loadedProducts

    const drafts: Record<number, ProductPricingDraft> = {}

    for (const product of loadedProducts) {
      // Preserve existing drafts so a reload doesn't
      // unexpectedly discard the user's editing state.
      const existingDraft = pricingDrafts.value[product.id]

      if (existingDraft) {
        drafts[product.id] = existingDraft
        continue
      }

      const channelPrices: Record<string, string> = {}

      for (const code of product.sales_channels ?? []) {
        channelPrices[code] =
          product.channel_price_overrides?.[code] ?? ''
      }

      drafts[product.id] = {
        pricing_mode: product.pricing_mode ?? 'same',

        selling_price:
          product.selling_price != null
            ? String(product.selling_price)
            : '',

        channel_prices: channelPrices,
      }
    }

    pricingDrafts.value = drafts

  } catch (err) {
    if (requestId !== productsRequestId) return

    error.value = err instanceof Error
      ? err.message
      : 'Unable to load merchandise.'

  } finally {
    if (requestId === productsRequestId) {
      loading.value = false
    }
  }
}

async function restoreProductPricing(productId: number) {
  const product = products.value.find(
    item => item.id === productId
  )

  if (!product) return

  const confirmed = window.confirm(
    `Restore API discounted pricing for ${product.title}?`
  )

  if (!confirmed) return

  pricingDrafts.value[productId] = {
    pricing_mode: 'same',
    selling_price: '',
    channel_prices: Object.fromEntries(
      (product.sales_channels ?? []).map(code => [code, ''])
    ),
  }

  pricingErrors.value[productId] = ''
  pricingSuccess.value[productId] =
    'API discounted price restored in the editing form.'
}

async function saveProductPricing(product: Product) {
  const productId = product.id
  const draft = pricingDrafts.value[productId]

  if (!draft) {
    pricingErrors.value[productId] =
      'Pricing information is unavailable.'
    return
  }

  if (savingPricingProductId.value !== null) {
    return
  }

  const globalValue = draft.selling_price.trim()

  const isValidPrice = (value: string) =>
    /^\d+(\.\d{1,2})?$/.test(value) &&
    Number.isFinite(Number(value)) &&
    Number(value) <= 9999999999.99

  if (globalValue !== '' && !isValidPrice(globalValue)) {
    pricingErrors.value[productId] =
      'Enter a valid global price with no more than two decimal places.'
    return
  }

  const channelPrices: Record<string, string | null> = {}

  if (draft.pricing_mode === 'separate') {
    for (const code of product.sales_channels ?? []) {
      const value = draft.channel_prices[code]?.trim() ?? ''

      if (value !== '' && !isValidPrice(value)) {
        pricingErrors.value[productId] =
          `Enter a valid price for ${code}.`
        return
      }

      channelPrices[code] = value === '' ? null : value
    }
  }

  savingPricingProductId.value = productId

  delete pricingErrors.value[productId]
  delete pricingSuccess.value[productId]

  try {
    const url = buildUrl(
      merchandiseUrls.productPricing,
      productId
    )

    const response = await apiRequest<{
      success: boolean
      error?: string
      message?: string
      product_id: number
      pricing_mode: 'same' | 'separate'
      selling_price: string | null
      effective_price: string
    }>(url, {
      method: 'POST',
      body: JSON.stringify({
        pricing_mode: draft.pricing_mode,
        selling_price: globalValue === '' ? null : globalValue,
        channel_prices: channelPrices,
      }),
    })

    if (!response.success) {
      throw new Error(
        response.error || 'Unable to save product pricing.'
      )
    }

    // Update the existing product without reloading
    // and destroying the current pricing draft.
    const savedProduct = products.value.find(
      item => item.id === productId
    )

    if (savedProduct) {
      savedProduct.pricing_mode = response.pricing_mode
      savedProduct.selling_price = response.selling_price
      savedProduct.effective_price = response.effective_price

      const savedOverrides: Record<string, string> = {}

      if (response.pricing_mode === 'separate') {
        for (const [code, value] of Object.entries(channelPrices)) {
          if (value !== null) {
            savedOverrides[code] = value
            }
          }
        }

        savedProduct.channel_price_overrides = savedOverrides
    }

    pricingSuccess.value[productId] =
      response.message || 'Pricing saved successfully.'

  } catch (err) {
    pricingErrors.value[productId] =
      err instanceof Error
        ? err.message
        : 'Unable to save product pricing.'

  } finally {
    savingPricingProductId.value = null
  }
}


let searchTimer: ReturnType<typeof setTimeout> | undefined

function searchProducts() {
  if (searchTimer) clearTimeout(searchTimer)

  searchTimer = setTimeout(() => {
    loadProducts()
  }, 350)
}

async function refreshPlanogram() {
  if (!selectedFixture.value) return

  await selectFixture(selectedFixture.value)
}

const draggedProductId = ref<number | null>(null)
const dragOverProductId = ref<number | null>(null)
const reorderingProducts = ref(false)

async function reorderFixtureProducts(
  orderedItems: PlanogramItem[]
) {
  if (!selectedFixture.value) return

  floorError.value = ''

  try {
    const url = buildUrl(
      merchandiseUrls.reorderFixtureProducts,
      selectedFixture.value
    )

    const response = await apiRequest<{
      success: boolean
      message?: string
      items?: Array<{
        id: number
        position: number
      }>
      error?: string
    }>(url, {
      method: 'POST',
      body: JSON.stringify({
        items: orderedItems.map((item, index) => ({
          id: item.id,
          position: index,
        })),
      }),
    })

    if (!response.success) {
      throw new Error(
        response.error || 'Unable to reorder fixture products.'
      )
    }

    await refreshPlanogram()

  } catch (err) {
    floorError.value = err instanceof Error
      ? err.message
      : 'Unable to reorder fixture products.'
  }
}

function handleProductDragStart(
  event: DragEvent,
  item: PlanogramItem
) {
  draggedProductId.value = item.id

  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData(
      'text/plain',
      String(item.id)
    )
  }
}

function handleProductDragOver(
  event: DragEvent,
  item: PlanogramItem
) {
  event.preventDefault()

  dragOverProductId.value = item.id
}

function handleProductDragLeave() {
  dragOverProductId.value = null
}

async function handleProductDrop(
  event: DragEvent,
  targetItem: PlanogramItem
) {
  event.preventDefault()

  const sourceId = draggedProductId.value

  draggedProductId.value = null
  dragOverProductId.value = null

  if (
    sourceId === null ||
    sourceId === targetItem.id ||
    !planogramData.value ||
    reorderingProducts.value
  ) {
    return
  }

  const allItems = [
    ...planogramData.value.items,
  ].sort((a, b) => a.position - b.position)

  const sourceIndex = allItems.findIndex(
    item => item.id === sourceId
  )

  const targetIndex = allItems.findIndex(
    item => item.id === targetItem.id
  )

  if (sourceIndex < 0 || targetIndex < 0) return

  const reordered = [...allItems]

  const [movedItem] = reordered.splice(sourceIndex, 1)

  reordered.splice(targetIndex, 0, movedItem)

  reorderingProducts.value = true

  try {
    await reorderFixtureProducts(reordered)
  } finally {
    reorderingProducts.value = false
  }
}

async function addProductToFixture(
  externalId: number,
  quantity = 1,
  facings = 1
) {
  if (selectedFixture.value === null) {
    floorError.value = 'Please select a fixture first.'
    return
  }

  if (!Number.isInteger(externalId) || externalId < 1) {
    floorError.value = 'Invalid external product ID.'
    return
  }

  if (!Number.isInteger(quantity) || quantity < 1) {
    floorError.value = 'Quantity must be at least 1.'
    return
  }

  if (!Number.isInteger(facings) || facings < 1) {
    floorError.value = 'Facings must be at least 1.'
    return
  }

  const fixtureId = selectedFixture.value

  const url = buildUrl(
    merchandiseUrls.addFixtureProduct,
    fixtureId
  )

  try {
    floorError.value = ''

    function getCsrfToken(): string {
        const cookie = document.cookie
            .split('; ')
            .find(row => row.startsWith('csrftoken='))

        if (cookie) {
            return decodeURIComponent(cookie.split('=')[1])
        }

        const input = document.querySelector<HTMLInputElement>(
            '[name=csrfmiddlewaretoken]'
        )

        return input?.value || ''
    }

    const csrfToken = getCsrfToken()

    if (!csrfToken) {
        throw new Error('CSRF token not found. Please refresh the page.')
    }

    const response = await fetch(url, {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            'X-CSRFToken': csrfToken,
            'X-Requested-With': 'XMLHttpRequest',
        },
        body: new URLSearchParams({
            external_id: String(externalId),
            quantity: String(quantity),
            facings: String(facings),
        }),
    })

    const responseText = await response.text()

    let result: FixtureActionResponse

    try {
        result = JSON.parse(responseText)
    } catch {
        console.error(
            'Non-JSON response from add fixture endpoint:',
            responseText
    )

      throw new Error(
        `Server error (${response.status}). Check the Django terminal for details.`
      )
    }

    if (!response.ok || !result.success) {
    throw new Error(
        result.error || 'Unable to add product to fixture.'
    )
    }

    await refreshPlanogram()

  } catch (err) {
    floorError.value = err instanceof Error
      ? err.message
      : 'Unable to add product to fixture.'
  }
}

async function handleAddProduct(product: Product) {
  if (!product.external_id || product.external_id < 1) {
    floorError.value = 'This product has no valid external ID.'
    return
  }

  console.log('Selected product:', product)
  console.log('External ID:', product.external_id)

  const quantity = fixtureQuantities.value[product.id] ?? 1
  const facings = fixtureFacings.value[product.id] ?? 1

  addingProductId.value = product.id

  try {
    await addProductToFixture(
      product.external_id,
      quantity,
      facings
    )
  } finally {
    addingProductId.value = null
  }
}

async function handleComponentChange(
  item: PlanogramItem,
  event: Event
) {
  const target = event.target as HTMLSelectElement

  const componentId = target.value
    ? Number(target.value)
    : null

  editingComponent.value[item.id] = componentId

  await updateFixtureItem(
    item.id,
    editingQuantity.value[item.id] ?? item.quantity,
    editingFacings.value[item.id] ?? item.facings,
    item.shelf_id,
    componentId
  )
}

async function updateFixtureItem(
  itemId: number,
  quantity: number,
  facings: number,
  shelfId: number | null,
  componentId: number | null
){
  if (!selectedFixture.value) return

  if (!Number.isInteger(quantity) || quantity < 1) {
    floorError.value = 'Quantity must be at least 1.'
    return
  }

  if (!Number.isInteger(facings) || facings < 1) {
    floorError.value = 'Facings must be at least 1.'
    return
  }

  updatingItemId.value = itemId
  floorError.value = ''

  try {
    const url = buildUrl(
      merchandiseUrls.updateFixtureProduct,
      selectedFixture.value,
      itemId
    )

    const response = await apiRequest<FixtureActionResponse>(url, {
        method: 'POST',
        body: new URLSearchParams({
            quantity: String(quantity),
            facings: String(facings),
            shelf_id: shelfId === null ? 'null' : String(shelfId),
            component_id: componentId === null ? 'null' : String(componentId),
        }),
    })

    if (!response.success) {
      throw new Error(response.error || 'Unable to update product.')
    }

    await refreshPlanogram()

  } catch (err) {
    floorError.value = err instanceof Error
      ? err.message
      : 'Unable to update product.'

  } finally {
    updatingItemId.value = null
  }
}

async function removeProductFromFixture(itemId: number) {
  if (!selectedFixture.value) return

  if (!window.confirm('Remove this product from the fixture?')) {
    return
  }

  removingItemId.value = itemId
  floorError.value = ''

  try {
    const url = buildUrl(
      merchandiseUrls.removeFixtureProduct,
      selectedFixture.value,
      itemId
    )

    const response = await apiRequest<FixtureActionResponse>(url, {
      method: 'POST',
    })

    if (!response.success) {
      throw new Error(response.error || 'Unable to remove product.')
    }

    await refreshPlanogram()

  } catch (err) {
    floorError.value = err instanceof Error
      ? err.message
      : 'Unable to remove product.'

  } finally {
    removingItemId.value = null
  }
}

onMounted(() => {
  loadProducts()
  loadFloor()
})

onUnmounted(() => {
  if (searchTimer) clearTimeout(searchTimer)
})
</script>

<template>
  <main class="w-full space-y-8">

    <!-- PAGE HEADER -->

    <header class="flex flex-wrap items-center justify-between gap-4">

      <div>
        <p class="text-sm text-gray-500">
          Building Management
        </p>

        <h1 class="text-2xl font-bold text-gray-900">
          Merchandise Planogram
        </h1>

        <p class="mt-1 text-sm text-gray-500">
          Manage products, pricing and merchandise displays.
        </p>
      </div>

      <div class="rounded-xl border border-gray-200 bg-white px-5 py-3">
        <p class="text-xs text-gray-500">
          Available Products
        </p>

        <p class="mt-1 text-2xl font-bold text-blue-700">
          {{ products.length }}
        </p>
      </div>

    </header>

    <!-- ERROR -->

    <div
      v-if="error"
      class="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700"
      role="alert"
    >
      <p class="font-semibold">Product loading error</p>
      <p class="mt-1">{{ error }}</p>

      <button
        type="button"
        class="mt-3 font-semibold underline"
        @click="loadProducts"
      >
        Try again
      </button>
    </div>

    <!-- ARCHITECTURAL FLOOR PLAN -->

    <section class="rounded-xl border border-gray-200 bg-white p-6">
      <div class="mb-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 class="text-lg font-bold text-gray-900">
            Architectural Floor Plan
          </h2>
          <p class="text-sm text-gray-500">
            Select a fixture to inspect its planogram.
          </p>
        </div>

        <select
          v-model.number="selectedFloorId"
          @change="loadFloor"
          class="rounded-lg border border-gray-300 px-4 py-2 text-sm"
          aria-label="Select floor"
        >
          <option v-for="floor in floors" :key="floor.id" :value="floor.id">
            {{ floor.name }}
          </option>
        </select>

        <!-- CLEAR FLOOR BUTTON -->
        <button
          type="button"
          class="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
          :disabled="clearingFloor || !selectedFloorId"
          @click="clearSelectedFloor"
        >
          {{ clearingFloor ? 'Clearing...' : 'Clear Floor' }}
        </button>

        <button
            type="button"
            @click="loadFloor"
            :disabled="floorLoading || clearingFloor"
            class="rounded-lg border border-blue-300 bg-blue-50 px-4 py-2 text-sm font-medium text-blue-700 hover:bg-blue-100 disabled:opacity-50"
            >
            {{ floorLoading ? 'Refreshing...' : 'Refresh Fixtures' }}
        </button>
      </div>

      <p v-if="floorLoading" class="py-8 text-center text-gray-500">
        Loading architectural floor plan...
      </p>

      <p v-if="floorError" class="mb-4 text-sm text-red-600">
        {{ floorError }}
      </p>

      <div v-if="floorData && !floorLoading">
        <div class="mb-3 flex flex-wrap gap-4 text-sm text-gray-600">
          <span>
            Floor width: {{ floorData.floor.width }}
          </span>
          <span>
            Floor height: {{ floorData.floor.height }}
          </span>
          <span>
            Rooms: {{ floorData.rooms.length }}
          </span>
          <span>
            Fixtures: {{ floorData.fixtures.length }}
          </span>
        </div>

        <div class="overflow-auto rounded-lg border bg-gray-50 p-2">
          <svg
            :viewBox="`0 0 ${floorData.floor.width} ${floorData.floor.height}`"
            width="100%"
            style="min-width: 500px; max-height: 650px; display: block;"
            preserveAspectRatio="xMidYMid meet"
            role="img"
            aria-label="Architectural floor plan"
          >
            <rect
              x="0"
              y="0"
              :width="floorData.floor.width"
              :height="floorData.floor.height"
              fill="white"
              stroke="#374151"
              stroke-width="0.12"
            />

            <g v-for="room in floorData.rooms" :key="room.id">
              <rect
                :x="room.x"
                :y="room.y"
                :width="room.width"
                :height="room.height"
                :fill="room.color || '#E5E7EB'"
                stroke="#64748b"
                stroke-width="0.10"
              />
              <text
                :x="room.x + room.width / 2"
                :y="room.y + room.height / 2"
                text-anchor="middle"
                dominant-baseline="middle"
                font-size="0.65"
                fill="#374151"
              >
                {{ room.name }}
              </text>
            </g>

            <g
              v-for="fixture in floorData.fixtures"
              :key="fixture.id"
              @click="selectFixture(fixture.id)"
              style="cursor: pointer"
            >
              <rect
                :x="fixture.x"
                :y="fixture.y"
                :width="fixture.width"
                :height="fixture.depth"
                :fill="selectedFixture === fixture.id ? '#2563eb' : '#64748b'"
                :stroke="selectedFixture === fixture.id ? '#1d4ed8' : '#334155'"
                stroke-width="0.12"
                rx="0.08"
              />
              <title>{{ fixture.name }}</title>
            </g>
          </svg>
        </div>

        <div
            v-if="selectedFixture !== null"
            class="mt-6 rounded-xl border border-gray-200 bg-white p-5"
            >
            <div v-if="planogramLoading" class="py-10 text-center">
                Loading fixture planogram...
            </div>

            <template v-else-if="planogramData">

                <!-- FIXTURE HEADER -->

                <div class="mb-6 border-b border-gray-200 pb-4">
                <h3 class="text-xl font-bold text-gray-900">
                    {{ planogramData.fixture.name }}
                </h3>

                <p class="mt-1 text-sm text-gray-500">
                    Fixture ID: {{ planogramData.fixture.id }}
                    · Shelves: {{ planogramData.total_shelves }}
                    · Products: {{ planogramData.total_items }}
                    · Components: {{ planogramData.total_components }}
                </p>
                </div>

                <!-- UNIVERSAL FIXTURE COMPONENT PRODUCT DISPLAY -->

                <div class="space-y-5">

                <section
                    v-for="component in componentGroups"
                    :key="component.id"
                    class="rounded-lg border border-gray-200 bg-gray-50 p-4"
                >
                    <div class="mb-4 flex items-center justify-between">
                    <div>
                        <h4 class="font-semibold text-gray-800">
                        {{ component.name }}
                        </h4>

                        <p class="text-xs text-gray-500">
                        {{ component.type }}
                        </p>
                    </div>

                    <span class="text-xs text-gray-500">
                        {{ component.items.length }} products
                    </span>
                    </div>

                    <div
                        v-if="component.items.length"
                        class="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4"
                    >

                    <article
                        v-for="item in component.items"
                        :key="item.id"
                        draggable="true"
                        @dragstart="handleProductDragStart($event, item)"
                        @dragover="handleProductDragOver($event, item)"
                        @dragleave="handleProductDragLeave"
                        @drop="handleProductDrop($event, item)"
                        @dragend="handleProductDragLeave"
                        :class="[
                        'rounded-lg border bg-white p-3 transition',
                        draggedProductId === item.id
                            ? 'opacity-40'
                            : 'opacity-100',
                        dragOverProductId === item.id
                            ? 'border-blue-500 ring-2 ring-blue-200'
                            : 'border-gray-200',
                        reorderingProducts
                            ? 'pointer-events-none'
                            : 'cursor-grab'
                        ]"
                    >

                        <!-- PRODUCT IMAGE -->

                        <div class="flex h-24 items-center justify-center">
                        <img
                            v-if="item.thumbnail"
                            :src="item.thumbnail"
                            :alt="item.title"
                            class="max-h-full max-w-full object-contain"
                        />

                        <span v-else class="text-xs text-gray-400">
                            No image
                        </span>
                        </div>

                        <!-- PRODUCT DETAILS -->

                        <h5 class="mt-2 text-sm font-semibold text-gray-800">
                        {{ item.title || 'Product' }}
                        </h5>

                        <div class="mt-2 space-y-1 text-xs text-gray-500">
                        <p>Position: {{ item.position + 1 }}</p>
                        </div>

                        <!-- QUANTITY -->

                        <div class="mt-3">
                        <label class="text-xs font-medium text-gray-600">
                            Quantity
                        </label>

                        <input
                            v-model.number="editingQuantity[item.id]"
                            type="number"
                            min="1"
                            class="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
                        />
                        </div>

                        <!-- FACINGS -->

                        <div class="mt-2">
                        <label class="text-xs font-medium text-gray-600">
                            Facings
                        </label>

                        <input
                            v-model.number="editingFacings[item.id]"
                            type="number"
                            min="1"
                            class="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
                        />
                        </div>

                        <!-- UNIVERSAL COMPONENT ASSIGNMENT -->

                        <div class="mt-3">
                        <label
                            :for="`component-${item.id}`"
                            class="block text-xs font-medium text-gray-600"
                        >
                            Assign to fixture component
                        </label>

                        <select
                            :id="`component-${item.id}`"
                            :value="item.component_id ?? ''"
                            :disabled="updatingItemId === item.id"
                            @change="handleComponentChange(item, $event)"
                            class="mt-1 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm disabled:opacity-50"
                        >
                            <option value="">Unassigned</option>

                            <option
                            v-for="option in planogramData.components"
                            :key="option.id"
                            :value="option.id"
                            >
                            {{ option.name }} ({{ option.type }})
                            </option>
                        </select>
                        </div>

                        <!-- UPDATE -->

                        <button
                        type="button"
                        class="mt-3 w-full rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                        :disabled="updatingItemId === item.id"
                        @click="updateFixtureItem(
                            item.id,
                            editingQuantity[item.id] ?? item.quantity,
                            editingFacings[item.id] ?? item.facings,
                            item.shelf_id,
                            editingComponent[item.id] ?? item.component_id ?? null
                        )"
                        >
                        {{ updatingItemId === item.id ? 'Updating...' : 'Update Product' }}
                        </button>

                        <!-- REMOVE -->

                        <button
                        type="button"
                        class="mt-2 w-full rounded-lg border border-red-200 px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50"
                        :disabled="removingItemId === item.id"
                        @click="removeProductFromFixture(item.id)"
                        >
                        {{ removingItemId === item.id ? 'Removing...' : 'Remove Product' }}
                        </button>

                    </article>

                    </div>

                    <p v-else class="text-sm text-gray-400">
                    No products assigned to this component.
                    </p>

                </section>

                </div>

                <!-- UNASSIGNED COMPONENT PRODUCTS -->

                <section
                v-if="unassignedComponentItems.length"
                class="mt-6 rounded-lg border border-amber-200 bg-amber-50 p-4"
                >
                <h4 class="font-semibold text-gray-800">
                    Unassigned Products
                </h4>

                <div class="mt-3 space-y-3">

                    <div
                    v-for="item in unassignedComponentItems"
                    :key="item.id"
                    class="flex flex-wrap items-center justify-between gap-3 rounded-md bg-white p-3"
                    >

                    <div class="min-w-0 flex-1">
                        <p class="text-sm font-medium text-gray-800">
                        {{ item.title || 'Product' }}
                        </p>

                        <p class="mt-1 text-xs text-gray-500">
                        Quantity: {{ item.quantity }}
                        · Facings: {{ item.facings }}
                        </p>
                    </div>

                    <div class="min-w-0 flex-1">
                        <label
                        :for="`unassigned-component-${item.id}`"
                        class="block text-xs font-medium text-gray-600"
                        >
                        Assign to fixture component
                        </label>

                        <select
                        :id="`unassigned-component-${item.id}`"
                        v-model="editingComponent[item.id]"
                        :disabled="updatingItemId === item.id"
                        @change="handleComponentChange(item, $event)"
                        class="mt-1 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm"
                        >
                        <option :value="null">Unassigned</option>

                        <option
                            v-for="component in planogramData.components"
                            :key="component.id"
                            :value="component.id"
                        >
                            {{ component.name }} ({{ component.type }})
                        </option>
                        </select>
                    </div>

                    <button
                        type="button"
                        :disabled="removingItemId === item.id"
                        @click="removeProductFromFixture(item.id)"
                        class="shrink-0 rounded-lg bg-red-50 px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-100 disabled:opacity-50"
                    >
                        {{ removingItemId === item.id ? 'Removing...' : 'Remove' }}
                    </button>

                    </div>

                </div>
                </section>

                <!-- UNIVERSAL FIXTURE COMPONENT EDITOR -->

                <section class="mt-6 border-t border-gray-200 pt-5">
                  <div class="mb-4 flex items-center justify-between">
                    <h4 class="font-semibold text-gray-800">
                      Fixture Components
                    </h4>
                    <span class="text-xs text-gray-500">
                      {{ planogramData.components.length }} components
                    </span>
                  </div>

                  <div
                    v-if="componentError"
                    class="mb-3 rounded-lg bg-red-50 p-3 text-sm text-red-700"
                  >
                    {{ componentError }}
                  </div>

                  <div class="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div
                      v-for="component in planogramData.components"
                      :key="component.id"
                      class="rounded-lg border border-gray-200 p-3"
                    >
                      <div class="flex items-start justify-between gap-2">
                        <div>
                          <p class="font-medium text-gray-800">
                            {{ component.name }}
                          </p>
                          <p class="mt-1 text-xs text-gray-500">
                            {{ component.type }}
                            ? {{ component.width }} ?
                            {{ component.depth }} ?
                            {{ component.height }}
                          </p>
                          <p class="mt-1 text-xs text-gray-400">
                            Position: {{ component.position }}
                          </p>
                        </div>

                        <div class="flex gap-2">
                          <button
                            type="button"
                            class="text-sm text-blue-600 hover:text-blue-800"
                            @click="editFixtureComponent(component)"
                          >
                            Edit
                          </button>

                          <button
                            type="button"
                            class="text-sm text-red-600 hover:text-red-800"
                            :disabled="deletingComponentId === component.id"
                            @click="deleteFixtureComponent(component.id)"
                          >
                            {{ deletingComponentId === component.id
                              ? 'Deleting...'
                              : 'Delete' }}
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>

                  <form
                    class="rounded-lg border border-gray-200 bg-gray-50 p-4"
                    @submit.prevent="saveFixtureComponent"
                  >
                    <h5 class="mb-3 font-medium text-gray-800">
                      {{ componentDraft.id
                        ? 'Edit fixture component'
                        : 'Add fixture component' }}
                    </h5>

                    <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <label class="text-sm text-gray-700">
                        Component name
                        <input
                            v-model="componentDraft.name"
                            type="text"
                            maxlength="100"
                            class="mt-1 w-full rounded-md border border-gray-300 bg-white p-2"
                            placeholder="Optional — generated automatically"
                        />
                      </label>

                      <label class="text-sm text-gray-700">
                        Component type
                        <select
                          v-model="componentDraft.type"
                          class="mt-1 w-full rounded-md border border-gray-300 bg-white p-2"
                        >
                          <option
                            v-for="type in componentTypes"
                            :key="type.value"
                            :value="type.value"
                          >
                            {{ type.label }}
                          </option>
                        </select>
                      </label>

                      <label
                        v-for="dimension in ['width', 'depth', 'height']"
                        :key="dimension"
                        class="text-sm capitalize text-gray-700"
                      >
                        {{ dimension }}
                        <input
                          v-model="componentDraft[dimension]"
                          type="number"
                          min="0"
                          step="0.01"
                          required
                          class="mt-1 w-full rounded-md border border-gray-300 bg-white p-2"
                        />
                      </label>

                      <label class="text-sm text-gray-700">
                        Position
                        <input
                          v-model.number="componentDraft.position"
                          type="number"
                          min="0"
                          step="1"
                          required
                          class="mt-1 w-full rounded-md border border-gray-300 bg-white p-2"
                        />
                      </label>
                    </div>

                    <div class="mt-4 flex flex-wrap gap-2">
                      <button
                        type="submit"
                        :disabled="componentSaving"
                        class="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
                      >
                        {{ componentSaving
                          ? 'Saving...'
                          : componentDraft.id
                            ? 'Save changes'
                            : 'Add component' }}
                      </button>

                      <button
                        v-if="componentDraft.id"
                        type="button"
                        class="rounded-lg border border-gray-300 px-4 py-2 text-sm text-gray-700"
                        @click="resetComponentDraft"
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                </section>

            </template>
            </div>
          <h3 class="font-semibold text-gray-900">
            Selected fixture
          </h3>

          <p class="mt-2 text-sm text-gray-600">
            Fixture ID: {{ selectedFixture }}
          </p>

          <p v-if="planogramData" class="mt-2 text-sm text-gray-700">
            Shelves: {{ planogramData.total_shelves ?? 0 }}
            · Products: {{ planogramData.total_items ?? 0 }}
          </p>

          <p v-else class="mt-2 text-sm text-gray-500">
            Loading fixture planogram...
          </p>
        </div>
    </section>

    <!-- MERCHANDISE PRICE AND PLANOGRAM PLANNER -->

    <section class="rounded-xl border border-gray-200 bg-white p-6">

      <div class="mb-6">
        <h2 class="text-lg font-bold text-gray-900">
          Merchandise Price and Planogram Planner
        </h2>

        <p class="mt-1 text-sm text-gray-500">
          Search products, review pricing and inspect available inventory.
        </p>
      </div>

      <!-- SEARCH -->

      <div class="w-full">
        <input
          v-model="search"
          type="search"
          autocomplete="off"
          placeholder="Search products by name, brand or category..."
          aria-label="Search merchandise"
          class="block w-full rounded-lg border border-gray-300 bg-white px-4 py-3 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
          @input="searchProducts"
        />
      </div>

      <!-- CATEGORY FILTERS -->

      <nav
        class="mt-4 flex flex-nowrap gap-2 overflow-x-auto pb-3"
        aria-label="Product categories"
      >
        <button
          v-for="category in categories"
          :key="category"
          type="button"
          :class="[
            'shrink-0 rounded-full border px-4 py-2 text-sm font-medium transition',
            selectedCategory === category
              ? 'border-blue-600 bg-blue-600 text-white'
              : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50'
          ]"
          @click="selectedCategory = category"
        >
          {{ category }}
        </button>
      </nav>

      <!-- RESULTS COUNT -->

      <div class="mb-4 flex items-center justify-between">
        <p class="text-sm text-gray-500">
          {{ filteredProducts.length }} products displayed
        </p>

        <button
          v-if="search || selectedCategory !== 'All'"
          type="button"
          class="text-sm font-medium text-blue-600 hover:text-blue-800"
          @click="search = ''; selectedCategory = 'All'; loadProducts()"
        >
          Clear filters
        </button>
      </div>

      <!-- LOADING -->

      <div
        v-if="loading"
        class="py-12 text-center text-sm text-gray-500"
        role="status"
      >
        Loading merchandise...
      </div>

      <!-- PRODUCTS -->

      <div
        v-else-if="filteredProducts.length"
        class="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3"
      >

        <article
          v-for="product in filteredProducts"
          :key="product.id"
          class="overflow-hidden rounded-xl border border-gray-200 bg-white transition hover:shadow-sm"
        >

          <!-- PRODUCT IMAGE -->

          <div class="flex h-48 items-center justify-center border-b border-gray-100 bg-gray-50 p-4">

            <img
              v-if="product.thumbnail"
              :src="product.thumbnail"
              :alt="product.title"
              class="max-h-full max-w-full object-contain"
              loading="lazy"
            />

            <span
              v-else
              class="text-sm text-gray-400"
            >
              No image available
            </span>

          </div>

          <!-- PRODUCT INFORMATION -->

          <div class="p-5">

            <div class="mb-3">
              <p class="mb-1 text-xs font-medium uppercase tracking-wide text-gray-400">
                {{ product.category }}
              </p>

              <h3 class="font-semibold text-gray-900">
                {{ product.title }}
              </h3>

              <p class="mt-1 text-sm text-gray-500">
                {{ product.brand || 'Unbranded' }}
              </p>
            </div>

            <div class="border-t border-gray-100 pt-3">

            <!-- Original price -->

            <div class="flex items-center justify-between text-sm">
                <span class="text-gray-500">Original price</span>

                <span class="font-medium text-gray-700">
                ${{ formatPrice(product.original_price ?? product.price) }}
                </span>
            </div>

            <!-- API discount -->

            <div class="mt-2 flex items-center justify-between text-sm">
                <span class="text-gray-500">API discount</span>

                <span class="font-medium text-green-700">
                {{ formatPrice(product.api_discount_percentage) }}%
                </span>
            </div>

            <div class="mt-2 flex items-center justify-between text-sm">
                <span class="text-gray-500">API discounted price</span>

                <span class="font-medium text-gray-700">
                ${{ formatPrice(product.api_discount_price) }}
                </span>
            </div>

            <!-- AlwaysSmile global selling price -->

            <div class="mt-2 flex items-center justify-between text-sm">
                <span class="text-gray-500">
                    Global selling price
                </span>

                <span class="font-semibold text-gray-900">
                    {{
                        product.selling_price !== null &&
                        product.selling_price !== undefined
                            ? '$' + formatPrice(product.selling_price)
                            : 'Not set'
                    }}
                </span>
            </div>

            <!-- AlwaysSmile selling price -->

            <div class="mt-3 rounded-lg bg-blue-50 p-3">

                <p class="text-xs font-medium uppercase tracking-wide text-blue-600">
                Effective selling price
                </p>

                <p class="mt-1 text-2xl font-bold text-blue-800">
                ${{ formatPrice(product.effective_price ?? product.api_discount_price) }}
                </p>

                <p class="mt-1 text-xs text-blue-600">
                Actual discount:
                {{ formatPrice(product.actual_discount_percentage) }}%
                </p>

                <p class="mt-1 text-xs text-gray-500">
                {{ product.selling_price !== null &&
                    product.selling_price !== undefined
                    ? 'AlwaysSmile price override'
                    : 'Using API discounted price'
                }}
                </p>

            </div>

            <!-- PRICE PLANNER -->

            <div
            v-if="pricingDrafts[product.id]"
            class="mt-4 rounded-lg border border-gray-200 p-3"
            >

            <h4 class="mb-3 text-sm font-semibold text-gray-900">
                Price Planner
            </h4>

            <!-- Pricing mode -->

            <div>
                <label class="mb-1 block text-xs font-medium text-gray-600">
                Pricing arrangement
                </label>

                <select
                v-model="pricingDrafts[product.id].pricing_mode"
                class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                >
                <option value="same">
                    Same price across channels
                </option>

                <option value="separate">
                    Different prices by channel
                </option>
                </select>
            </div>

            <!-- Global selling price -->

            <div class="mt-3">

                <label class="mb-1 block text-xs font-medium text-gray-600">
                {{
                    pricingDrafts[product.id].pricing_mode === 'same'
                    ? 'Global selling price'
                    : 'Global fallback price'
                }}
                </label>

                <input
                v-model="pricingDrafts[product.id].selling_price"
                type="text"
                inputmode="decimal"
                min="0"
                max="9999999999.99"
                step="0.01"
                placeholder="Use API discounted price"
                class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                />

                <p class="mt-1 text-xs text-gray-500">
                Leave blank to use the API discounted price.
                </p>

            </div>

            <!-- Individual channel prices -->

            <div
                v-if="pricingDrafts[product.id].pricing_mode === 'separate'"
                class="mt-4 space-y-3"
            >

                <h5 class="text-xs font-semibold uppercase tracking-wide text-gray-500">
                Channel prices
                </h5>

                <div
                v-for="code in product.sales_channels ?? []"
                :key="code"
                >

                <label class="mb-1 block text-xs font-medium text-gray-600">
                    {{
                    code === 'in_person'
                        ? 'In-store price'
                        : code === 'online'
                        ? 'Online price'
                        : 'Mobile price'
                    }}
                </label>

                <input
                    v-model="pricingDrafts[product.id].channel_prices[code]"
                    type="text"
                    inputmode="decimal"
                    min="0"
                    max="9999999999.99"
                    step="0.01"
                    placeholder="Use global fallback price"
                    class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                />

                <p class="mt-1 text-xs text-gray-500">
                    Leave blank to use the global fallback price.
                </p>

                </div>

                <p
                v-if="!product.sales_channels?.length"
                class="text-xs text-amber-600"
                >
                Assign a sales channel before setting separate prices.
                </p>

            </div>

            <!-- Pricing error -->

            <p
                v-if="pricingErrors[product.id]"
                class="mt-3 text-xs text-red-600"
            >
                {{ pricingErrors[product.id] }}
            </p>

            <!-- Pricing success -->

            <p
                v-if="pricingSuccess[product.id]"
                class="mt-3 text-xs font-medium text-green-700"
            >
                {{ pricingSuccess[product.id] }}
            </p>

            <!-- Save -->

            <button
                type="button"
                :disabled="savingPricingProductId !== null"
                @click="saveProductPricing(product)"
                class="mt-4 w-full rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
                {{
                savingPricingProductId === product.id
                    ? 'Saving pricing...'
                    : 'Save Pricing'
                }}
            </button>

            <button
                type="button"
                @click="restoreProductPricing(product.id)"
                class="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100"
                >
                Restore original pricing
            </button>

            </div>

            <!-- END PRICE PLANNER -->

            <!-- Inventory -->

            <div class="mt-3 flex items-center justify-between text-sm">
                <span class="text-gray-500">Total stock</span>

                <span class="font-medium text-gray-900">
                {{ product.stock }}
                </span>
            </div>

            <!-- Sales channels -->

            <div class="mt-3 flex flex-wrap gap-2">

                <span
                    v-if="product.is_available_in_store"
                    class="rounded-full bg-green-100 px-3 py-1 text-xs font-medium text-green-700"
                >
                    In-store
                </span>

                <span
                    v-if="product.is_available_online"
                    class="rounded-full bg-blue-100 px-3 py-1 text-xs font-medium text-blue-700"
                >
                    E-commerce
                </span>

                <span
                    v-if="product.is_available_mobile"
                    class="rounded-full bg-purple-100 px-3 py-1 text-xs font-medium text-purple-700"
                >
                    Mobile
                </span>

                <span
                    v-if="
                        !product.is_available_in_store &&
                        !product.is_available_online &&
                        !product.is_available_mobile
                    "
                    class="rounded-full bg-gray-100 px-3 py-1 text-xs text-gray-500"
                >
                    No sales channel assigned
                </span>

            </div>

            <!-- SKU -->

            <div class="mt-3 flex items-center justify-between text-sm">
                <span class="text-gray-500">SKU</span>

                <span class="font-medium text-gray-700">
                {{ product.sku || 'N/A' }}
                </span>
            </div>

            <!-- Barcode -->

            <div class="mt-2 flex items-center justify-between text-sm">
                <span class="text-gray-500">Barcode</span>

                <span class="font-medium text-gray-700">
                {{ product.barcode || 'N/A' }}
                </span>
            </div>

            </div>

            <!-- ADD PRODUCT TO FIXTURE -->

            <div class="mt-5 border-t border-gray-200 pt-4">

            <h4 class="mb-3 text-sm font-semibold text-gray-900">
                Add to Fixture
            </h4>

            <div class="space-y-3">

                <div>
                <label class="mb-1 block text-xs font-medium text-gray-600">
                    Quantity
                </label>

                <input
                    v-model.number="fixtureQuantities[product.id]"
                    type="number"
                    min="1"
                    :max="product.stock || undefined"
                    class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                />
                </div>

                <div>
                <label class="mb-1 block text-xs font-medium text-gray-600">
                    Facings
                </label>

                <input
                    v-model.number="fixtureFacings[product.id]"
                    type="number"
                    min="1"
                    class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                />
                </div>

                <button
                type="button"
                :disabled="selectedFixture === null || addingProductId === product.id"
                @click="handleAddProduct(product)"
                class="w-full rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                {{
                    addingProductId === product.id
                    ? 'Adding...'
                    : 'Add to Selected Fixture'
                }}
                </button>

                <p
                v-if="selectedFixture === null"
                class="text-xs text-amber-600"
                >
                Select a fixture above before adding this product.
                </p>

            </div>

            </div>


          </div>

        </article>

      </div>

      <!-- EMPTY RESULTS -->

      <div
        v-else
        class="py-12 text-center"
      >
        <p class="font-medium text-gray-700">
          No products found.
        </p>

        <p class="mt-1 text-sm text-gray-500">
          Try another search or select a different category.
        </p>
      </div>

    </section>

  </main>
</template>

