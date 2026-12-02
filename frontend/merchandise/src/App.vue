
<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { apiRequest, merchandiseUrls, buildUrl } from './api'

interface Product {
  id: number
  external_id?: number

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
  is_available_online?: boolean
  is_available_in_store?: boolean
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

interface FloorOption {
  id: number
  number: number
  name: string
}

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

const floors = (
  window as Window & { MERCHANDISE_FLOORS?: FloorOption[] }
).MERCHANDISE_FLOORS ?? []

const selectedFloorId = ref<number | null>(
  floors[0]?.id ?? null
)

const floorData = ref<FloorData | null>(null)
const floorLoading = ref(false)
const floorError = ref('')
const selectedFixture = ref<number | null>(null)

async function loadFloor() {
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

async function selectFixture(id: number) {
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

    if (selectedFixture.value !== id) return

    if (!response.success) {
      throw new Error('Unable to retrieve fixture planogram.')
    }

    planogramData.value = response

  } catch (err) {
    if (selectedFixture.value !== id) return

    floorError.value = err instanceof Error
      ? err.message
      : 'Unable to load fixture planogram.'

  } finally {
    if (selectedFixture.value === id) {
      planogramLoading.value = false
    }
  }
}

const products = ref<Product[]>([])
const search = ref('')
const selectedCategory = ref('All')
const loading = ref(false)
const error = ref('')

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

function formatPrice(value: number | string | null | undefined): string {
  const amount = Number(value ?? 0)

  if (!Number.isFinite(amount)) {
    return '0.00'
  }

  return amount.toFixed(2)
}

async function loadProducts() {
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

    products.value = Array.isArray(response.products)
      ? response.products
      : []

  } catch (err) {
    error.value = err instanceof Error
      ? err.message
      : 'Unable to load merchandise.'
  } finally {
    loading.value = false
  }
}

let searchTimer: ReturnType<typeof setTimeout> | undefined

function searchProducts() {
  if (searchTimer) clearTimeout(searchTimer)

  searchTimer = setTimeout(() => {
    loadProducts()
  }, 350)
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

                <!-- SHELVES -->

                <div class="space-y-5">

                <section
                    v-for="shelf in planogramData.shelves"
                    :key="shelf.id"
                    class="rounded-lg border border-gray-200 bg-gray-50 p-4"
                >

                    <div class="mb-4 flex items-center justify-between">
                    <h4 class="font-semibold text-gray-800">
                        {{ shelf.name }}
                    </h4>

                    <span class="text-xs text-gray-500">
                        {{ shelf.items.length }} products
                    </span>
                    </div>

                    <div
                    v-if="shelf.items.length"
                    class="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4"
                    >

                    <article
                        v-for="item in shelf.items"
                        :key="item.id"
                        class="rounded-lg border border-gray-200 bg-white p-3"
                    >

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

                        <h5 class="mt-2 text-sm font-semibold text-gray-800">
                        {{ item.title || 'Product' }}
                        </h5>

                        <div class="mt-2 space-y-1 text-xs text-gray-500">
                        <p>Quantity: {{ item.quantity }}</p>
                        <p>Facings: {{ item.facings }}</p>
                        <p>Position: {{ item.position + 1 }}</p>
                        </div>

                    </article>

                    </div>

                    <p v-else class="text-sm text-gray-400">
                    No products assigned to this shelf.
                    </p>

                </section>

                </div>

                <!-- UNASSIGNED PRODUCTS -->

                <section
                v-if="planogramData.unassigned_items.length"
                class="mt-6 rounded-lg border border-amber-200 bg-amber-50 p-4"
                >
                <h4 class="font-semibold text-gray-800">
                    Unassigned Products
                </h4>

                <div class="mt-3 space-y-2">
                    <div
                    v-for="item in planogramData.unassigned_items"
                    :key="item.id"
                    class="rounded-md bg-white p-3 text-sm"
                    >
                    {{ item.title || 'Product' }}
                    <span class="text-gray-500">
                        · Quantity: {{ item.quantity }}
                    </span>
                    </div>
                </div>
                </section>

                <!-- FIXTURE COMPONENTS -->

                <section
                v-if="planogramData.components.length"
                class="mt-6 border-t border-gray-200 pt-5"
                >
                <h4 class="mb-3 font-semibold text-gray-800">
                    Fixture Components
                </h4>

                <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div
                    v-for="component in planogramData.components"
                    :key="component.id"
                    class="rounded-lg border border-gray-200 p-3"
                    >
                    <p class="font-medium text-gray-800">
                        {{ component.name }}
                    </p>

                    <p class="mt-1 text-xs text-gray-500">
                        {{ component.type }}
                        · {{ component.width }} ×
                        {{ component.depth }} ×
                        {{ component.height }}
                    </p>
                    </div>
                </div>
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
                Online
                </span>

                <span
                v-if="!product.is_available_in_store &&
                        !product.is_available_online"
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

