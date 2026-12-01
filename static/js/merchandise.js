
(() => {
    "use strict";
    console.log("ALWAYSSMILE MERCHANDISE JS LOADED");
    /* ========================================================
       1. INITIALIZATION & CONFIGURATION
       ======================================================== */

    if (window.__ALWAYSSMILE_MERCHANDISE_INITIALIZED__) return;

    const $ = id => document.getElementById(id);

    const app = $("merchandiseApp");

    if (!app) {
        console.warn("Merchandise application element not found.");
        return;
    }

    const urls = window.MERCHANDISE_URLS;

    if (!urls) {
        console.error("MERCHANDISE_URLS configuration is missing.");
        return;
    }

    const CONFIG = {
        currency: window.MERCHANDISE_CONFIG?.currency || "USD",
        storageKey:
            window.MERCHANDISE_CONFIG?.storageKey ||
            "alwaysSmileMerchandiseSummary"
    };

    const CHANNELS = Array.isArray(window.MERCHANDISE_CHANNELS)
        ? window.MERCHANDISE_CHANNELS
        : [
            "In-Store",
            "Online",
            "Mobile",
            "Wholesale"
        ];

    const FIXTURES = window.MERCHANDISE_FIXTURES || {
        retail_shelf: "Retail Shelf",
        clothing_rack: "Clothing Rack",
        display_table: "Display Table",
        display_cabinet: "Display Cabinet",
        promotional_island: "Promotional Island"
    };

    const elements = Object.fromEntries(
        [
            "floorSelector",
            "floorCanvas",
            "exportFloor",
            "clearFloor",
            "fixtureForm",
            "fixtureName",
            "fixtureType",
            "fixtureX",
            "fixtureY",
            "fixtureWidth",
            "fixtureDepth",
            "fixtureMessage",
            "fixtureDetails",
            "planogramContainer",
            "productSearch",
            "productResults",
            "productCategories",
            "summaryTableBody",
            "summaryCount",
            "summaryMessage",
            "saveAllSummary",
            "clearAllSummary"
        ].map(id => [id, $(id)])
    );

    /* ========================================================
       2. APPLICATION STATE
       SINGLE SOURCE OF TRUTH
       ======================================================== */

    const state = {
        floorId: elements.floorSelector?.value || null,

        floor: null,
        floorData: null,

        rooms: [],
        fixtures: [],

        selectedFixtureId: null,

        products: [],

        categories: [],
        activeCategory: "all",
        search: "",

        summary: [],

        planogram: null,

        dragging: null,

        saving: false,

        initialized: false,

        requests: {
            floor: 0,
            products: 0,
            planogram: 0
        },

        searchTimeout: null,
    };

    /* ========================================================
       3. SHARED UTILITIES
       ======================================================== */

    const utils = {
        escapeHTML(value = "") {
            return String(value).replace(/[&<>"']/g, char => ({
                "&": "&amp;",
                "<": "&lt;",
                ">": "&gt;",
                '"': "&quot;",
                "'": "&#39;"
            })[char]);
        },

        number(value, fallback = 0) {
            const result = Number(value);

            return Number.isFinite(result)
                ? result
                : fallback;
        },

        clamp(value, min, max) {
            return Math.min(
                Math.max(value, min),
                max
            );
        },

        round(value, precision = 2) {
            const factor = 10 ** precision;

            return Math.round(
                value * factor
            ) / factor;
        },

        money(value) {
            return new Intl.NumberFormat("en-US", {
                style: "currency",
                currency: CONFIG.currency,
                minimumFractionDigits: 2,
                maximumFractionDigits: 2
            }).format(this.number(value));
        },

        getCookie(name) {
            const prefix = `${name}=`;

            const cookie = document.cookie
                .split(";")
                .map(item => item.trim())
                .find(item => item.startsWith(prefix));

            if (!cookie) return "";

            try {
                return decodeURIComponent(
                    cookie.slice(prefix.length)
                );
            } catch {
                return cookie.slice(prefix.length);
            }
        },

        endpoint(template, ...ids) {
            if (!template) {
                throw new Error("API endpoint is missing.");
            }

            const placeholders = [
                "999999",
                "888888",
                "777777"
            ];

            return ids.reduce(
                (url, id, index) => {
                    if (id === null || id === undefined) {
                        throw new Error(
                            "A required API endpoint identifier is missing."
                        );
                    }

                    return url.replace(
                        placeholders[index],
                        encodeURIComponent(String(id))
                    );
                },
                String(template)
            );
        },

        floorURL(template, floorId = state.floorId) {
            return this.endpoint(template, floorId);
        },

        itemURL(template, floorId, itemId) {
            return this.endpoint(template, floorId, itemId);
        },

        message(element, text, type = "info") {
            if (!element) return;

            const colors = {
                success: "text-sm text-green-700",
                error: "text-sm text-red-700",
                warning: "text-sm text-amber-700",
                info: "text-sm text-gray-500"
            };

            element.className = colors[type] || colors.info;
            element.textContent = text;
        },

        showMessage(text, success = true) {
            this.message(
                elements.fixtureMessage,
                text,
                success ? "success" : "error"
            );
        },

        showFixtureMessage(text, success = true) {
            this.message(
                elements.fixtureMessage,
                text,
                success ? "success" : "error"
            );
        },

        showSummaryMessage(text, success = true) {
            this.message(
                elements.summaryMessage,
                text,
                success ? "success" : "error"
            );

            elements.summaryMessage?.classList.add(
                "px-5",
                "py-3"
            );
        },

        loading(element, text = "Loading...") {
            if (!element) return;

            element.textContent = text;
            element.className = "p-4 text-sm text-gray-500";
        },

        clone(value) {
            return structuredClone(value);
        }
    };

    /* ========================================================
       4. PRICING UTILITIES
       ======================================================== */

    function calculatePricing(price, percentage) {
        const originalPrice = Math.max(
            0,
            utils.number(price)
        );

        const discountPercentage = utils.clamp(
            utils.number(percentage),
            0,
            100
        );

        const discountAmount =
            originalPrice * discountPercentage / 100;

        return {
            originalPrice,
            discountPercentage,
            discountAmount,
            discountedPrice:
                originalPrice - discountAmount
        };
    }

    function normalizeProduct(product) {
        const pricing = calculatePricing(
            product.price,
            product.discountPercentage
        );

        return {
            ...product,
            ...pricing,

            rating: utils.number(product.rating),

            stock: Math.max(
                0,
                utils.number(product.stock)
            )
        };
    }

    /* ========================================================
       5. BROWSER STORAGE
       BACKWARD-COMPATIBLE SUMMARY LOADING
       ======================================================== */

    const storage = {
        read() {
            try {
                const raw = JSON.parse(
                    localStorage.getItem(CONFIG.storageKey) || "[]"
                );

                // Support previous object-based storage.
                if (Array.isArray(raw)) {
                    return raw;
                }

                if (Array.isArray(raw.summary)) {
                    return raw.summary;
                }

                return [];

            } catch (error) {
                console.warn(
                    "Unable to load merchandise storage:",
                    error
                );

                return [];
            }
        },

        write(value) {
            try {
                localStorage.setItem(
                    CONFIG.storageKey,
                    JSON.stringify(value)
                );

                return true;

            } catch (error) {
                console.error(
                    "Unable to save merchandise data:",
                    error
                );

                utils.showSummaryMessage(
                    "Browser storage is unavailable or full. Your changes were not saved.",
                    false
                );

                return false;
            }
        },

        saveSummary() {
            return this.write(state.summary);
        }
    };

    state.summary = storage.read();

    /* ========================================================
       6. DJANGO API CLIENT
       CENTRALIZED REQUEST HANDLING
       ======================================================== */

    const api = {
        async request(url, options = {}) {
            if (!url) {
                throw new Error("API endpoint is missing.");
            }

            const headers = new Headers(
                options.headers || {}
            );

            headers.set(
                "Accept",
                "application/json"
            );

            const csrf = utils.getCookie("csrftoken");

            if (csrf) {
                headers.set("X-CSRFToken", csrf);
            }

            const isForm =
                options.body instanceof FormData;

            if (
                options.body &&
                !isForm &&
                !(options.body instanceof URLSearchParams) &&
                !headers.has("Content-Type")
            ) {
                headers.set(
                    "Content-Type",
                    "application/json"
                );
            }

            const response = await fetch(url, {
                credentials: "same-origin",
                ...options,
                headers
            });

            if (response.status === 204) {
                return null;
            }

            const contentType =
                response.headers.get("content-type") || "";

            let data;

            if (contentType.includes("application/json")) {
                data = await response.json();

            } else {
                const text = await response.text();

                if (!response.ok) {
                    throw new Error(
                        text || `Request failed (${response.status}).`
                    );
                }

                return text;
            }

            if (
                !response.ok ||
                data?.success === false
            ) {
                throw new Error(
                    data?.error ||
                    data?.message ||
                    `Request failed (${response.status}).`
                );
            }

            return data;
        },

        get(url) {
            return this.request(url);
        },

        post(url, data) {
            return this.request(url, {
                method: "POST",
                body: JSON.stringify(data)
            });
        },

        postForm(url, data) {
            return this.request(url, {
                method: "POST",
                headers: {
                    "Content-Type": "application/x-www-form-urlencoded",
                    "X-Requested-With": "XMLHttpRequest"
                },
                body: new URLSearchParams(data)
            });
        },

        delete(url) {
            return this.request(url, {
                method: "DELETE"
            });
        }
    };

    /* ========================================================
       7. SHARED SUMMARY HELPERS
       ======================================================== */

    function findSummary(productId) {
        return state.summary.find(item =>
            String(item.productId) === String(productId)
        );
    }

    function persistSummary() {
        return storage.saveSummary();
    }

    /* ========================================================
       8. SHARED APPLICATION MODULE
       ======================================================== */

    const merchandise = {
        $,
        app,
        urls,
        elements,
        CONFIG,
        CHANNELS,
        FIXTURES,
        state,
        utils,
        storage,
        api,
        calculatePricing,
        normalizeProduct,
        findSummary,
        persistSummary
    };

    window.__ALWAYSSMILE_MERCHANDISE__ = merchandise;

    // Set initialization guard only after successful setup.
    window.__ALWAYSSMILE_MERCHANDISE_INITIALIZED__ = true;

    /* ========================================================
   10. PRODUCT ENRICHMENT — DJANGO ONLY
   ======================================================== */
    function enrichProduct(product) {
        return normalizeProduct(product);
    }
    /* =========================================================
      CHUNK 2A — LOAD PRODUCTS FROM DJANGO
      ========================================================= */

    state.requests.products = 0;

    async function loadProducts(search = "") {

        const container = elements.productResults;

        if (!container) return;

        const requestId = ++state.requests.products;

        state.search = search.trim();

        utils.loading(
            container,
            "Loading merchandise products..."
        );

        try {

            const params = new URLSearchParams();

            if (state.search) {
                params.set("search", state.search);
            }

            const query = params.toString();

            const data = await api.get(
                `/merchandise/products/${query ? `?${query}` : ""}`
            );

            // Ignore outdated requests.
            if (requestId !== state.requests.products) {
                return;
            }

            if (!Array.isArray(data?.products)) {
                throw new Error(
                    "Invalid merchandise product response."
                );
            }

            // Normalize Django database products.
            state.products = data.products.map(product => {

                const price = utils.number(product.price);

                return {
                    ...product,

                    id: product.id,

                    originalPrice: price,

                    sellingPrice: price,

                    sku: product.sku || "",

                    barcode: product.barcode || "",

                    category: product.category || "Uncategorized",

                    brand: product.brand || "",

                    stock: Number(product.stock) || 0,

                    thumbnail: product.thumbnail || "",

                    weight: Number(product.weight) || 0,

                    width: Number(product.width) || 0,

                    height: Number(product.height) || 0,

                    depth: Number(product.depth) || 0
                };

            });

            state.activeCategory ??= "all";

            renderProductCategories();

            applyProductFilters();

        } catch (error) {

            if (requestId !== state.requests.products) {
                return;
            }

            console.error(
                "Merchandise loading failed:",
                error
            );

            utils.loading(
                container,
                error.message || "Unable to load merchandise."
            );

        }
    }

    /* ========================================================
       12. PRODUCT CATEGORY FILTERS
       ======================================================== */

    function renderProductCategories() {
        const container = elements.productCategories;

        if (!container) return;

        const categories = [
            "all",
            ...state.categories
        ];

        container.innerHTML = categories.map(category => {
            const active =
                state.activeCategory === category;

            const label = category === "all"
                ? "All Products"
                : category
                    .replace(/-/g, " ")
                    .replace(/\b\w/g, letter =>
                        letter.toUpperCase()
                    );

            return `
                <button
                    type="button"
                    data-category="${utils.escapeHTML(category)}"
                    aria-pressed="${active}"
                    class="shrink-0 whitespace-nowrap rounded-lg px-4 py-2
                        text-sm font-medium transition-colors duration-200
                        focus:outline-none focus:ring-2 focus:ring-blue-500
                        focus:ring-offset-2
                        ${active
                            ? "bg-blue-600 text-white"
                            : "border border-gray-200 bg-white text-gray-700 hover:bg-gray-50"
                        }">

                    ${utils.escapeHTML(label)}

                </button>
            `;
        }).join("");
    }

    /* ========================================================
       13. APPLY PRODUCT FILTERS
       ======================================================== */

    function applyProductFilters() {
        let filtered = state.products;

        if (state.activeCategory !== "all") {
            filtered = filtered.filter(
                product =>
                    product.category === state.activeCategory
            );
        }

        renderProducts(filtered);
    }

    /* ========================================================
       14. PRODUCT CATEGORY SELECTION
       ======================================================== */

    function selectProductCategory(category) {
        const validCategory =
            category === "all" ||
            state.categories.includes(category);

        if (!validCategory) return;

        state.activeCategory = category;

        renderProductCategories();

        applyProductFilters();
    }

    /* ========================================================
       15. PRODUCT SEARCH
       ======================================================== */

    function initializeProductSearch() {
        const input = elements.productSearch;

        if (!input || input.dataset.searchInitialized) {
            return;
        }

        input.dataset.searchInitialized = "true";

        input.addEventListener("input", event => {
            clearTimeout(state.searchTimeout);

            const search = event.target.value.trim();

            state.searchTimeout = setTimeout(() => {
                loadProducts(search);
            }, 350);
        });
    }

    /* ========================================================
       16. CATEGORY EVENT DELEGATION
       ======================================================== */

    function initializeCategoryEvents() {
        const container = elements.productCategories;

        if (
            !container ||
            container.dataset.categoryEventsInitialized
        ) {
            return;
        }

        container.dataset.categoryEventsInitialized = "true";

        container.addEventListener("click", event => {
            const button = event.target.closest(
                "[data-category]"
            );

            if (!button || !container.contains(button)) {
                return;
            }

            selectProductCategory(
                button.dataset.category
            );
        });
    }

    /* ========================================================
       17. PRODUCT RENDERING ENTRY POINT
       Implemented fully in Chunk 3.
       ======================================================== */

    function renderProducts(items) {
        const container = elements.productResults;

        if (!container) return;

        if (
            !Array.isArray(items) ||
            items.length === 0
        ) {
            container.innerHTML = `
                <div class="col-span-full rounded-xl border border-gray-200 bg-white p-8 text-center">

                    <p class="text-sm text-gray-500">
                        No merchandise products found.
                    </p>

                </div>
            `;

            return;
        }

        container.innerHTML = items
            .map(product => renderProductCard(product))
            .join("");

        initializeProductCardEvents();
    }
    /* ============================================================
      CHUNK 3A — PRODUCT PRICING & NORMALIZATION
      ============================================================ */

    function findSummary(productId) {
        return state.summary.find(item =>
            String(item.productId) === String(productId)
        );
    }


    /* PRODUCT PRICING */

    function calculatePricing(price, percentage) {

        const originalPrice = Math.max(
            0,
            utils.number(price)
        );

        const discountPercentage = utils.clamp(
            utils.number(percentage),
            0,
            100
        );

        const discountAmount =
            originalPrice * discountPercentage / 100;

        return {
            originalPrice,
            discountPercentage,
            discountAmount,
            discountedPrice: Math.max(
                0,
                originalPrice - discountAmount
            )
        };
    }


    /* NORMALIZE PRODUCT */

    function normalizeProduct(product) {

        const pricing = calculatePricing(
            product.price ?? product.originalPrice,
            product.discountPercentage
        );

        return {
            ...product,
            ...pricing,

            rating: utils.number(product.rating),

            stock: Math.max(
                0,
                utils.number(product.stock)
            )
        };
    }


    /* ========================================================
   ENRICH PRODUCT — DJANGO ONLY
   ======================================================== */
    function enrichProduct(product) {
        return normalizeProduct(product);
    }
    /* ============================================================
      CHUNK 3B — PRODUCT CARD RENDERING
      ============================================================ */

    function renderProductCard(product) {

        const id = utils.escapeHTML(product.id);

        const saved = findSummary(product.id) || {};

        const fixture = state.fixtures.find(item =>
            String(item.id) === String(state.selectedFixtureId)
        );

        const pricing = calculatePricing(
            product.originalPrice ?? product.price,
            product.discountPercentage
        );

        const channels = Array.isArray(saved.channels)
            ? saved.channels
            : [];

        const fixtureName =
            fixture?.name ||
            saved.fixtureName ||
            "No fixture selected";

        const fixtureType = saved.fixtureType || "";

        const sellingPrice = Math.max(
            0,
            utils.number(
                saved.sellingPrice,
                pricing.discountedPrice
            )
        );

        const plannerDiscount = utils.clamp(
            utils.number(saved.plannerDiscount),
            0,
            100
        );

        const plannerPricing = calculatePricing(
            sellingPrice,
            plannerDiscount
        );

        const quantity = Math.max(
            1,
            utils.number(saved.quantity, 1)
        );

        const facings = Math.max(
            1,
            utils.number(saved.facings, 1)
        );

        const dimensions = product.dimensions
            ? `${utils.number(product.dimensions.width)} × ${utils.number(product.dimensions.height)} × ${utils.number(product.dimensions.depth)}`
            : "Not provided";

        return `

            <article
                class="product-card flex min-w-0 flex-col overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm transition-shadow hover:shadow-md"
                data-product-id="${id}">

                <!-- PRODUCT INFORMATION -->

                <div class="p-4">

                    <img
                        src="${utils.escapeHTML(product.thumbnail || "")}"
                        alt="${utils.escapeHTML(product.title || "Product")}"
                        loading="lazy"
                        class="mb-3 h-36 w-full rounded-lg bg-gray-50 object-contain sm:h-40">

                    <h3 class="min-h-10 line-clamp-2 font-semibold text-gray-900">
                        ${utils.escapeHTML(product.title || "Unnamed Product")}
                    </h3>

                    <!-- SKU AND BARCODE -->

                    <div class="mt-2 space-y-1 rounded-lg bg-gray-50 p-3">

                        <div class="flex justify-between gap-2">

                            <span class="text-xs text-gray-500">
                                SKU
                            </span>

                            <span class="text-xs font-semibold text-gray-800">
                                ${utils.escapeHTML(product.sku || "Not provided")}
                            </span>

                        </div>

                        <div class="flex justify-between gap-2">

                            <span class="text-xs text-gray-500">
                                Barcode
                            </span>

                            <span class="text-xs font-semibold text-gray-800">
                                ${utils.escapeHTML(product.barcode || "Not provided")}
                            </span>

                        </div>

                    </div>

                    <!-- CATEGORY -->

                    <p class="mt-2 text-xs text-gray-500">
                        ${utils.escapeHTML(product.category || "Uncategorized")}
                    </p>

                    <!-- PRODUCT METRICS -->

                    <div class="mt-4 grid grid-cols-2 gap-3">

                        ${[
                            [
                                "Original Price",
                                utils.money(pricing.originalPrice),
                                "text-gray-900"
                            ],
                            [
                                "Discounted Price",
                                utils.money(pricing.discountedPrice),
                                "text-green-700"
                            ],
                            [
                                "API Discount",
                                `${pricing.discountPercentage.toFixed(2)}%`,
                                "text-green-700"
                            ],
                            [
                                "Total Savings",
                                utils.money(pricing.discountAmount),
                                "text-green-700"
                            ],
                            [
                                "Available Stock",
                                utils.number(product.stock),
                                "text-gray-900"
                            ],
                            [
                                "Customer Rating",
                                `${utils.number(product.rating).toFixed(2)} / 5`,
                                "text-amber-600"
                            ],
                            [
                                "Dimensions",
                                dimensions,
                                "text-gray-800"
                            ],
                            [
                                "Product Weight",
                                product.weight ?? "Not provided",
                                "text-gray-800"
                            ]

                        ].map(([label, value, color]) => `

                            <div class="min-w-0">

                                <p class="text-xs text-gray-500">
                                    ${label}
                                </p>

                                <p class="mt-1 break-words text-sm font-semibold ${color}">
                                    ${utils.escapeHTML(value)}
                                </p>

                            </div>

                        `).join("")}

                    </div>

                </div>
                <!-- PRICE PLANNER -->
                <div
                    class="flex-1 space-y-4 p-4">

                    <div>

                        <h4 class="text-sm font-semibold text-gray-900">
                            Merchandise Price Planner
                        </h4>

                        <p class="mt-1 text-xs text-gray-500">
                            Configure selling price and additional discounts.
                        </p>

                    </div>

                    <!-- SELLING PRICE -->

                    <label class="block text-sm font-medium text-gray-700">

                        Selling Price

                        <input
                            type="number"
                            min="0"
                            step="0.01"
                            data-selling-price
                            value="${sellingPrice}"
                            class="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm">

                    </label>

                    <!-- ADDITIONAL DISCOUNT -->

                    <label class="block text-sm font-medium text-gray-700">

                        Additional Planner Discount (%)

                        <input
                            type="number"
                            min="0"
                            max="100"
                            step="0.01"
                            data-planner-discount
                            value="${plannerDiscount}"
                            class="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm">

                    </label>

                    <!-- SALES CHANNELS -->

                    <div>

                        <label class="block text-sm font-medium text-gray-700">
                            Sales Channels
                        </label>

                        <select
                            multiple
                            data-sales-channel
                            aria-label="Sales channels"
                            class="mt-1 min-h-28 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm">

                            ${CHANNELS.map(channel => `

                                <option
                                    value="${utils.escapeHTML(channel)}"
                                    ${channels.includes(channel) ? "selected" : ""}>

                                    ${utils.escapeHTML(channel)}

                                </option>

                            `).join("")}

                        </select>

                        <p class="mt-1 text-xs text-gray-500">
                            Hold Ctrl (Windows) or Command (Mac) to select multiple channels.
                        </p>

                    </div>

                    <!-- FINAL PRICE -->

                    <div class="rounded-lg border border-blue-100 bg-blue-50 p-3">

                        <p class="text-xs font-medium text-blue-900">
                            Final Planner Price
                        </p>

                        <p
                            data-planner-total
                            class="mt-1 text-xl font-bold text-blue-700">

                            ${utils.money(plannerPricing.discountedPrice)}

                        </p>

                    </div>

                </div>
                <!-- MERCHANDISE PLANOGRAM -->

                <div
                    class="space-y-3 p-4">

                    <div>

                        <h4 class="text-sm font-semibold text-gray-900">
                            Merchandise Planogram
                        </h4>

                        <p class="mt-1 text-xs text-gray-500">
                            Assign this product to a building fixture.
                        </p>

                    </div>

                    <!-- FIXTURE TYPE -->

                    <label class="block text-sm font-medium text-gray-700">

                        Fixture Type

                        <select
                            data-fixture-type
                            class="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm">

                            <option value="">
                                Select fixture
                            </option>

                            ${Object.entries(FIXTURES).map(([value, label]) => `

                                <option
                                    value="${utils.escapeHTML(value)}"
                                    ${fixtureType === value ? "selected" : ""}>

                                    ${utils.escapeHTML(label)}

                                </option>

                            `).join("")}

                        </select>

                    </label>

                    <!-- SELECTED FLOOR FIXTURE -->

                    <div class="rounded-lg border border-gray-200 bg-gray-50 p-3">

                        <p class="text-xs font-medium text-gray-500">
                            Selected Floor Fixture
                        </p>

                        <p
                            data-fixture-name
                            class="mt-1 break-words text-sm font-semibold text-gray-900">

                            ${utils.escapeHTML(fixtureName)}

                        </p>

                        <p class="mt-1 text-xs text-gray-500">
                            Select a fixture on the building floor plan to assign merchandise.
                        </p>

                    </div>

                    <!-- QUANTITY AND FACINGS -->

                    <div class="grid grid-cols-2 gap-3">

                        <label class="text-xs font-medium text-gray-600">

                            Quantity

                            <input
                                type="number"
                                min="1"
                                max="10000"
                                data-placement-quantity
                                value="${quantity}"
                                class="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm">

                        </label>

                        <label class="text-xs font-medium text-gray-600">

                            Facings

                            <input
                                type="number"
                                min="1"
                                data-placement-facings
                                value="${facings}"
                                class="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm">

                        </label>

                    </div>

                    <!-- 2D FIXTURE PREVIEW -->

                    <div
                        data-fixture-preview
                        class="min-w-0 overflow-hidden rounded-lg border border-gray-200 bg-white p-2">

                        ${renderFixturePreview(
                            product,
                            fixtureType,
                            { quantity }
                        )}

                    </div>

                    <!-- ADD PRODUCT -->

                    <button
                        type="button"
                        data-add-product="${id}"
                        ${fixture ? "" : "disabled"}
                        class="w-full rounded-lg bg-blue-600 px-3 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-gray-300">

                        Add to Selected Floor Fixture

                    </button>

                </div>


                <!-- SAVE PRODUCT PLANNER -->

                <div class="mt-auto border-t border-gray-100 p-4">

                    <button
                        type="button"
                        data-save-product="${id}"
                        class="w-full rounded-lg bg-green-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-green-700">

                        Save Product Planner

                    </button>

                </div>

            </article>

        `;
    }
    /* END OF RENDER PRODUCT CARD */

    /* ========================================================
      CHUNK 3D — 2D FIXTURE PREVIEW
      ======================================================== */

    function renderFixturePreview(product, fixtureType, options = {}) {

        const label = FIXTURES[fixtureType];

        if (!label) {
            return `
                <p class="py-6 text-center text-sm text-gray-400">
                    Select a valid fixture type to preview the display.
                </p>
            `;
        }

        const image = utils.escapeHTML(
            product?.thumbnail || ""
        );

        const title = utils.escapeHTML(
            product?.title || "Product"
        );

        const quantity = utils.clamp(
            Math.floor(utils.number(options.quantity, 3)),
            1,
            12
        );

        const imageHTML = (size = "h-10 w-10") => `
            <img
                src="${image}"
                alt="${title}"
                loading="lazy"
                class="${size} shrink-0 object-contain"
            >
        `;

        const productGroup = (count, size) =>
            Array.from(
                { length: count },
                () => imageHTML(size)
            ).join("");

        const layouts = {

            /* RETAIL SHELF */

            retail_shelf: `
                <div class="space-y-2">

                    ${[1, 2, 3].map(() => `
                        <div class="flex min-w-0 items-center
                            justify-center gap-2 border-b-4
                            border-gray-400 bg-gray-100 p-2">

                            ${productGroup(
                                Math.min(quantity, 4),
                                "h-9 w-9 sm:h-11 sm:w-11"
                            )}

                        </div>
                    `).join("")}

                </div>
            `,

            /* CLOTHING RACK */

            clothing_rack: `
                <div class="flex min-h-32 flex-col
                    items-center justify-center">

                    <div class="h-2 w-4/5 rounded bg-gray-500"></div>

                    <div class="flex max-w-full items-end justify-center gap-2">

                        ${Array.from(
                            { length: Math.min(quantity, 6) },
                            () => `
                                <div class="flex flex-col items-center">

                                    <span class="text-lg text-gray-500">
                                        ⌖
                                    </span>

                                    ${imageHTML(
                                        "h-12 w-9 sm:h-16 sm:w-12"
                                    )}

                                </div>
                            `
                        ).join("")}

                    </div>

                    <div class="h-2 w-4/5 rounded bg-gray-500"></div>

                </div>
            `,
            /* DISPLAY TABLE */
            display_table: `
                <div class="flex min-h-32 flex-col
                    items-center justify-center">

                    <div class="flex max-w-full flex-wrap
                        justify-center gap-2">

                        ${productGroup(
                            Math.min(quantity, 8),
                            "h-10 w-10 sm:h-14 sm:w-14"
                        )}

                    </div>

                    <div class="mt-2 h-3 w-4/5 rounded bg-amber-700"></div>

                    <div class="h-7 w-3/4 rounded-b bg-amber-800"></div>

                </div>
            `,
            /* DISPLAY CABINET */
            display_cabinet: `
                <div class="grid min-h-32 grid-cols-3 gap-2
                    rounded border-2 border-slate-400
                    bg-slate-100 p-2">

                    ${productGroup(
                        Math.min(quantity, 9),
                        "h-9 w-9 sm:h-11 sm:w-11"
                    )}

                </div>
            `,
            /* PROMOTIONAL ISLAND */
            promotional_island: `
                <div class="flex min-h-32 items-center justify-center">

                    <div class="flex w-4/5 min-w-0 flex-col
                        items-center rounded-lg border-2
                        border-blue-600 bg-blue-50 p-3">

                        <span class="mb-2 text-xs font-bold text-blue-700">
                            PROMOTION
                        </span>

                        <div class="flex max-w-full flex-wrap
                            justify-center gap-2">

                            ${productGroup(
                                Math.min(quantity, 8),
                                "h-9 w-9 sm:h-12 sm:w-12"
                            )}

                        </div>

                    </div>

                </div>
            `
        };

        return `
            <div class="w-full min-w-0">

                <p class="mb-2 text-center text-xs font-semibold text-gray-600">
                    ${utils.escapeHTML(label)} — 2D Preview
                </p>

                <div class="w-full overflow-hidden rounded-md bg-white">

                    ${layouts[fixtureType]}

                </div>

            </div>
        `;
    }
    /* ========================================================
      CHUNK 3D — LIVE PRICE RECALCULATION
      ======================================================== */
    function updatePlannerPrice(card) {

        if (!card) return;

        const sellingPriceInput = card.querySelector(
            "[data-selling-price]"
        );

        const discountInput = card.querySelector(
            "[data-planner-discount]"
        );

        const totalDisplay = card.querySelector(
            "[data-planner-total]"
        );

        if (!sellingPriceInput || !discountInput || !totalDisplay) {
            return;
        }

        const sellingPrice = utils.number(
            sellingPriceInput.value
        );

        const discount = utils.clamp(
            utils.number(discountInput.value),
            0,
            100
        );

        if (sellingPrice < 0) {
            totalDisplay.textContent = "Invalid selling price";
            return;
        }

        const pricing = calculatePricing(
            sellingPrice,
            discount
        );

        totalDisplay.textContent = utils.money(
            pricing.discountedPrice
        );
    }
    /* ========================================================
      CHUNK 3E — PRODUCT CARD EVENT HANDLING
      ======================================================== */
    function initializeProductCardEvents() {

        const container = elements.productResults;

        if (!container || container.dataset.eventsInitialized) {
            return;
        }

        container.dataset.eventsInitialized = "true";
        /* ====================================================
          PRODUCT CARD CLICK EVENTS
          ==================================================== */
        container.addEventListener("click", event => {

            const card = event.target.closest(".product-card");

            if (!card || !container.contains(card)) {
                return;
            }

            const productId = card.dataset.productId;

            if (!productId) return;

            /* ADD PRODUCT TO FIXTURE */

            const addButton = event.target.closest(
                "[data-add-product]"
            );

            if (addButton && card.contains(addButton)) {

                if (!addButton.disabled) {
                    addProductToFixture(productId, card);
                }

                return;
            }

            /* SAVE PRODUCT PLANNER */
            const saveButton = event.target.closest(
                "[data-save-product]"
            );

            if (saveButton && card.contains(saveButton)) {

                saveProductPlanner(productId, card);

                return;
            }

        }); // CLOSE CLICK EVENT LISTENER

        /* ====================================================
          PRODUCT CARD CHANGE EVENTS
          ==================================================== */

        container.addEventListener("change", event => {

            const card = event.target.closest(".product-card");

            if (!card || !container.contains(card)) {
                return;
            }

            // const product = products.find(
            //     item =>
            //         String(item.id) === String(card.dataset.productId)
            // );

            const product = state.products.find(
                item => String(item.id) === String(productId)
            );

            if (!product) return;

            /* UPDATE FIXTURE PREVIEW */

            if (event.target.matches("[data-fixture-type]")) {

                const preview = card.querySelector(
                    "[data-fixture-preview]"
                );

                if (preview) {

                    preview.innerHTML = renderFixturePreview(
                        product,
                        event.target.value,
                        {
                            quantity: card.querySelector(
                                "[data-placement-quantity]"
                            )?.value
                        }
                    );

                }

                return;
            }

            /* UPDATE PREVIEW QUANTITY */

            if (event.target.matches("[data-placement-quantity]")) {

                const preview = card.querySelector(
                    "[data-fixture-preview]"
                );

                if (preview) {

                    preview.innerHTML = renderFixturePreview(
                        product,
                        card.querySelector(
                            "[data-fixture-type]"
                        )?.value,
                        {
                            quantity: event.target.value
                        }
                    );

                }

                return;
            }

            /* RECALCULATE PLANNER PRICE */

            if (
                event.target.matches("[data-selling-price]") ||
                event.target.matches("[data-planner-discount]")
            ) {
                updatePlannerPrice(card);
            }

        });


        /* ====================================================
          LIVE PRICE INPUT EVENTS
          ==================================================== */

        container.addEventListener("input", event => {

            if (
                !event.target.matches("[data-selling-price]") &&
                !event.target.matches("[data-planner-discount]")
            ) {
                return;
            }

            const card = event.target.closest(".product-card");

            if (card) {
                updatePlannerPrice(card);
            }

        });

    }
    /* ========================================================
      CHUNK 3E — SAVE PRODUCT PLANNER
      ======================================================== */
    function saveProductPlanner(productId, card) {

        if (!card) return false;

        const product = state.products.find(
            item => String(item.id) === String(productId)
        );

        if (!product) {

            utils.showSummaryMessage(
                "Product could not be found.",
                false
            );

            return false;
        }

        /* READ PRICING INPUTS */

        const sellingPrice = utils.number(
            card.querySelector("[data-selling-price]")?.value,
            product.discountedPrice
        );

        const plannerDiscount = utils.number(
            card.querySelector("[data-planner-discount]")?.value
        );

        /* VALIDATE PRICING */

        if (
            !Number.isFinite(sellingPrice) ||
            sellingPrice < 0 ||
            !Number.isFinite(plannerDiscount) ||
            plannerDiscount < 0 ||
            plannerDiscount > 100
        ) {

            utils.showSummaryMessage(
                "Enter a valid selling price and discount between 0 and 100.",
                false
            );

            return false;
        }

        /* CALCULATE FINAL PRICE */

        const pricing = calculatePricing(
            sellingPrice,
            plannerDiscount
        );

        /* READ SALES CHANNELS */

        const channels = Array.from(
            card.querySelector("[data-sales-channel]")?.selectedOptions || []
        )
            .map(option => option.value)
            .filter(channel => CHANNELS.includes(channel));

        /* READ FIXTURE SETTINGS */

        const fixtureType = card.querySelector(
            "[data-fixture-type]"
        )?.value || "";

        const quantity = utils.number(
            card.querySelector("[data-placement-quantity]")?.value,
            1
        );

        const facings = utils.number(
            card.querySelector("[data-placement-facings]")?.value,
            1
        );

        /* VALIDATE PLACEMENT SETTINGS */

        if (
            !Number.isInteger(quantity) ||
            quantity < 1 ||
            quantity > 10000 ||
            !Number.isInteger(facings) ||
            facings < 1 ||
            facings > quantity
        ) {

            utils.showSummaryMessage(
                "Quantity must be between 1 and 10,000. Facings must be positive whole numbers and cannot exceed quantity.",
                false
            );

            return false;
        }

        /* PRESERVE EXISTING FIXTURE ASSIGNMENT */

        const selectedFixture = getSelectedFixture();

        const fixtureId =
            selectedFixture?.id ??
            existing.fixtureId ??
            state.selectedFixtureId ??
            null;

        const fixtureName =
            selectedFixture?.name ??
            existing.fixtureName ??
            "";

        /* BUILD MERCHANDISE RECORD */

        const record = {

            productId: product.id,

            title: product.title,

            category: product.category,

            originalPrice: product.originalPrice,

            apiDiscountPercentage: product.discountPercentage,

            apiDiscountedPrice: product.discountedPrice,

            sellingPrice: pricing.originalPrice,

            plannerDiscount: pricing.discountPercentage,

            finalSellingPrice: pricing.discountedPrice,

            channels,

            fixtureType,

            fixtureId,

            fixtureName,

            quantity,

            facings,

            rating: product.rating,

            stock: utils.number(product.stock),

            updatedAt: new Date().toISOString()

        };

        /* INSERT OR UPDATE SUMMARY */

        const index = state.summary.findIndex(
            item =>
                String(item.productId) === String(productId)
        );

        /* Preserve previous state for rollback */
        const previousSummary = [...state.summary];

        if (index < 0) {
            state.summary.push(record);
        } else {
            state.summary[index] = record;
        }

        /* PERSIST DATA */

        if (!persistSummary()) {

            state.summary = previousSummary;

            renderSummary();

            utils.showSummaryMessage(
                "Unable to save the product. Please try again.",
                false
            );

            return false;
        }

        /* REFRESH SUMMARY */

        renderSummary();

        utils.showSummaryMessage(
            `${product.title} saved successfully.`,
            true
        );

        return true;


    /* ========================================================
      CHUNK 3F — RENDER SUMMARY TABLE
      ======================================================== */
    function renderSummary() {

        const body = elements.summaryTableBody;

        if (!body) return;

        if (elements.summaryCount) {
            elements.summaryCount.textContent =
                `${state.summary.length} Products`;
        }

        if (!state.summary.length) {

            body.innerHTML = `
                <tr>
                    <td colspan="12"
                        class="px-4 py-10 text-center text-sm text-gray-500">
                        No saved merchandise selections yet.
                    </td>
                </tr>
            `;

            return;
        }

        body.innerHTML = state.summary.map(item => {

            const original = Math.max(
                0,
                utils.number(item.originalPrice)
            );

            const selling = Math.max(
                0,
                utils.number(item.sellingPrice, original)
            );

            const discount = utils.clamp(
                utils.number(item.plannerDiscount),
                0,
                100
            );

            const finalPrice = calculatePricing(
                selling,
                discount
            ).discountedPrice;

            const savings = Math.max(
                0,
                original - finalPrice
            );

            const channels = Array.isArray(item.channels)
                ? item.channels
                : [];

            const product = state.products.find(
                p => String(p.id) === String(item.productId)
            );

            const stock = utils.number(
                item.stock,
                utils.number(product?.stock)
            );

            const quantity = Math.max(
                1,
                utils.number(item.quantity, 1)
            );

            const fixture =
                FIXTURES[item.fixtureType] ||
                item.fixtureType ||
                "Not selected";

            const id = utils.escapeHTML(item.productId);

            const title = utils.escapeHTML(
                item.title || "Unnamed Product"
            );

            const category = utils.escapeHTML(
                item.category || "Uncategorized"
            );

            const fixtureName = utils.escapeHTML(
                item.fixtureName || "Not assigned"
            );

            return `
                <tr
                    data-summary-id="${id}"
                    class="border-b border-gray-100
                        transition-colors hover:bg-gray-50">

                    <td class="whitespace-nowrap px-4 py-3 text-gray-600">
                        ${category}
                    </td>

                    <td class="min-w-40 px-4 py-3 font-medium text-gray-900">
                        ${title}
                    </td>

                    <td class="whitespace-nowrap px-4 py-3 text-gray-700">
                        ${utils.money(original)}
                    </td>

                    <td class="px-4 py-3">

                        <input
                            type="number"
                            min="0"
                            step="0.01"
                            data-summary-price
                            aria-label="Selling price for ${title}"
                            value="${selling}"
                            class="w-28 max-w-full rounded-lg
                                border border-gray-300 px-2 py-2 text-sm">

                    </td>

                    <td class="whitespace-nowrap px-4 py-3
                        font-medium text-green-700">

                        ${utils.money(savings)}

                    </td>

                    <td class="whitespace-nowrap px-4 py-3 text-gray-700">
                        ${stock}
                    </td>

                    <td class="whitespace-nowrap px-4 py-3 text-amber-600">
                        ${utils.number(item.rating).toFixed(2)} / 5
                    </td>

                    <td class="px-4 py-3">

                        <select
                            multiple
                            data-summary-channels
                            aria-label="Sales channels for ${title}"
                            class="min-h-20 w-36 max-w-full rounded-lg
                                border border-gray-300 p-2 text-xs">

                            ${CHANNELS.map(channel => `
                                <option
                                    value="${utils.escapeHTML(channel)}"
                                    ${channels.includes(channel) ? "selected" : ""}>
                                    ${utils.escapeHTML(channel)}
                                </option>
                            `).join("")}

                        </select>

                    </td>

                    <td class="whitespace-nowrap px-4 py-3 text-gray-700">
                        ${fixtureName}
                    </td>

                    <td class="whitespace-nowrap px-4 py-3 text-gray-700">
                        ${utils.escapeHTML(fixture)}
                    </td>

                    <td class="whitespace-nowrap px-4 py-3 text-center text-gray-700">
                        ${quantity}
                    </td>

                    <td class="whitespace-nowrap px-4 py-3">

                        <div class="flex items-center gap-2">

                            <button
                                type="button"
                                data-summary-save="${id}"
                                class="rounded-lg bg-green-600 px-3 py-2
                                    text-xs font-semibold text-white
                                    hover:bg-green-700">

                                Save

                            </button>

                            <button
                                type="button"
                                data-summary-delete="${id}"
                                class="rounded-lg bg-red-50 px-3 py-2
                                    text-xs font-semibold text-red-700
                                    hover:bg-red-100">

                                Delete

                            </button>

                        </div>

                    </td>

                </tr>
            `;

        }).join("");

        initializeSummaryEvents();
    }

    /* ========================================================
      CHUNK 3F — SUMMARY TABLE EVENTS
      ======================================================== */

    function initializeSummaryEvents() {

        const body = elements.summaryTableBody;

        if (!body || body.dataset.eventsInitialized) {
            return;
        }

        body.dataset.eventsInitialized = "true";

        body.addEventListener("click", event => {

            const save = event.target.closest(
                "[data-summary-save]"
            );

            const remove = event.target.closest(
                "[data-summary-delete]"
            );

            if (save && body.contains(save)) {

                saveSummaryRow(save.dataset.summarySave);

                return;
            }

            if (remove && body.contains(remove)) {

                deleteSummaryRow(
                    remove.dataset.summaryDelete
                );

            }

        });

    }

    /* ========================================================
      CHUNK 3F — SAVE SUMMARY ROW
      ======================================================== */

    function saveSummaryRow(productId) {

        const record = findSummary(productId);

        const row = elements.summaryTableBody?.querySelector(
            `[data-summary-id="${CSS.escape(String(productId))}"]`
        );

        if (!record || !row) return;

        const priceInput = row.querySelector(
            "[data-summary-price]"
        );

        const price = Number(priceInput?.value);

        if (!Number.isFinite(price) || price < 0) {

            showSummaryMessage(
                "Please enter a valid selling price.",
                false
            );

            priceInput?.focus();

            return;
        }

        const channels = Array.from(
            row.querySelector(
                "[data-summary-channels]"
            )?.selectedOptions || []
        )
            .map(option => option.value)
            .filter(channel => CHANNELS.includes(channel));

        const pricing = calculatePricing(
            price,
            record.plannerDiscount
        );

        const previous = {
            ...record,
            channels: [...(record.channels || [])]
        };

        Object.assign(record, {

            sellingPrice: pricing.originalPrice,

            finalSellingPrice: pricing.discountedPrice,

            channels,

            updatedAt: new Date().toISOString()

        });

        if (!persistSummary()) {

            Object.assign(record, previous);

            return;
        }

        renderSummary();

        showSummaryMessage(
            `${record.title} updated successfully.`
        );

    }

    /* ========================================================
      CHUNK 3F — DELETE SUMMARY ROW
      ======================================================== */

    function deleteSummaryRow(productId) {

        const record = findSummary(productId);

        if (!record) return;

        if (!confirm(
            `Delete ${record.title} from the summary?`
        )) {
            return;
        }

        const previous = state.summary;

        state.summary = state.summary.filter(
            item =>
                String(item.productId) !== String(productId)
        );

        if (!persistSummary()) {

            state.summary = previous;

            renderSummary();

            return;
        }

        renderSummary();

        showSummaryMessage(
            `${record.title} deleted successfully.`
        );

    }

    /* ========================================================
      CHUNK 3F — SAVE ALL SUMMARY RECORDS
      ======================================================== */

    function saveAllSummary() {

        if (!state.summary.length) {

            utils.showSummaryMessage(
                "There are no records to save.",
                false
            );

            return;
        }

        const updates = [];

        const rows = elements.summaryTableBody
            ?.querySelectorAll("[data-summary-id]");

        if (!rows) return;

        /* VALIDATE ALL ROWS FIRST */

        for (const row of rows) {

            const record = findSummary(
                row.dataset.summaryId
            );

            if (!record) continue;

            const input = row.querySelector(
                "[data-summary-price]"
            );

            const price = Number(input?.value);

            if (!Number.isFinite(price) || price < 0) {

                utils.showSummaryMessage(
                    `Invalid selling price for ${record.title}.`,
                    false
                );

                input?.focus();

                return;
            }

            const channels = Array.from(
                row.querySelector(
                    "[data-summary-channels]"
                )?.selectedOptions || []
            )
                .map(option => option.value)
                .filter(channel => CHANNELS.includes(channel));

            updates.push({
                record,
                price,
                channels
            });

        }

        /* BACKUP EXISTING RECORDS */

        const previous = state.summary.map(item => ({
            ...item,
            channels: [...(item.channels || [])]
        }));

        /* APPLY UPDATES */

        updates.forEach(({ record, price, channels }) => {

            const pricing = calculatePricing(
                price,
                record.plannerDiscount
            );

            Object.assign(record, {

                sellingPrice: pricing.originalPrice,

                finalSellingPrice: pricing.discountedPrice,

                channels,

                updatedAt: new Date().toISOString()

            });

        });

        /* PERSIST CHANGES */

        if (!persistSummary()) {

            state.summary = previous;

            renderSummary();

            return;
        }

        renderSummary();

        utils.showSummaryMessage(
            `${updates.length} summary records saved successfully.`
        );

    }

    /* ========================================================
      CHUNK 3F — CLEAR ALL SUMMARY RECORDS
      ======================================================== */

    function clearAllSummary() {

        if (!state.summary.length) {
            utils.showSummaryMessage(
                "The summary is already empty.",
                false
            );
            return;
        }

        if (!confirm(
            "Are you sure you want to delete ALL saved merchandise summary records?"
        )) {
            return;
        }

        const previous = [...state.summary];

        state.summary = [];

        const saved = persistSummary();

        if (!saved) {
            state.summary = previous;
            renderSummary();

            utils.showSummaryMessage(
                "Unable to clear the summary. Please try again.",
                false
            );

            return;
        }

        renderSummary();

        utils.showSummaryMessage(
            "All summary records have been deleted.",
            true
        );
    }


    /* =========================================================
      CHUNK 3G — SUMMARY BUTTONS
      ========================================================= */

    let summaryButtonsInitialized = false;

    function initializeSummaryButtons() {

        if (summaryButtonsInitialized) return;

        summaryButtonsInitialized = true;

        elements.saveAllSummary?.addEventListener(
            "click",
            saveAllSummary
        );

        elements.clearAllSummary?.addEventListener(
            "click",
            clearAllSummary
        );

    }

    /* =========================================================
      CHUNK 3G — ADD PRODUCT TO FIXTURE
      ========================================================= */
    async function addProductToFixture(productId, card) {

        const fixture = getSelectedFixture();

        const notify = (message, success = true) => {
            if (
                utils &&
                typeof utils.showSummaryMessage === "function"
            ) {
                utils.showSummaryMessage(message, success);
            } else if (!success) {
                window.alert(message);
            } else {
                console.info(message);
            }
        };

        if (!fixture?.id || !card) {
            notify(
                "Please select a fixture on the floor plan first.",
                false
            );
            return;
        }

        const product = state.products.find(
            item => String(item.id) === String(productId)
        );

        const button = card.querySelector("[data-add-product]");

        if (!product || !button || button.disabled) {
            return;
        }

        const quantity = Number(
            card.querySelector("[data-placement-quantity]")?.value
        );

        const facings = Number(
            card.querySelector("[data-placement-facings]")?.value
        );

        if (
            !Number.isInteger(quantity) ||
            quantity < 1 ||
            quantity > 10000 ||
            !Number.isInteger(facings) ||
            facings < 1 ||
            facings > quantity
        ) {
            notify(
                "Quantity must be between 1 and 10,000. Facings must be between 1 and quantity.",
                false
            );
            return;
        }

        const originalText = button.textContent;

        button.disabled = true;
        button.textContent = "Adding...";

        try {

            // Django endpoint expects JSON request.body.
            await api.post(
                utils.endpoint(urls.addItem, fixture.id),
                {
                    product_id: product.id,
                    quantity,
                    facings
                }
            );

            if (!saveProductPlanner(productId, card)) {
                console.warn(
                    "Product was added to the fixture, but merchandise summary saving failed."
                );
            }

            await loadPlanogram(fixture.id);

            notify(
                `${product.title} added to ${fixture.name}.`
            );

        } catch (error) {

            console.error(
                "Unable to add product to fixture:",
                error
            );

            notify(
                error.message || "Unable to add product.",
                false
            );

        } finally {

            button.disabled = false;
            button.textContent = originalText;

        }
    }

    /* =========================================================
      CHUNK 3G — LOAD FIXTURE PLANOGRAM
      ========================================================= */

    async function loadPlanogram(fixtureId) {

        const container = elements.planogramContainer;

        if (!container || !fixtureId) return;

        const requestId = ++state.requests.planogram;

        utils.loading(
            container,
            "Loading fixture planogram..."
        );

        try {

            const data = await api.get(
                utils.endpoint(urls.fixturePlanogram, fixtureId)
            );

            // Ignore outdated responses.
            if (
                requestId !== state.requests.planogram ||
                String(state.selectedFixtureId) !== String(fixtureId)
            ) {
                return;
            }

            state.planogram = data;

            renderPlanogram(data);

            renderPlanogram2D(data);

        } catch (error) {

            if (requestId !== state.requests.planogram) {
                return;
            }

            console.error(
                "Planogram loading failed:",
                error
            );

            utils.loading(
                container,
                error.message || "Unable to load fixture planogram."
            );

        }

    }

    /* =========================================================
      CHUNK 4A — ASSIGN PRODUCT TO SHELF
      ========================================================= */
    async function assignProductToShelf(itemId, shelfId) {

        const fixtureId = state.selectedFixtureId;

        if (!fixtureId || !itemId || !shelfId) {
            throw new Error(
                "Missing fixture, product or destination shelf."
            );
        }

        try {

            return await api.postForm(
                utils.endpoint(
                    urls.updateFixtureProduct,
                    fixtureId,
                    itemId
                ),
                {
                    shelf_id: String(shelfId)
                }
            );

        } catch (error) {

            console.error(
                "Shelf assignment failed:",
                error
            );

            throw error;

        }

    }
    /* =========================================================
      CHUNK 4B — RENDER FIXTURE PLANOGRAM
      ========================================================= */

    function renderPlanogram(data) {

        const container = elements.planogramContainer;

        if (!container) return;

        const items = data.items ||
            data.planogram_items ||
            (
                Array.isArray(data.planogram)
                    ? data.planogram
                    : data.planogram?.items
            ) ||
            [];

        if (!Array.isArray(items)) {

            utils.loading(
                container,
                "Unable to load fixture products."
            );

            return;
        }

        if (!items.length) {

            container.innerHTML = `
                <p class="py-4 text-sm text-gray-500">
                    No products currently added to this fixture.
                </p>
            `;

            return;
        }

        container.innerHTML = items.map(item => {

            const product = item.product || item;

            const title = product.title || "Unnamed Product";

            const quantity = Math.max(
                1,
                utils.number(item.quantity, 1)
            );

            const facings = Math.max(
                1,
                utils.number(item.facings, 1)
            );

            const image = product.thumbnail || "";

            return `
                <div
                    class="mb-3 flex gap-4 rounded-xl border border-gray-200 bg-white p-3"
                    data-planogram-item="${utils.escapeHTML(item.id)}">

                    <div class="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-gray-100">

                        ${
                            image
                                ? `
                                    <img
                                        src="${utils.escapeHTML(image)}"
                                        alt="${utils.escapeHTML(title)}"
                                        loading="lazy"
                                        class="h-full w-full object-contain">
                                `
                                : `
                                    <span class="text-xs text-gray-400">
                                        No image
                                    </span>
                                `
                        }

                    </div>

                    <div class="min-w-0 flex-1">

                        <h4 class="text-sm font-semibold text-gray-900">
                            ${utils.escapeHTML(title)}
                        </h4>

                        <p class="mt-2 text-xs text-gray-600">
                            ${facings} facing${facings !== 1 ? "s" : ""}
                            · Qty: ${quantity}
                        </p>

                        <p class="mt-2 text-xs text-gray-500">
                            Weight: ${utils.number(product.weight)} (API units)
                        </p>

                        <p class="mt-1 text-xs text-gray-500">
                            Dimensions:
                            ${utils.number(product.width ?? product.dimensions?.width)} ×
                            ${utils.number(product.height ?? product.dimensions?.height)} ×
                            ${utils.number(product.depth ?? product.dimensions?.depth)}
                            (API units)
                        </p>

                        <button
                            type="button"
                            data-delete-planogram-item="${utils.escapeHTML(item.id)}"
                            class="mt-3 rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-700 hover:bg-red-100">

                            Remove

                        </button>

                    </div>

                </div>
            `;

        }).join("");

        initializePlanogramEvents();

    }

    /* =========================================================
      CHUNK 4C — RENDER 2D FIXTURE PLANOGRAM
      ========================================================= */

    function renderPlanogram2D(data) {

        const container = elements.planogramContainer;

        if (!container) return;

        const fixture = data.fixture || {};

        const width = utils.number(fixture.width);
        const depth = utils.number(fixture.depth);

        if (width <= 0 || depth <= 0) {

            console.error("Invalid fixture dimensions.");

            return;
        }

        // Sort shelves by position.
        const shelves = [...(data.shelves || [])]
            .sort((a, b) =>
                utils.number(a.position) - utils.number(b.position)
            );

        const unassigned = data.unassigned_items || [];

        const assigned = shelves.flatMap(
            shelf => shelf.items || []
        );

        const section = document.createElement("section");

        section.dataset.planogram2d = "";

        section.className = "mb-5 space-y-3";

        section.innerHTML = `

            <div class="flex flex-wrap items-center justify-between gap-2">

                <h4 class="text-sm font-semibold text-gray-900">
                    2D Fixture Layout
                </h4>

                <span class="text-xs text-gray-500">
                    ${width.toFixed(2)} m × ${depth.toFixed(2)} m
                </span>

            </div>

            <!-- FIXTURE CANVAS -->

            <div
                class="relative w-full overflow-hidden rounded-xl border-2 border-gray-400 bg-gray-100 p-3"
                style="
                    aspect-ratio:${width}/${depth};
                    min-height:190px;
                    max-height:420px;
                    background-image:
                        linear-gradient(#d1d5db 1px,transparent 1px),
                        linear-gradient(90deg,#d1d5db 1px,transparent 1px);
                    background-size:20px 20px;
                "
            >

                <div
                    class="relative z-10 flex h-full flex-col gap-2 overflow-y-auto"
                    data-shelf-container
                >

                    ${
                        shelves.map((shelf, index) => `

                            <div
                                data-shelf-id="${utils.escapeHTML(shelf.id)}"
                                class="flex min-h-16 flex-1 flex-col gap-2 rounded-lg border border-gray-300 bg-white/95 p-2 shadow-sm"
                            >

                                <div class="flex items-center justify-between">

                                    <span class="text-xs font-bold uppercase tracking-wide text-gray-600">
                                        ${utils.escapeHTML(
                                            shelf.name || `Shelf ${index + 1}`
                                        )}
                                    </span>

                                    <span class="text-xs text-gray-400">
                                        ${(shelf.items || []).length} products
                                    </span>

                                </div>

                                <div
                                    class="grid grid-cols-1 gap-2 sm:grid-cols-2"
                                    data-shelf-drop="${utils.escapeHTML(shelf.id)}"
                                >
                                    ${
                                        (shelf.items || []).map(item =>
                                            renderPlanogramProduct(item)
                                        ).join("")
                                        ||
                                        `
                                            <div
                                                data-empty-shelf
                                                class="flex min-h-10 items-center justify-center rounded-md border border-dashed border-gray-300 text-xs text-gray-400"
                                            >
                                                Drop products here
                                            </div>
                                        `
                                    }
                                </div>

                            </div>

                        `).join("")
                        ||
                        `
                            <div class="flex flex-1 items-center justify-center text-sm text-gray-500">
                                No shelves configured for this fixture.
                            </div>
                        `
                    }

                </div>

            </div>

            <!-- UNASSIGNED PRODUCTS DROP AREA -->

            <div
                data-unassigned-drop
                class="rounded-lg border border-amber-300 bg-amber-50 p-3"
            >

                <p class="mb-2 text-xs font-bold uppercase tracking-wide text-amber-800">
                    Unassigned Products (${unassigned.length})
                </p>

                <div
                    class="space-y-2"
                    data-unassigned-list
                >

                    ${
                        unassigned.map(item =>
                            renderPlanogramProduct(item, true)
                        ).join("")
                        ||
                        `
                            <div class="flex min-h-12 items-center justify-center rounded-lg border border-dashed border-amber-300 text-xs text-amber-700">
                                Drop products here to unassign them.
                            </div>
                        `
                    }

                </div>

            </div>


            <!-- PLANOGRAM STATISTICS -->

            <p class="text-xs text-gray-500">

                ${assigned.length + unassigned.length} total products

                · ${assigned.length} assigned

                · ${unassigned.length} unassigned

                · ${
                    assigned.reduce(
                        (sum, item) =>
                            sum + utils.number(item.facings),
                        0
                    )
                } assigned facings

            </p>

        `;

        // Replace previous 2D layout.
        container.querySelector(
            "[data-planogram2d]"
        )?.remove();

        container.prepend(section);

        initializePlanogramEvents();

    }

    /* =========================================================
      CHUNK 4D — REUSABLE PLANOGRAM PRODUCT
      ========================================================= */

    function renderPlanogramProduct(item, unassigned = false) {

        if (!item || typeof item !== "object") {
            return "";
        }

        // Django serializer returns flat product fields.
        const product = item.product || item;

        // Product information.
        const title =
            product.title ||
            item.product_title ||
            "Unnamed Product";

        const sku = product.sku || "";
        const barcode = product.barcode || "";

        const image =
            product.thumbnail ||
            product.images?.[0] ||
            "";

        // Product allocation.
        const facings = Math.max(
            1,
            Math.floor(utils.number(item.facings, 1))
        );

        const quantity = Math.max(
            0,
            Math.floor(utils.number(item.quantity))
        );

        const itemId = item.id;

        const productId =
            item.product_id ||
            product.product_id ||
            "";

        const shelfId = item.shelf_id ?? "";

        // Product availability.
        const isAvailableOnline =
            item.is_available_online === true;

        const isAvailableInStore =
            item.is_available_in_store === true;

        // Product facing indicators.
        const facingIndicators = Array.from(
            { length: Math.min(facings, 8) },
            () => `
                <span
                    class="h-3 w-2 rounded-sm border border-blue-500 bg-blue-200"
                ></span>
            `
        ).join("");

        return `

            <div
                draggable="true"

                data-planogram-item="${utils.escapeHTML(itemId)}"
                data-product-id="${utils.escapeHTML(productId)}"
                data-shelf-id="${utils.escapeHTML(shelfId)}"
                data-unassigned="${unassigned ? "true" : "false"}"

                class="flex min-w-0 cursor-grab items-center gap-3 rounded-lg border border-blue-300 bg-white p-2 shadow-sm transition hover:border-blue-400 hover:shadow active:cursor-grabbing"
            >

                <!-- PRODUCT IMAGE -->

                ${
                    image
                        ? `
                            <img
                                src="${utils.escapeHTML(image)}"
                                alt="${utils.escapeHTML(title)}"
                                loading="lazy"
                                class="h-14 w-14 shrink-0 rounded-lg border border-gray-200 bg-white object-contain"
                            >
                        `
                        : `
                            <div
                                class="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg border border-gray-200 bg-gray-50 text-xs text-gray-400"
                            >
                                No image
                            </div>
                        `
                }

                <!-- PRODUCT DETAILS -->

                <div class="min-w-0 flex-1">

                    <p class="break-words text-xs font-semibold text-gray-800">
                        ${utils.escapeHTML(title)}
                    </p>

                    ${
                        sku
                            ? `
                                <p class="mt-1 text-xs text-gray-500">
                                    SKU: ${utils.escapeHTML(sku)}
                                </p>
                            `
                            : ""
                    }

                    <!-- FACINGS -->

                    <div class="mt-1 flex flex-wrap gap-1">
                        ${facingIndicators}
                    </div>

                    <!-- QUANTITY -->

                    <p class="mt-1 text-xs text-gray-500">
                        ${facings} facing${facings !== 1 ? "s" : ""}
                        · Qty ${quantity}
                    </p>

                    <!-- AVAILABILITY -->

                    <div class="mt-1 flex flex-wrap gap-2">

                        ${
                            isAvailableOnline
                                ? `
                                    <span class="text-xs text-green-700">
                                        Online
                                    </span>
                                `
                                : ""
                        }

                        ${
                            isAvailableInStore
                                ? `
                                    <span class="text-xs text-blue-700">
                                        In-store
                                    </span>
                                `
                                : ""
                        }

                    </div>

                </div>

                <!-- ASSIGNMENT STATUS -->

                ${
                    unassigned
                        ? `
                            <span class="shrink-0 rounded-md bg-amber-50 px-2 py-1 text-xs font-medium text-amber-700">
                                Unassigned
                            </span>
                        `
                        : ""
                }

            </div>

        `;

    }

    /* =========================================================
      CHUNK 4E — DELETE PLANOGRAM ITEM
      ========================================================= */
    async function deletePlanogramItem(itemId, button) {

        const fixtureId = state.selectedFixtureId;

        if (!fixtureId) {

            utils.showSummaryMessage(
                "Please select a fixture first.",
                false
            );

            return;
        }

        if (!itemId) {

            utils.showSummaryMessage(
                "Invalid planogram product.",
                false
            );

            return;
        }

        if (!confirm(
            "Remove this product from the selected fixture?"
        )) {
            return;
        }

        const originalText = button?.textContent || "Remove";

        if (button) {
            button.disabled = true;
            button.textContent = "Removing...";
        }

        try {

            await api.post(
                utils.endpoint(
                    urls.deleteItem,
                    fixtureId,
                    itemId
                ),
                {}
            );

            // Refresh the selected fixture.
            await loadPlanogram(fixtureId);

            utils.showSummaryMessage(
                "Planogram product removed successfully."
            );

        } catch (error) {

            console.error(
                "Unable to remove planogram item:",
                error
            );

            utils.showSummaryMessage(
                error.message || "Unable to remove product.",
                false
            );

            if (button) {
                button.disabled = false;
                button.textContent = originalText;
            }

        }

    }
      /* =========================================================
      REFRESH SELECTED FIXTURE PLANOGRAM
      ========================================================= */

      async function refreshSelectedPlanogram() {

          if (!state.selectedFixtureId) {

              utils.showSummaryMessage(
                  "Please select a fixture first.",
                  false
              );

              return;

          }

          await loadPlanogram(state.selectedFixtureId);

      }
      /* =========================================================
      CHUNK 4E — PLANOGRAM ERROR HANDLER
      ========================================================= */
      function handlePlanogramError(error, fallbackMessage) {

          console.error(
              "Planogram operation failed:",
              error
          );

          const message =
              error?.message ||
              fallbackMessage ||
              "An unexpected planogram error occurred.";

          utils.showSummaryMessage(message, false);

      }
      /* =========================================================
        CHUNK 5A — LOAD FLOOR
        ========================================================= */
      async function loadFloor() {

          if (
              !elements.floorSelector ||
              !elements.floorCanvas
          ) {
              return;
          }

          const floorId = elements.floorSelector.value;

          if (!floorId) {

              utils.loading(
                  elements.floorCanvas,
                  "No floor selected."
              );

              return;
          }

          const requestId = ++state.requests.floor;
          // Reset fixture selection when changing floors.
          if (String(state.floorId) !== String(floorId)) {

              state.selectedFixtureId = null;

              // Invalidate outstanding planogram requests.
              state.requests.planogram++;

              utils.loading(
                  elements.fixtureDetails,
                  "Select a fixture on this floor."
              );

              utils.loading(
                  elements.planogramContainer,
                  "Select a fixture to view its planogram."
              );

          }

          state.floorId = floorId;

          utils.loading(
              elements.floorCanvas,
              "Loading floor plan..."
          );

          try {

              const data = await api.get(
                  utils.endpoint(urls.floor, floorId)
              );
              // Ignore outdated requests.
              if (requestId !== state.requests.floor) {
                  return;
              }

              if (!data.floor) {
                  throw new Error("Floor information is missing.");
              }

              const width = utils.number(data.floor.width);
              const height = utils.number(data.floor.height);

              if (width <= 0 || height <= 0) {
                  throw new Error("Invalid floor dimensions.");
              }

              state.floorData = data;

              state.rooms = Array.isArray(data.rooms)
                  ? data.rooms
                  : [];

              state.fixtures = Array.isArray(data.fixtures)
                  ? data.fixtures
                  : [];

              renderFloor(
                  data.floor,
                  data.architectural?.features || []
              );

              updateProductFixtureCards();

          } catch (error) {

              if (requestId !== state.requests.floor) {
                  return;
              }

              console.error(
                  "Floor loading failed:",
                  error
              );

              utils.loading(
                  elements.floorCanvas,
                  error.message || "Unable to load floor plan."
              );

          }

      }
      /* =========================================================
        CHUNK 5B — RENDER FLOOR
        ========================================================= */

      function renderFloor(floor, architecturalFeatures = []) {

          const canvas = elements.floorCanvas;

          if (!canvas) return;

          const width = utils.number(floor.width);
          const height = utils.number(floor.height);

          if (width <= 0 || height <= 0) {

              utils.loading(
                  canvas,
                  "Invalid floor dimensions."
              );

              return;
          }

          // Configure responsive floor canvas.
          canvas.style.position = "relative";
          canvas.style.width = "100%";
          canvas.style.minWidth = "0";
          canvas.style.aspectRatio = `${width} / ${height}`;
          canvas.style.overflow = "hidden";

          canvas.dataset.width = width;
          canvas.dataset.height = height;

          canvas.setAttribute(
              "aria-label",
              `Floor plan measuring ${width} by ${height} metres`
          );

          canvas.innerHTML = "";

          const fragment = document.createDocumentFragment();

          /* ARCHITECTURAL FEATURES */

          if (Array.isArray(architecturalFeatures)) {

              architecturalFeatures.forEach(feature => {

                  const x = utils.number(feature.x);
                  const y = utils.number(feature.y);

                  const featureWidth = utils.number(feature.width);
                  const featureHeight = utils.number(feature.height);

                  if (
                      featureWidth <= 0 ||
                      featureHeight <= 0
                  ) {
                      return;
                  }

                  const element = document.createElement("div");

                  const kind = String(
                      feature.kind || "default"
                  ).replace(/[^a-zA-Z0-9_-]/g, "");

                  element.className =
                      `floor-architecture floor-architecture--${kind}`;

                  element.style.left =
                      `${x / width * 100}%`;

                  element.style.top =
                      `${y / height * 100}%`;

                  element.style.width =
                      `${featureWidth / width * 100}%`;

                  element.style.height =
                      `${featureHeight / height * 100}%`;

                  fragment.appendChild(element);

              });

          }

          /* FLOOR ROOMS */

          state.rooms.forEach(room => {

              const roomWidth = utils.number(room.width);
              const roomHeight = utils.number(room.height);

              if (
                  roomWidth <= 0 ||
                  roomHeight <= 0
              ) {
                  return;
              }

              const element = document.createElement("div");

              element.className = "floor-room";

              element.style.left =
                  `${utils.number(room.x) / width * 100}%`;

              element.style.top =
                  `${utils.number(room.y) / height * 100}%`;

              element.style.width =
                  `${roomWidth / width * 100}%`;

              element.style.height =
                  `${roomHeight / height * 100}%`;

              element.style.background =
                  room.color || "#DBEAFE";

              element.textContent = room.name || "";

              element.title = room.name || "Floor room";

              fragment.appendChild(element);

          });

          /* FLOOR FIXTURES */

          state.fixtures.forEach(fixture => {

              const fixtureWidth = utils.number(fixture.width);
              const fixtureDepth = utils.number(fixture.depth);

              if (
                  fixtureWidth <= 0 ||
                  fixtureDepth <= 0
              ) {
                  return;
              }

              const element = document.createElement("button");

              element.type = "button";

              const fixtureType = String(
                  fixture.fixture_type ||
                  fixture.type ||
                  "shelf"
              ).replace(/[^a-zA-Z0-9_-]/g, "");

              element.className =
                  `floor-fixture floor-fixture--${fixtureType}`;

              const isSelected =
                String(state.selectedFixtureId) ===
                String(fixture.id);

              if (isSelected) {
                  element.classList.add("selected");
              }

              element.style.left =
                  `${utils.number(fixture.x) / width * 100}%`;

              element.style.top =
                  `${utils.number(fixture.y) / height * 100}%`;

              element.style.width =
                  `${fixtureWidth / width * 100}%`;

              element.style.height =
                  `${fixtureDepth / height * 100}%`;

              const fixtureLabel = document.createElement("span");

              fixtureLabel.className = "floor-fixture__label";

              fixtureLabel.textContent =
                  fixture.name || "Fixture";

              element.appendChild(fixtureLabel);

              element.title =
                  fixture.name || "Select fixture";

              element.setAttribute(
                  "aria-pressed",
                  String(isSelected)
              );

              element.setAttribute(
                  "aria-label",
                  `Select fixture: ${fixture.name || "Fixture"}`
              );

              element.addEventListener("click", () => {
                  selectFixture(fixture);
              });

              fragment.appendChild(element);

          });

          canvas.appendChild(fragment);

      }

      /* =========================================================
      GET SELECTED FIXTURE — SINGLE SOURCE OF TRUTH
      ========================================================= */

      // function getSelectedFixture() {

      //     const fixture = state.fixtures.find(item =>
      //         String(item.id) ===
      //         String(state.selectedFixtureId)
      //     ) || null;

      //     if (!fixture) {
      //         console.warn(
      //             "Selected fixture not found:",
      //             state.selectedFixtureId
      //         );
      //     }

      //     return fixture;
      // }

      function getSelectedFixture() {

          const fixture = state.fixtures.find(fixture =>
              String(fixture.id) ===
              String(state.selectedFixtureId)
          ) || null;

          console.log("SELECTED FIXTURE:", fixture);
          console.log("SELECTED FIXTURE ID:", state.selectedFixtureId);

          return fixture;
      }

      /* =========================================================
          CONSOLIDATED — SELECT FIXTURE
          ========================================================= */
      async function selectFixture(fixture) {

          if (!fixture || !fixture.id) return;

          // SINGLE SOURCE OF TRUTH.
          state.selectedFixtureId = String(fixture.id);

          // Invalidate previous planogram requests.
          state.requests.planogram++;

          // Refresh merchandise cards.
          updateProductFixtureCards();

          // Refresh floor selection appearance.
          if (state.floorData?.floor) {

              renderFloor(
                  state.floorData.floor,
                  state.floorData.architectural?.features || []
              );

          }

          // Display fixture information.
          if (elements.fixtureDetails) {

              const fixtureType =
                  FIXTURES[fixture.fixture_type] ||
                  FIXTURES[fixture.type] ||
                  fixture.fixture_type ||
                  fixture.type ||
                  "Unspecified";

              elements.fixtureDetails.innerHTML = `

                  <div class="space-y-4">

                      <div class="flex flex-wrap items-start justify-between gap-3">

                          <div class="min-w-0">

                              <h3 class="font-semibold text-gray-900">
                                  ${utils.escapeHTML(
                                      fixture.name || "Unnamed Fixture"
                                  )}
                              </h3>

                              <p class="mt-1 text-xs text-gray-500">
                                  ${utils.escapeHTML(fixtureType)}
                              </p>

                          </div>

                          <button
                              type="button"
                              id="deleteSelectedFixture"
                              class="rounded-lg bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">

                              Delete Fixture

                          </button>

                      </div>

                      <div class="grid grid-cols-2 gap-3">

                          <div class="rounded-lg bg-gray-50 p-3">

                              <p class="text-xs text-gray-500">
                                  Position
                              </p>

                              <p class="mt-1 text-sm font-semibold">
                                  ${utils.number(fixture.x).toFixed(1)} m,
                                  ${utils.number(fixture.y).toFixed(1)} m
                              </p>

                          </div>

                          <div class="rounded-lg bg-gray-50 p-3">

                              <p class="text-xs text-gray-500">
                                  Dimensions
                              </p>

                              <p class="mt-1 text-sm font-semibold">
                                  ${utils.number(fixture.width).toFixed(1)} ×
                                  ${utils.number(fixture.depth).toFixed(1)} m
                              </p>

                          </div>

                      </div>

                  </div>

              `;

              $("deleteSelectedFixture")?.addEventListener(
                  "click",
                  deleteSelectedFixture
              );

          }

          // Load selected fixture planogram.
          await loadPlanogram(fixture.id);

      }

      /* =========================================================
        CONSOLIDATED — UPDATE PRODUCT FIXTURE CARDS
        ========================================================= */

      function updateProductFixtureCards() {

          const container = elements.productResults;

          if (!container) return;

          const fixture = getSelectedFixture();

          container.querySelectorAll(".product-card").forEach(card => {

              const fixtureName = card.querySelector(
                  "[data-fixture-name]"
              );

              const addButton = card.querySelector(
                  "[data-add-product]"
              );

              if (fixtureName) {

                  fixtureName.textContent = fixture
                      ? fixture.name || "Selected Fixture"
                      : "No fixture selected";

              }

              if (addButton) {

                  addButton.disabled = !fixture;

                  addButton.title = fixture
                      ? `Add product to ${fixture.name || "selected fixture"}`
                      : "Select a floor fixture first";

              }

          });

      }
      /* ========================================================
        CHUNK 5D — DELETE SELECTED FIXTURE
        ======================================================== */
      async function deleteSelectedFixture() {

          const fixture = getSelectedFixture();

          if (!fixture) {
              showMessage("Please select a fixture first.", false);
              return;
          }

          if (!confirm(
              `Delete fixture "${fixture.name}" and its planogram?`
          )) {
              return;
          }

          const deleteButton = $("deleteSelectedFixture");

          if (deleteButton) {
              deleteButton.disabled = true;
              deleteButton.textContent = "Deleting...";
          }

          try {

              await api.get(
                  utils.endpoint(urls.deleteFixture, fixture.id),
                  {
                      method: "POST"
                  }
              );

              state.selectedFixtureId = null;
              // Invalidate outstanding planogram requests.
              state.requests.planogram++;
              // Reset fixture details.
              utils.loading(
                  elements.fixtureDetails,
                  "Select a fixture to view its details."
              );
              // Reset planogram.
              utils.loading(
                  elements.planogramContainer,
                  "Select a fixture to view its planogram."
              );
              // Refresh floor.
              await loadFloor();
              // Refresh merchandise cards.
              updateProductFixtureCards();

              showMessage("Fixture deleted successfully.");

          } catch (error) {

              console.error(
                  "Fixture deletion failed:",
                  error
              );

              if (deleteButton) {
                  deleteButton.disabled = false;
                  deleteButton.textContent = "Delete Fixture";
              }

              showMessage(
                  error.message || "Unable to delete fixture.",
                  false
              );

          }

      }
      /* ========================================================
        CHUNK 5E — CLEAR FLOOR FIXTURES
        ======================================================== */
      async function clearFloor() {

          if (!state.floorId) {
              utils.showMessage(
                  "Please select a floor first.",
                  false
              );
              return;
          }

          const button = elements.clearFloor;

          if (!confirm(
              "Are you sure you want to remove ALL fixtures from this floor?"
          )) {
              return;
          }

          if (button) {
              button.disabled = true;
              button.textContent = "Clearing...";
          }

          try {

              await api.post(
                  utils.endpoint(urls.clearFloor, state.floorId),
                  {}
              );

              // Clear selected fixture.
              state.selectedFixtureId = null;

              // Invalidate pending planogram requests.
              state.requests.planogram++;

              // Reset fixture details.
              utils.loading(
                  elements.fixtureDetails,
                  "Select a fixture to view its details."
              );

              // Reset planogram.
              utils.loading(
                  elements.planogramContainer,
                  "Select a fixture to view its planogram."
              );

              // Reload floor information.
              await loadFloor();

              // Update merchandise cards.
              updateProductFixtureCards();

              showMessage(
                  "All floor fixtures cleared successfully."
              );

          } catch (error) {

              console.error(
                  "Unable to clear floor fixtures:",
                  error
              );

              showMessage(
                  error.message || "Unable to clear floor fixtures.",
                  false
              );

          } finally {

              if (button) {
                  button.disabled = false;
                  button.textContent = "Clear Fixtures";
              }

          }

      }

      /* =========================================================
        CHUNK 5E — EXPORT FLOOR PLAN
        ========================================================= */

      async function exportFloor() {

          if (!state.floorId) {

              showMessage(
                  "Please select a floor first.",
                  false
              );

              return;
          }

          const button = elements.exportFloor;

          if (button) {
              button.disabled = true;
              button.textContent = "Exporting...";
          }

          let downloadUrl = null;

          try {

              // Request floor export from Django.
              const data = await api.get(
                  utils.endpoint(
                      urls.exportFloor,
                      state.floorId
                  ),
                  {
                      method: "POST"
                  }
              );

              // Validate backend response.
              if (!data || !data.success || !data.config) {

                  throw new Error(
                      data?.error ||
                      "No floor configuration was returned."
                  );
              }

              // Generate downloadable JSON.
              const blob = new Blob(
                  [
                      JSON.stringify(data.config, null, 2)
                  ],
                  {
                      type: "application/json"
                  }
              );

              downloadUrl = URL.createObjectURL(blob);

              // Create temporary download link.
              const link = document.createElement("a");

              link.href = downloadUrl;

              link.download =
                  `floor-${state.floorId}-plan.json`;

              document.body.appendChild(link);

              link.click();

              link.remove();

              showMessage(
                  data.message ||
                  "Floor plan exported successfully."
              );

          } catch (error) {

              console.error(
                  "Floor export failed:",
                  error
              );

              showMessage(
                  error.message ||
                  "Unable to export floor plan.",
                  false
              );

          } finally {

              if (downloadUrl) {
                  URL.revokeObjectURL(downloadUrl);
              }

              if (button) {
                  button.disabled = false;
                  button.textContent = "Export Drawing";
              }

          }

      }

      /* ========================================================
        CHUNK 5F — CREATE FIXTURE
        ======================================================== */
      async function createFixture(event) {

          event.preventDefault();

          if (!state.floorId) {
              utils.showMessage("Please select a floor first.", false);
              return;
          }

          const form = elements.fixtureForm;

          if (!form) return;

          const button = form.querySelector(
              'button[type="submit"]'
          );
          // Validate form fields.
          if (!form.checkValidity()) {
              form.reportValidity();
              return;
          }

          if (button?.disabled) return;
          // Collect fixture information.
          const fixture = {
              name: elements.fixtureName.value.trim(),
              type: elements.fixtureType.value,
              x: utils.number(elements.fixtureX.value, -1),
              y: utils.number(elements.fixtureY.value, -1),
              width: utils.number(elements.fixtureWidth.value, 0),
              depth: utils.number(elements.fixtureDepth.value, 0)
          };
          // Validate fixture information.
          if (
              !fixture.name ||
              !fixture.type ||
              fixture.x < 0 ||
              fixture.y < 0 ||
              fixture.width <= 0 ||
              fixture.depth <= 0
          ) {
              showMessage(
                  "Please enter valid fixture information.",
                  false
              );
              return;
          }
          // Validate floor boundaries.
          const floorWidth = utils.number(state.floorData?.floor?.width);
          const floorHeight = utils.number(state.floorData?.floor?.height);

          if (
              floorWidth > 0 &&
              floorHeight > 0 &&
              (
                  fixture.x + fixture.width > floorWidth ||
                  fixture.y + fixture.depth > floorHeight
              )
          ) {
              showMessage(
                  "The fixture must fit within the floor boundaries.",
                  false
              );
              return;
          }

          if (button) {
              button.disabled = true;
              button.textContent = "Adding Fixture...";
          }

          try {

              await api.post(
                  utils.endpoint(urls.addFixture, state.floorId),
                  fixture
              );
              // Reset form after successful creation.
              form.reset();
              // Reload floor.
              await loadFloor();

              showMessage("Fixture created successfully.");

          } catch (error) {

              console.error(
                  "Fixture creation failed:",
                  error
              );

              showMessage(
                  error.message || "Unable to create fixture.",
                  false
              );

          } finally {

              if (button) {
                  button.disabled = false;
                  button.textContent = "Add Fixture";
              }

          }

      }

      /* ========================================================
        CONSOLIDATED — INITIALIZE MERCHANDISE EVENTS
        ======================================================== */

      let merchandiseEventsInitialized = false;

      function initializeMerchandiseEvents() {

          if (merchandiseEventsInitialized) return;

          merchandiseEventsInitialized = true;

          // Floor selector
          elements.floorSelector?.addEventListener(
              "change",
              loadFloor
          );

          // Clear floor
          elements.clearFloor?.addEventListener(
              "click",
              clearFloor
          );

          // Export floor
          elements.exportFloor?.addEventListener(
              "click",
              exportFloor
          );

          // Product search
          elements.productSearch?.addEventListener(
              "input",
              event => {

                  clearTimeout(searchTimeout);

                  searchTimeout = setTimeout(() => {

                      state.search = event.target.value.trim();

                      applyProductFilters();

                  }, 350);

              }
          );

          // Product categories
          elements.productCategories?.addEventListener(
              "click",
              event => {

                  const button = event.target.closest(
                      "[data-category]"
                  );

                  if (!button) return;

                  setActiveCategory(
                      button.dataset.category
                  );

              }
          );

          // Create fixture
          elements.fixtureForm?.addEventListener(
              "submit",
              createFixture
          );

          console.log(
              "Merchandise events initialized successfully."
          );
      }

      /* =========================================================
        CHUNK 2B — RENDER PRODUCT CATEGORIES
        ========================================================= */

      function renderProductCategories() {

          const container = elements.productCategories;

          if (!container) return;

          const categories = [
              "all",
              ...new Set(
                  state.products
                      .map(product => product.category)
                      .filter(Boolean)
              )
          ].sort((a, b) =>
              a === "all" ? -1 :
              b === "all" ? 1 :
              a.localeCompare(b)
          );

          container.innerHTML = categories.map(category => {

              const active =
                  state.activeCategory === category;

              const label = category === "all"
                  ? "All Products"
                  : category
                      .replace(/-/g, " ")
                      .replace(/\b\w/g, letter =>
                          letter.toUpperCase()
                      );

              return `
                  <button
                      type="button"
                      data-category="${utils.escapeHTML(category)}"
                      aria-pressed="${active}"
                      class="shrink-0 whitespace-nowrap rounded-lg px-4 py-2
                          text-sm font-medium transition-colors
                          ${active
                              ? "bg-blue-600 text-white"
                              : "border border-gray-200 bg-white text-gray-700 hover:bg-gray-50"
                          }">

                      ${utils.escapeHTML(label)}

                  </button>
              `;

          }).join("");

      }


      /* =========================================================
        CHUNK 2C — SET ACTIVE CATEGORY
        ========================================================= */

      function setActiveCategory(category) {

          state.activeCategory = category || "all";

          renderProductCategories();

          applyProductFilters();

      }


      /* =========================================================
        CHUNK 2D — APPLY PRODUCT FILTERS
        ========================================================= */

      function applyProductFilters() {

          const search = String(state.search || "")
              .trim()
              .toLowerCase();

          const filtered = state.products.filter(product => {

              const matchesCategory =
                  state.activeCategory === "all" ||
                  product.category === state.activeCategory;

              const matchesSearch =
                  !search ||
                  [
                      product.title,
                      product.description,
                      product.category,
                      product.brand,
                      product.sku
                  ].some(value =>
                      String(value || "")
                          .toLowerCase()
                          .includes(search)
                  );

              return matchesCategory && matchesSearch;

          });

          renderProducts(filtered);

      }


      /* =========================================================
        CHUNK 2E — RENDER PRODUCTS
        ========================================================= */

      function renderProducts(items) {

          const container = elements.productResults;

          if (!container) return;

          if (!Array.isArray(items) || items.length === 0) {

              container.innerHTML = `
                  <div class="col-span-full rounded-xl border border-gray-200 bg-white p-8 text-center">

                      <p class="text-sm text-gray-500">
                          No merchandise products found.
                      </p>

                  </div>
              `;

              return;
          }

          container.innerHTML = items
              .map(product => renderProductCard(product))
              .join("");

          // Initialize delegated product-card events.
          initializeProductCardEvents();

          // Synchronize selected fixture information.
          updateProductFixtureCards();

      }
      /* =========================================================
        CHUNK 7B — CONSOLIDATED PLANOGRAM EVENTS
        ========================================================= */
      function initializePlanogramEvents() {

          const container = elements.planogramContainer;

          if (!container || container.dataset.planogramEvents) {
              return;
          }

          container.dataset.planogramEvents = "true";

          state.planogramBusy = false;
          state.dragging = null;

          // Refresh selected fixture.
          async function refreshPlanogram(fixtureId) {
              await loadPlanogram(fixtureId);
          }

          // Update shelf assignment.
          async function updateShelfAssignment(itemId, shelfId) {

              const fixtureId = state.selectedFixtureId;

              if (!fixtureId || !itemId) {
                  throw new Error("Invalid fixture or planogram item.");
              }

              return api.postForm(
                  utils.endpoint(
                      urls.updateFixtureProduct,
                      fixtureId,
                      itemId
                  ),
                  {
                      shelf_id: shelfId == null
                          ? "null"
                          : String(shelfId)
                  }
              );
          }

          // Persist global fixture ordering.
          async function persistProductOrder() {

              const fixtureId = state.selectedFixtureId;
              const data = state.planogram;

              if (!fixtureId || !data) {
                  throw new Error("Fixture planogram is unavailable.");
              }

              const layout = container.querySelector(
                  "[data-planogram2d]"
              );

              if (!layout) {
                  throw new Error("Fixture layout is unavailable.");
              }

              const elementsInOrder = [
                  ...layout.querySelectorAll("[data-planogram-item]")
              ];

              const orderedIds = elementsInOrder.map(element =>
                  Number(element.dataset.planogramItem)
              );

              const expectedIds = data.items.map(item =>
                  Number(item.id)
              );

              if (
                  orderedIds.length !== expectedIds.length ||
                  new Set(orderedIds).size !== orderedIds.length ||
                  orderedIds.some(id =>
                      !Number.isInteger(id) ||
                      !expectedIds.includes(id)
                  )
              ) {
                  throw new Error(
                      "Displayed product order does not match the fixture planogram."
                  );
              }

              const items = orderedIds.map((id, position) => ({
                  id,
                  position
              }));

              return api.post(
                  utils.endpoint(
                      urls.reorderFixtureProducts,
                      fixtureId
                  ),
                  { items }
              );
          }

          // 1. Remove products.
          container.addEventListener("click", async event => {

              const button = event.target.closest(
                  "[data-delete-planogram-item]"
              );

              if (
                  !button ||
                  !container.contains(button) ||
                  button.disabled ||
                  state.planogramBusy
              ) {
                  return;
              }

              const fixtureId = state.selectedFixtureId;
              const itemId = button.dataset.deletePlanogramItem;

              if (!fixtureId || !itemId) {
                  utils.showSummaryMessage(
                      "Invalid fixture or planogram product.",
                      false
                  );
                  return;
              }

              if (!confirm(
                  "Remove this product from the selected fixture?"
              )) {
                  return;
              }

              const originalText = button.textContent;

              state.planogramBusy = true;
              button.disabled = true;
              button.textContent = "Removing...";

              try {

                  await api.postForm(
                      utils.endpoint(
                          urls.removeFixtureProduct,
                          fixtureId,
                          itemId
                      ),
                      {}
                  );

                  await refreshPlanogram(fixtureId);

                  utils.showSummaryMessage(
                      "Planogram product removed successfully."
                  );

              } catch (error) {

                  console.error(error);

                  button.disabled = false;
                  button.textContent = originalText;

                  utils.showSummaryMessage(
                      error.message || "Unable to remove product.",
                      false
                  );

              } finally {

                  state.planogramBusy = false;

              }
          });

          // 2. Start dragging.
          container.addEventListener("dragstart", event => {

              const item = event.target.closest(
                  "[data-planogram-item]"
              );

              if (
                  !item ||
                  !container.contains(item) ||
                  state.planogramBusy
              ) {
                  event.preventDefault();
                  return;
              }

              state.dragging = {
                  itemId: item.dataset.planogramItem,
                  sourceShelf: item.dataset.shelfId || "",
                  element: item,
                  sourceParent: item.parentElement,
                  sourceNextSibling: item.nextSibling
              };

              event.dataTransfer.effectAllowed = "move";

              event.dataTransfer.setData(
                  "text/plain",
                  item.dataset.planogramItem
              );

              item.classList.add("opacity-50");
          });

          // 3. Allow valid drop targets.
          container.addEventListener("dragover", event => {

              if (!state.dragging || state.planogramBusy) {
                  return;
              }

              const target = event.target.closest(
                  "[data-shelf-drop], " +
                  "[data-planogram-item], " +
                  "[data-unassigned-drop]"
              );

              if (!target || !container.contains(target)) {
                  return;
              }

              event.preventDefault();
              event.dataTransfer.dropEffect = "move";
          });

          // 4. Handle product drops.
          container.addEventListener("drop", async event => {

              if (!state.dragging || state.planogramBusy) {
                  return;
              }

              const dragged = state.dragging;
              const draggedElement = dragged.element;

              const targetItem = event.target.closest(
                  "[data-planogram-item]"
              );

              const unassignedTarget = event.target.closest(
                  "[data-unassigned-drop]"
              );

              const shelfTarget = event.target.closest(
                  "[data-shelf-drop]"
              );

              if (
                  !targetItem &&
                  !unassignedTarget &&
                  !shelfTarget
              ) {
                  return;
              }

              event.preventDefault();

              const fixtureId = state.selectedFixtureId;

              if (!fixtureId) {
                  state.dragging = null;
                  return;
              }

              // Determine destination.
              let targetShelf = null;
              let targetItemId = null;

              if (unassignedTarget) {

                  targetShelf = null;

              } else if (targetItem) {

                  targetShelf = targetItem.dataset.shelfId || null;
                  targetItemId = targetItem.dataset.planogramItem;

              } else if (shelfTarget) {

                  targetShelf = shelfTarget.dataset.shelfDrop;

              }

              // Ignore dropping onto itself.
              if (
                  targetItemId &&
                  String(targetItemId) === String(dragged.itemId)
              ) {
                  state.dragging = null;
                  return;
              }

              // Identify destination container.
              let destinationContainer = null;

              if (targetItem) {

                  destinationContainer = targetItem.closest(
                      "[data-shelf-drop], [data-unassigned-list]"
                  );

              } else if (unassignedTarget) {

                  destinationContainer =
                      unassignedTarget.querySelector(
                          "[data-unassigned-list]"
                      ) || unassignedTarget;

              } else if (shelfTarget) {

                  destinationContainer = shelfTarget;

              }

              if (
                  !destinationContainer ||
                  !container.contains(destinationContainer)
              ) {
                  state.dragging = null;
                  return;
              }

              const originalShelf = dragged.sourceShelf;

              const newShelf = targetShelf == null
                  ? ""
                  : String(targetShelf);

              const assignmentChanged =
                  originalShelf !== newShelf;

              state.dragging = null;
              state.planogramBusy = true;

              draggedElement.classList.remove("opacity-50");

              let assignmentSaved = false;

              try {

                  // Remove empty shelf placeholder.
                  if (newShelf !== "") {

                      destinationContainer
                          .querySelector("[data-empty-shelf]")
                          ?.remove();

                  }

                  // Insert into destination.
                  if (targetItem) {

                      destinationContainer.insertBefore(
                          draggedElement,
                          targetItem
                      );

                  } else {

                      destinationContainer.appendChild(
                          draggedElement
                      );

                  }

                  draggedElement.dataset.shelfId = newShelf;

                  // Save shelf assignment first.
                  if (assignmentChanged) {

                      await updateShelfAssignment(
                          dragged.itemId,
                          newShelf === "" ? null : newShelf
                      );

                      assignmentSaved = true;

                  }

                  // Save complete global ordering.
                  await persistProductOrder();

                  // Reload authoritative database state.
                  await refreshPlanogram(fixtureId);

                  utils.showSummaryMessage(
                      "Planogram product order updated successfully."
                  );

              } catch (error) {

                  console.error(
                      "Planogram drag-and-drop failed:",
                      error
                  );

                  // Restore original DOM location.
                  if (dragged.sourceParent) {

                      if (
                          dragged.sourceNextSibling &&
                          dragged.sourceNextSibling.parentElement ===
                              dragged.sourceParent
                      ) {

                          dragged.sourceParent.insertBefore(
                              draggedElement,
                              dragged.sourceNextSibling
                          );

                      } else {

                          dragged.sourceParent.appendChild(
                              draggedElement
                          );

                      }
                  }

                  draggedElement.dataset.shelfId = originalShelf;

                  // Roll back shelf assignment if necessary.
                  if (assignmentSaved) {

                      try {

                          await updateShelfAssignment(
                              dragged.itemId,
                              originalShelf === ""
                                  ? null
                                  : originalShelf
                          );

                      } catch (rollbackError) {

                          console.error(
                              "Shelf assignment rollback failed:",
                              rollbackError
                          );

                          utils.showSummaryMessage(
                              "Rollback failed. Please reload the fixture.",
                              false
                          );

                          return;
                      }
                  }

                  // Attempt to restore original global ordering.
                  try {

                      await persistProductOrder();

                  } catch (rollbackError) {

                      console.error(
                          "Ordering rollback failed:",
                          rollbackError
                      );

                  }

                  utils.showSummaryMessage(
                      error.message || "Unable to update planogram.",
                      false
                  );

              } finally {

                  state.planogramBusy = false;

              }
          });

            container.addEventListener("dragend", event => {

              const item = event.target.closest(
                  "[data-planogram-item]"
              );

              item?.classList.remove("opacity-50");

              state.dragging = null;
          });

      }
      /* ========================================================
      CHUNK 7D — SYNCHRONIZED PLANOGRAM LOADING
      ======================================================== */
      async function loadPlanogram(fixtureId) {

        const container = elements.planogramContainer;

        if (!container || !fixtureId) return;

        const requestId = ++state.requests.planogram;

        utils.loading(
            container,
            "Loading fixture planogram..."
        );

        try {

            const data = await api.get(
                utils.endpoint(
                    urls.fixturePlanogram,
                    fixtureId
                )
            );

            if (
                requestId !== state.requests.planogram ||
                String(state.selectedFixtureId) !== String(fixtureId)
            ) {
                return;
            }

            if (!data || !Array.isArray(data.items)) {
                throw new Error(
                    "Invalid planogram response from Django."
                );
            }

            state.planogram = data;

            renderPlanogram(data);
            renderPlanogram2D(data);

        } catch (error) {

            if (requestId !== state.requests.planogram) {
                return;
            }

            console.error(
                "Planogram loading failed:",
                error
            );

            utils.loading(
                container,
                error.message || "Unable to load fixture planogram."
            );
        }
    }
  /* =========================================================
    CHUNK 8B — CATEGORY STATE SYNCHRONIZATION
    ========================================================= */
  function setActiveCategory(category) {

      const validCategory = String(category || "all");

      state.activeCategory = validCategory;

      renderProductCategories();

      applyProductFilters();

  };
}
console.log(
    "SCOPE TEST 2 — initialize:",
    typeof initialize
);
console.log("FINAL SCOPE CHECK", {
    initialize: typeof initialize,
    initializePlanogramEvents: typeof initializePlanogramEvents,
    loadPlanogram: typeof loadPlanogram,
    setActiveCategory: typeof setActiveCategory
});
/* =========================================================
        CHUNK 6D — INITIALIZE APPLICATION
        ========================================================= */
        async function initialize() {

          console.log("STEP 1: Initialization started");

          initializeMerchandiseEvents();

          console.log("STEP 2: Events initialized");

          initializeSummaryButtons();
          initializeSummaryEvents();

          console.log("STEP 3: Summary events initialized");

          console.log("Floor selector:", elements.floorSelector);
          console.log("Floor canvas:", elements.floorCanvas);
          console.log("Product results:", elements.productResults);

          renderSummary();

          console.log("STEP 4: Summary rendered");

          if (
              elements.floorSelector &&
              elements.floorCanvas &&
              elements.floorSelector.value
          ) {
              console.log("STEP 5: Starting floor loading");

              await loadFloor();

              console.log("STEP 6: Floor loading finished");
          }

          if (elements.productResults) {

              console.log("STEP 7: Starting merchandise loading");

              await loadProducts();

              console.log("STEP 8: Merchandise loading finished");
          }

          console.log("STEP 9: Initialization completed");
      }
      console.log(
            "SCOPE TEST 1 — initialize:",
            typeof initialize
      );
  /* ========================================================
    START APPLICATION
    ======================================================== */
  initialize().catch(error => {

      console.error(
          "Merchandise initialization failed:",
          error
      );

  });
})();
