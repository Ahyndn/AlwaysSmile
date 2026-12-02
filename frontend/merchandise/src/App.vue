
<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { apiRequest, merchandiseUrls, buildUrl } from './api'

interface Product {
  id: number
  title: string
  sku: string
  barcode: string
  category: string
  brand: string
  price: string
  weight: number
  width: number
  height: number
  depth: number
  thumbnail: string
  stock: number
}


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
const planogramData = ref<{
  fixture?: { name: string }
  total_items?: number
  total_shelves?: number
} | null>(null)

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
  floorError.value = ''

  try {
    const url = buildUrl(
      merchandiseUrls.fixturePlanogram,
      id
    )

    const response = await apiRequest<{
      success: boolean
      fixture: { name: string }
      total_items: number
      total_shelves: number
    }>(url)

    // Ignore responses for fixtures no longer selected.
    if (selectedFixture.value !== id) return

    planogramData.value = response

  } catch (err) {
    if (selectedFixture.value !== id) return

    floorError.value = err instanceof Error
      ? err.message
      : 'Unable to load fixture planogram.'
  }
}

const products = ref<Product[]>([])
const search = ref('')
const selectedCategory = ref('All')
const loading = ref(false)
const error = ref('')

const categories = computed(() => [
  'All',
  ...new Set(products.value.map(p => p.category).filter(Boolean))
])

const filteredProducts = computed(() => {
  let result = products.value

  if (selectedCategory.value !== 'All') {
    result = result.filter(
      p => p.category === selectedCategory.value
    )
  }

  const query = search.value.trim().toLowerCase()

  if (query) {
    result = result.filter(p =>
      [
        p.title,
        p.brand,
        p.category,
        p.sku,
        p.barcode
      ].some(value => value?.toLowerCase().includes(query))
    )
  }

  return result
})

async function loadProducts() {
  loading.value = true
  error.value = ''

  try {
    const params = new URLSearchParams()

    if (search.value.trim()) {
      params.set('search', search.value.trim())
    }

    const url = `${merchandiseUrls.products}?${params}`

    const response = await apiRequest<{ products: Product[] }>(url)

    products.value = response.products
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
  searchTimer = setTimeout(loadProducts, 350)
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
          class="mt-5 rounded-lg border border-blue-200 bg-blue-50 p-4"
        >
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

              <p class="text-lg font-bold text-blue-700">
                ${{ Number(product.price).toFixed(2) }}
              </p>

              <div class="mt-3 flex items-center justify-between text-sm">
                <span class="text-gray-500">Stock</span>
                <span class="font-medium text-gray-900">
                  {{ product.stock }}
                </span>
              </div>

              <div class="mt-2 flex items-center justify-between text-sm">
                <span class="text-gray-500">SKU</span>
                <span class="font-medium text-gray-700">
                  {{ product.sku || 'N/A' }}
                </span>
              </div>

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

