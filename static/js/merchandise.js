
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
        selectedFixture: null,

        products: [],
        dummyProducts: [],
        dummyProductsPromise: null,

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

        activeCardTabs: {}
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
       CHUNK 2 CONTINUES BELOW
       ======================================================== */
    /* ========================================================
       9. DUMMYJSON PRODUCT ENRICHMENT
       ======================================================== */

    async function loadDummyJSON() {
        try {
            const response = await fetch(
                "https://dummyjson.com/products?limit=0"
            );

            if (!response.ok) {
                throw new Error(
                    "DummyJSON product request failed."
                );
            }

            const data = await response.json();

            state.dummyProducts = Array.isArray(dummyJSONdata.products)
                ? dummyJSONdata.products
                : [];

            return state.dummyProducts;

        } catch (error) {
            console.warn(
                "DummyJSON enrichment unavailable. Using catalogue data.",
                error
            );

            state.dummyProducts = [];

            return [];
        }
    }

    /* ========================================================
       10. PRODUCT ENRICHMENT
       ======================================================== */

    function enrichProduct(product) {
        const matching = state.dummyProducts.find(
            item => String(item.id) === String(product.id)
        );

        if (!matching) {
            return normalizeProduct(product);
        }

        const prefer = (primary, fallback) =>
            primary !== null &&
            primary !== undefined &&
            primary !== ""
                ? primary
                : fallback;

        return normalizeProduct({
            ...product,

            rating: prefer(
                product.rating,
                matching.rating
            ),

            price: prefer(
                product.price,
                matching.price
            ),

            discountPercentage: prefer(
                product.discountPercentage,
                matching.discountPercentage
            ),

            stock: prefer(
                product.stock,
                matching.stock
            ),

            weight: prefer(
                product.weight,
                matching.weight
            ),

            dimensions: prefer(
                product.dimensions,
                matching.dimensions
            ),

            thumbnail: prefer(
                product.thumbnail,
                matching.thumbnail
            ),

            images: product.images?.length
                ? product.images
                : matching.images,

            category: prefer(
                product.category,
                matching.category
            )
        });
    }

    /* ========================================================
       11. LOAD PRODUCTS FROM DJANGO
       ======================================================== */

    async function loadProducts(search = "") {
        // console.log("LOADPRODUCTS VERSION CHECK: NEW FUNCTION RUNNING");

        // console.log("Product container:", elements.productResults);

        // console.log("DummyJSON promise:", state.dummyProductsPromise);
        // const container = elements.productResults;

        // if (!container) return;
        console.log("LOADPRODUCTS VERSION A EXECUTED");
        alert("NEW LOADPRODUCTS FUNCTION EXECUTED");

        console.log("NEW LOADPRODUCTS FUNCTION EXECUTED");

        const container = elements.productResults;

        console.log("PRODUCT CONTAINER:", container);

        if (!container) {
            console.error("PRODUCT CONTAINER NOT FOUND");
            return;
        }

        const requestId = ++state.requests.products;

        state.search = search.trim();

        utils.loading(
            container,
            "Loading merchandise..."
        );

        try {

            // Load all products from DummyJSON.
            if (!state.dummyProductsPromise) {
                state.dummyProductsPromise = loadDummyJSON();
            }

            console.log("WAITING FOR DUMMYJSON...");
            const dummyProducts = await state.dummyProductsPromise;
            console.log("DUMMYJSON PROMISE RESOLVED:", dummyProducts);

            console.log("DUMMYJSON PRODUCT COUNT:", dummyProducts?.length);

            // Ignore outdated requests.
            if (requestId !== state.requests.products) {
                return;
            }

            if (!Array.isArray(dummyProducts)) {
                throw new Error("Invalid DummyJSON product response.");
            }

            // DummyJSON is the sole product source.
            let products = dummyProducts.map(enrichProduct);

            // Apply text search locally.
            if (state.search) {

                const query = state.search.toLowerCase();

                products = products.filter(product =>
                    String(product.title || "").toLowerCase().includes(query) ||
                    String(product.category || "").toLowerCase().includes(query) ||
                    String(product.brand || "").toLowerCase().includes(query)
                );

            }

            state.products = products;

            state.categories = [
                ...new Set(
                    dummyProducts
                        .map(product => product.category)
                        .filter(Boolean)
                )
            ].sort((a, b) => a.localeCompare(b));

            // Reset invalid category selections.
            if (
                state.activeCategory !== "all" &&
                !state.categories.includes(state.activeCategory)
            ) {
                state.activeCategory = "all";
            }

            console.log(
                "DUMMYJSON PRODUCTS LOADED:",
                dummyProducts.length
            );

            console.log(
                "PRODUCTS DISPLAYED:",
                state.products.length
            );

            renderProductCategories();

            applyProductFilters();

            console.log("PRODUCT RENDERING COMPLETED");

        } catch (error) {

            if (requestId !== state.requests.products) {
                return;
            }

            console.error(
                "DummyJSON product loading failed:",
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

    /* ========================================================
       END CHUNK 2
       ======================================================== */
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


    /* ENRICH PRODUCT */

    function enrichProduct(product) {

        const matching = state.dummyProducts.find(item =>
            String(item.id) === String(product.id)
        );

        if (!matching) {
            return normalizeProduct(product);
        }

        const prefer = (primary, fallback) =>
            primary !== null &&
            primary !== undefined &&
            primary !== ""
                ? primary
                : fallback;

        return normalizeProduct({

            ...product,

            rating: prefer(
                product.rating,
                matching.rating
            ),

            price: prefer(
                product.price ?? product.originalPrice,
                matching.price
            ),

            discountPercentage: prefer(
                product.discountPercentage,
                matching.discountPercentage
            ),

            stock: prefer(
                product.stock,
                matching.stock
            ),

            weight: prefer(
                product.weight,
                matching.weight
            ),

            dimensions: prefer(
                product.dimensions,
                matching.dimensions
            ),

            thumbnail: prefer(
                product.thumbnail,
                matching.thumbnail
            ),

            images: product.images?.length
                ? product.images
                : matching.images,

            category: prefer(
                product.category,
                matching.category
            )

        });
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

        const activeTab =
            state.activeCardTabs?.[String(product.id)] || "price";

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


                <!-- PRODUCT CARD NAVIGATION -->

                <div class="grid grid-cols-2 border-y border-gray-200">

                    <button
                        type="button"
                        data-card-tab="price"
                        aria-selected="${activeTab === "price"}"
                        class="border-b-2 px-3 py-3 text-sm font-semibold
                        ${activeTab === "price"
                            ? "border-blue-600 bg-white text-blue-700"
                            : "border-transparent text-gray-500"}">

                        Price Planner

                    </button>

                    <button
                        type="button"
                        data-card-tab="planogram"
                        aria-selected="${activeTab === "planogram"}"
                        class="border-b-2 px-3 py-3 text-sm font-semibold
                        ${activeTab === "planogram"
                            ? "border-blue-600 bg-white text-blue-700"
                            : "border-transparent text-gray-500"}">

                        Planogram

                    </button>

                </div>

                <!-- PRICE PLANNER -->

                <div
                    data-card-panel="price"
                    class="${activeTab === "price" ? "" : "hidden"} flex-1 space-y-4 p-4">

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
                    data-card-panel="planogram"
                    class="${activeTab === "planogram" ? "" : "hidden"} space-y-3 p-4">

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

            /* PRODUCT CARD TABS */
            const tab = event.target.closest(
                "[data-card-tab]"
            );

            if (!tab || !card.contains(tab)) return;

            const selected = tab.dataset.cardTab;

            if (!["price", "planogram"].includes(selected)) {
                return;
            }

            // Use centralized application state
            state.activeCardTabs[productId] = selected;

            card.querySelectorAll("[data-card-tab]").forEach(button => {

                const active =
                    button.dataset.cardTab === selected;

                button.setAttribute(
                    "aria-selected",
                    String(active)
                );

                button.classList.toggle(
                    "border-blue-600",
                    active
                );

                button.classList.toggle(
                    "text-blue-700",
                    active
                );

            });


            card.querySelectorAll("[data-card-panel]").forEach(panel => {

                panel.classList.toggle(
                    "hidden",
                    panel.dataset.cardPanel !== selected
                );

            });

        });
        /* ====================================================
          PRODUCT CARD CHANGE EVENTS
          ==================================================== */
        container.addEventListener("change", event => {

            const card = event.target.closest(".product-card");

            if (!card || !container.contains(card)) {
                return;
            }

            const product = products.find(
                item =>
                    String(item.id) === String(card.dataset.productId)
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

        if (!card) return;

        const product = products.find(
            item => String(item.id) === String(productId)
        );

        if (!product) {

            showSummaryMessage(
                "Product could not be found.",
                false
            );

            return;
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
            showSummaryMessage(
                "Enter a valid selling price and discount between 0 and 100.",
                false
            );
            return;
        }
        /* CALCULATE FINAL PRICE */
        const pricing = calculatePricing(
            sellingPrice,
            plannerDiscount
        );
        /* READ SALES CHANNELS */
        const channels = Array.from(
            card.querySelector(
                "[data-sales-channel]"
            )?.selectedOptions || []
        )
            .map(option => option.value)
            .filter(channel => CHANNELS.includes(channel));
        /* READ FIXTURE SETTINGS */
        const fixtureType = card.querySelector(
            "[data-fixture-type]"
        )?.value || "";

        const quantity = utils.number(
            card.querySelector(
                "[data-placement-quantity]"
            )?.value,
            1
        );

        const facings = utils.number(
            card.querySelector(
                "[data-placement-facings]"
            )?.value,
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

            showSummaryMessage(
                "Quantity must be between 1 and 10,000. Facings must be positive whole numbers and cannot exceed quantity.",
                false
            );

            return;
        }
        /* PRESERVE EXISTING FIXTURE ASSIGNMENT */
        const existing = findSummary(productId) || {};

        const fixtureId =
            selectedFixture?.id ??
            existing.fixtureId ??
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
        const index = summary.findIndex(
            item =>
                String(item.productId) === String(productId)
        );

        if (index < 0) {

            summary.push(record);

        } else {

            summary[index] = record;

        }
        /* PERSIST DATA */
        if (!persistSummary()) {
            return;
        }
        /* REFRESH SUMMARY */
        renderSummary();

        showSummaryMessage(
            `${product.title} saved successfully.`
        );
    }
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

        const previous = summary;

        summary = summary.filter(
            item =>
                String(item.productId) !== String(productId)
        );

        if (!persistSummary()) {

            summary = previous;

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

        if (!summary.length) {

            showSummaryMessage(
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

                showSummaryMessage(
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
        const previous = summary.map(item => ({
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

            summary = previous;

            renderSummary();

            return;
        }

        renderSummary();

        showSummaryMessage(
            `${updates.length} summary records saved successfully.`
        );

    }
    /* ========================================================
      CHUNK 3F — CLEAR ALL SUMMARY RECORDS
      ======================================================== */
    function clearAllSummary() {

        if (!summary.length) {

            showSummaryMessage(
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

        const previous = summary;

        summary = [];

        if (!persistSummary()) {

            summary = previous;

            renderSummary();

            return;
        }

        renderSummary();

        showSummaryMessage(
            "All summary records have been deleted."
        );

    }
      /* =========================================================
        CHUNK 3G — SUMMARY BUTTONS
        ========================================================= */
      function initializeSummaryButtons() {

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

          if (!selectedFixture || !card) {

              showSummaryMessage(
                  "Please select a fixture on the floor plan first.",
                  false
              );

              return;
          }

          const product = products.find(
              item => String(item.id) === String(productId)
          );

          const button = card.querySelector(
              "[data-add-product]"
          );

          if (!product || !button || button.disabled) return;

          const quantity = Number(
              card.querySelector("[data-placement-quantity]")?.value
          );

          const facings = Number(
              card.querySelector("[data-placement-facings]")?.value
          );

          // Validate placement.
          if (
              !Number.isInteger(quantity) ||
              quantity < 1 ||
              quantity > 10000 ||
              !Number.isInteger(facings) ||
              facings < 1 ||
              facings > quantity
          ) {

              showSummaryMessage(
                  "Quantity must be between 1 and 10,000. Facings must be between 1 and quantity.",
                  false
              );

              return;
          }

          const fixture = selectedFixture;

          const originalText = button.textContent;

          button.disabled = true;
          button.textContent = "Adding...";

          try {

              // Add product through the API.
              await api.get(
                  utils.endpoint(urls.addItem, fixture.id),
                  {
                      method: "POST",

                      headers: {
                          "Content-Type": "application/json"
                      },

                      body: JSON.stringify({
                          product_id: product.id,
                          quantity,
                          facings
                      })
                  }
              );

              // Save the product planner.
              saveProductPlanner(productId, card);

              // Refresh fixture planogram.
              await loadPlanogram(fixture.id);

              showSummaryMessage(
                  `${product.title} added to ${fixture.name}.`
              );

          } catch (error) {

              console.error(
                  "Unable to add product to fixture:",
                  error
              );

              showSummaryMessage(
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

          // Prevent outdated requests from replacing newer results.
          const requestId = ++state.planogramRequestSequence;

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
                  requestId !== state.planogramRequestSequence ||
                  String(selectedFixture?.id) !== String(fixtureId)
              ) {
                  return;
              }

              // Store current planogram.
              state.planogram = data;

              // Render planogram views.
              renderPlanogram(data);

              renderPlanogram2D(data);

          } catch (error) {

              if (requestId !== state.planogramRequestSequence) {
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

          const fixtureId = selectedFixture?.id;

          if (!fixtureId || !itemId || !shelfId) {
              throw new Error(
                  "Missing fixture, product or destination shelf."
              );
          }

          try {

              return await api.get(
                  utils.endpoint(
                      urls.updateFixtureProduct,
                      fixtureId,
                      itemId
                  ),
                  {
                      method: "POST",

                      headers: {
                          "Content-Type": "application/x-www-form-urlencoded",
                          "X-Requested-With": "XMLHttpRequest"
                      },

                      body: new URLSearchParams({
                          shelf_id: String(shelfId)
                      }).toString()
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
                  number(item.quantity, 1)
              );

              const facings = Math.max(
                  1,
                  number(item.facings, 1)
              );

              const image = product.thumbnail || "";

              return `
                  <div
                      class="mb-3 flex gap-4 rounded-xl border border-gray-200 bg-white p-3"
                      data-planogram-item="${escapeHTML(item.id)}">

                      <div class="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-gray-100">

                          ${
                              image
                                  ? `
                                      <img
                                          src="${escapeHTML(image)}"
                                          alt="${escapeHTML(title)}"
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
                              ${escapeHTML(title)}
                          </h4>

                          <p class="mt-2 text-xs text-gray-600">
                              ${facings} facing${facings !== 1 ? "s" : ""}
                              · Qty: ${quantity}
                          </p>

                          <p class="mt-2 text-xs text-gray-500">
                              Weight: ${number(product.weight)} (API units)
                          </p>

                          <p class="mt-1 text-xs text-gray-500">
                              Dimensions:
                              ${number(product.width ?? product.dimensions?.width)} ×
                              ${number(product.height ?? product.dimensions?.height)} ×
                              ${number(product.depth ?? product.dimensions?.depth)}
                              (API units)
                          </p>

                          <button
                              type="button"
                              data-delete-planogram-item="${escapeHTML(item.id)}"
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

          const width = number(fixture.width);
          const depth = number(fixture.depth);

          if (width <= 0 || depth <= 0) {

              console.error("Invalid fixture dimensions.");

              return;
          }
          // Sort shelves by position.
          const shelves = [...(data.shelves || [])]
              .sort((a, b) =>
                  number(a.position) - number(b.position)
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
                                  data-shelf-id="${escapeHTML(shelf.id)}"
                                  class="flex min-h-16 flex-1 flex-col gap-2 rounded-lg border border-gray-300 bg-white/95 p-2 shadow-sm"
                              >

                                  <div class="flex items-center justify-between">

                                      <span class="text-xs font-bold uppercase tracking-wide text-gray-600">
                                          ${escapeHTML(
                                              shelf.name || `Shelf ${index + 1}`
                                          )}
                                      </span>

                                      <span class="text-xs text-gray-400">
                                          ${(shelf.items || []).length} products
                                      </span>

                                  </div>

                                  <div
                                      class="grid grid-cols-1 gap-2 sm:grid-cols-2"
                                      data-shelf-drop="${escapeHTML(shelf.id)}"
                                  >

                                      ${
                                          (shelf.items || []).map(item =>
                                              renderPlanogramProduct(item)
                                          ).join("")
                                          ||
                                          `
                                              <div class="flex min-h-10 items-center justify-center rounded-md border border-dashed border-gray-300 text-xs text-gray-400">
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
              <!-- UNASSIGNED PRODUCTS -->
              ${
                  unassigned.length
                      ? `

                          <div class="rounded-lg border border-amber-300 bg-amber-50 p-3">

                              <p class="mb-2 text-xs font-bold uppercase tracking-wide text-amber-800">
                                  Unassigned Products (${unassigned.length})
                              </p>

                              <div class="space-y-2">

                                  ${
                                      unassigned.map(item =>
                                          renderPlanogramProduct(item, true)
                                      ).join("")
                                  }

                              </div>

                          </div>

                      `
                      : ""
              }
              <!-- PLANOGRAM STATISTICS -->
              <p class="text-xs text-gray-500">

                  ${assigned.length + unassigned.length} total products

                  · ${assigned.length} assigned

                  · ${unassigned.length} unassigned

                  · ${
                      assigned.reduce(
                          (sum, item) =>
                              sum + number(item.facings),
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

          const product = item.product || item;

          const title =
              product.title ||
              item.product_title ||
              "Unnamed Product";

          const image =
              product.thumbnail ||
              product.images?.[0] ||
              "";

          const facings = Math.max(
              1,
              Math.floor(number(item.facings, 1))
          );

          const quantity = Math.max(
              0,
              Math.floor(number(item.quantity))
          );

          return `

              <div
                  draggable="true"
                  data-planogram-item="${escapeHTML(item.id)}"
                  data-shelf-id="${escapeHTML(item.shelf_id || "")}"
                  class="flex min-w-0 cursor-grab items-center gap-3 rounded-lg border border-blue-300 bg-white p-2 shadow-sm active:cursor-grabbing"
              >

                  <img
                      src="${escapeHTML(image)}"
                      alt="${escapeHTML(title)}"
                      loading="lazy"
                      class="h-14 w-14 shrink-0 rounded-lg border border-gray-200 bg-white object-contain"
                  >

                  <div class="min-w-0 flex-1">

                      <p class="break-words text-xs font-semibold text-gray-800">
                          ${escapeHTML(title)}
                      </p>

                      <div class="mt-1 flex flex-wrap gap-1">

                          ${
                              Array.from(
                                  { length: Math.min(facings, 8) },
                                  () => `
                                      <span class="h-3 w-2 rounded-sm border border-blue-500 bg-blue-200"></span>
                                  `
                              ).join("")
                          }

                      </div>

                      <p class="mt-1 text-xs text-gray-500">
                          ${facings} facings · Qty ${quantity}
                      </p>

                  </div>

                  ${
                      unassigned
                          ? `
                              <span class="shrink-0 text-xs font-medium text-amber-700">
                                  Unassigned
                              </span>
                          `
                          : ""
                  }

              </div>

          `;

      }
      /* =========================================================
        CHUNK 4D — PLANOGRAM EVENTS
        ========================================================= */
      function initializePlanogramEvents() {

          const container = elements.planogramContainer;

          if (!container || container.dataset.planogramEvents) {
              return;
          }

          container.dataset.planogramEvents = "true";
          // Handle product removal.
          container.addEventListener("click", event => {

              const button = event.target.closest(
                  "[data-delete-planogram-item]"
              );

              if (
                  !button ||
                  !container.contains(button) ||
                  button.disabled
              ) {
                  return;
              }

              deletePlanogramItem(
                  button.dataset.deletePlanogramItem,
                  button
              );

          });
          // Start dragging a product.
          container.addEventListener("dragstart", event => {

              const item = event.target.closest(
                  "[data-planogram-item]"
              );

              if (!item) return;

              state.dragging = {
                  itemId: item.dataset.planogramItem,
                  sourceShelf: item.dataset.shelfId || ""
              };

              event.dataTransfer.effectAllowed = "move";

              event.dataTransfer.setData(
                  "text/plain",
                  item.dataset.planogramItem
              );

          });
          // Allow products to be dropped onto shelves.
          container.addEventListener("dragover", event => {

              const shelf = event.target.closest(
                  "[data-shelf-drop]"
              );

              if (!shelf) return;

              event.preventDefault();

              event.dataTransfer.dropEffect = "move";

          });
          // Handle shelf assignment.
          container.addEventListener("drop", async event => {

              const shelf = event.target.closest(
                  "[data-shelf-drop]"
              );

              if (!shelf || !state.dragging) return;

              event.preventDefault();

              const { itemId, sourceShelf } = state.dragging;

              const targetShelf = shelf.dataset.shelfDrop;

              state.dragging = null;
              // Ignore drops onto the current shelf.
              if (
                  String(sourceShelf) === String(targetShelf)
              ) {
                  return;
              }

              try {

                  await assignProductToShelf(
                      itemId,
                      targetShelf
                  );

                  await loadPlanogram(
                      selectedFixture.id
                  );

                  showSummaryMessage(
                      "Product successfully moved to the selected shelf."
                  );

              } catch (error) {

                  console.error(
                      "Planogram movement failed:",
                      error
                  );

                  showSummaryMessage(
                      error.message || "Unable to move product.",
                      false
                  );

              }

          });
          // Clear dragging state if the operation is cancelled.
          container.addEventListener("dragend", () => {

              state.dragging = null;

          });

      }
      /* =========================================================
        CHUNK 4E — DELETE PLANOGRAM ITEM
        ========================================================= */
      async function deletePlanogramItem(itemId, button) {

          const fixtureId = selectedFixture?.id;

          if (!fixtureId) {

              showSummaryMessage(
                  "Please select a fixture first.",
                  false
              );

              return;
          }

          if (!itemId) {

              showSummaryMessage(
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
              // Remove product through the API.
              await api.get(
                  utils.endpoint(urls.deleteItem, itemId),
                  {
                      method: "POST"
                  }
              );
              // Refresh the selected fixture.
              await loadPlanogram(fixtureId);

              showSummaryMessage(
                  "Planogram product removed successfully."
              );

          } catch (error) {

              console.error(
                  "Unable to remove planogram item:",
                  error
              );

              showSummaryMessage(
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
      ` CHUNK 4E — REFRESH SELECTED PLANOGRAM
      ========================================================= */
      async function refreshSelectedPlanogram() {

          if (!selectedFixture?.id) {

              showSummaryMessage(
                  "Please select a fixture first.",
                  false
              );

              return;

          }

          await loadPlanogram(selectedFixture.id);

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

          showSummaryMessage(message, false);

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

              selectedFixture = null;
              state.selectedFixtureId = null;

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
                  String(state.selectedFixture?.id) ===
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
        CHUNK 5C — SELECT FIXTURE
        ========================================================= */
      async function selectFixture(fixture) {

          if (!fixture || !fixture.id) return;

          const selectionId = ++planogramRequestSequence;

          selectedFixture = fixture;

          state.selectedFixtureId = fixture.id;
          // Update merchandise product cards.
          updateProductFixtureCards();
          // Refresh floor fixture selection appearance.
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
                                  ${escapeHTML(
                                      fixture.name || "Unnamed Fixture"
                                  )}
                              </h3>

                              <p class="mt-1 text-xs text-gray-500">
                                  ${escapeHTML(fixtureType)}
                              </p>

                          </div>

                          <button
                              type="button"
                              id="deleteSelectedFixture"
                              class="shrink-0 rounded-lg bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 transition hover:bg-red-100">

                              Delete Fixture

                          </button>

                      </div>

                      <div class="grid grid-cols-2 gap-3">

                          <div class="rounded-lg bg-gray-50 p-3">

                              <p class="text-xs text-gray-500">
                                  Position
                              </p>

                              <p class="mt-1 text-sm font-semibold text-gray-900">
                                  ${number(fixture.x).toFixed(1)} m,
                                  ${number(fixture.y).toFixed(1)} m
                              </p>

                          </div>

                          <div class="rounded-lg bg-gray-50 p-3">

                              <p class="text-xs text-gray-500">
                                  Dimensions
                              </p>

                              <p class="mt-1 text-sm font-semibold text-gray-900">
                                  ${number(fixture.width).toFixed(1)} ×
                                  ${number(fixture.depth).toFixed(1)} m
                              </p>

                          </div>

                      </div>

                  </div>

              `;

              $("deleteSelectedFixture")
                  ?.addEventListener(
                      "click",
                      deleteSelectedFixture
                  );

          }
          // Load the selected fixture planogram.
          await loadPlanogram(fixture.id);
          // Ignore stale selection completion.
          if (selectionId !== planogramRequestSequence) {
              return;
          }

      }
      /* ========================================================
        CHUNK 5D — UPDATE PRODUCT FIXTURE CARDS
        ======================================================== */

      function updateProductFixtureCards() {

          const container = elements.productResults;

          if (!container) return;

          // Get the currently selected fixture from application state
          const selectedFixture = state.selectedFixture;

          container.querySelectorAll(".product-card").forEach(card => {

              const fixtureName = card.querySelector(
                  "[data-fixture-name]"
              );

              const addButton = card.querySelector(
                  "[data-add-product]"
              );

              if (fixtureName) {
                  fixtureName.textContent = selectedFixture
                      ? selectedFixture.name
                      : "No fixture selected";
              }

              if (addButton) {

                  addButton.disabled = !selectedFixture;

                  addButton.title = selectedFixture
                      ? `Add product to ${selectedFixture.name}`
                      : "Select a floor fixture first";

              }

          });
      }

      /* ========================================================
        CHUNK 5D — DELETE SELECTED FIXTURE
        ======================================================== */
      async function deleteSelectedFixture() {

          if (!selectedFixture) {
              showMessage("Please select a fixture first.", false);
              return;
          }

          const fixture = selectedFixture;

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
              // Clear selected fixture.
              selectedFixture = null;

              state.selectedFixtureId = null;
              // Invalidate outstanding planogram requests.
              planogramRequestSequence++;

              state.planogramRequestSequence++;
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
              selectedFixture = null;
              state.selectedFixtureId = null;

              // Invalidate pending planogram requests.
              planogramRequestSequence++;
              state.planogramRequestSequence++;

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
      /* ========================================================
        CHUNK 5E — EXPORT FLOOR PLAN
        ======================================================== */
      async function exportFloor() {

          if (!state.floorId) {
              utils.showMessage("Please select a floor first.", false);
              return;
          }

          const button = elements.exportFloor;

          if (button) {
              button.disabled = true;
              button.textContent = "Exporting...";
          }

          let downloadUrl = null;

          try {
              // Request floor configuration.
              if (!state.floorId) {
                  utils.showMessage(
                      "Please select a floor first.",
                      false
                  );
                  return;
              }

              if (!data || !data.config) {
                  throw new Error(
                      "No floor configuration was returned."
                  );
              }

              // Generate JSON export.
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

              link.download = `floor-${state.floorId}-plan.json`;

              document.body.appendChild(link);

              link.click();

              link.remove();

              showMessage(
                  data.message || "Floor plan exported successfully."
              );

          } catch (error) {

              console.error(
                  "Floor export failed:",
                  error
              );

              showMessage(
                  error.message || "Unable to export floor plan.",
                  false
              );

          } finally {
              // Release generated file URL.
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
              x: number(elements.fixtureX.value, -1),
              y: number(elements.fixtureY.value, -1),
              width: number(elements.fixtureWidth.value, 0),
              depth: number(elements.fixtureDepth.value, 0)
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
        CHUNK 5F — INITIALIZE MERCHANDISE EVENTS
        ======================================================== */

      let merchandiseEventsInitialized = false;

      function initializeMerchandiseEvents() {

          if (merchandiseEventsInitialized) return;

          merchandiseEventsInitialized = true;
          /* ----------------------------------------------------
            FLOOR SELECTOR
            ---------------------------------------------------- */
          elements.floorSelector?.addEventListener(
              "change",
              loadFloor
          );
          /* ----------------------------------------------------
            CLEAR FLOOR
            ---------------------------------------------------- */
          elements.clearFloor?.addEventListener(
              "click",
              clearFloor
          );
          /* ----------------------------------------------------
            EXPORT FLOOR
            ---------------------------------------------------- */
          elements.exportFloor?.addEventListener(
              "click",
              exportFloor
          );
          /* ----------------------------------------------------
            PRODUCT SEARCH
            ---------------------------------------------------- */
          elements.productSearch?.addEventListener(
              "input",
              event => {

                  clearTimeout(searchTimeout);

                  searchTimeout = setTimeout(() => {

                      loadProducts(
                          event.target.value.trim()
                      );

                  }, 350);

              }
          );
          /* ====================================================
            PRODUCT CATEGORY FILTERS
            ==================================================== */
          elements.productCategories?.addEventListener(
              "click",
              event => {

                  const button = event.target.closest(
                      "[data-category]"
                  );

                  if (!button) return;

                  // Update category and refresh filtered products.
                  setActiveCategory(button.dataset.category);

              }
          );
          /* ----------------------------------------------------
            CREATE FIXTURE
            ---------------------------------------------------- */
          elements.fixtureForm?.addEventListener(
              "submit",
              createFixture
          );

      }
      /* ========================================================
        CHUNK 6A — LOAD PRODUCTS
        ======================================================== */
      state.requests.products = 0;
      async function loadProducts(search = "") {
          console.log("LOADPRODUCTS VERSION B EXECUTED");
          const container = elements.productResults;

          if (!container) return;

          const requestId = ++state.requests.products;

          state.search = search.trim();

          utils.loading(
              container,
              "Loading all merchandise products..."
          );

          try {

              // Load all products directly from DummyJSON.
              // const response = await fetch(
              //     "https://dummyjson.com/products?limit=0"
              // );

              console.log("STEP A: Starting DummyJSON request");

              const response = await fetch(
                  "https://dummyjson.com/products?limit=0"
              );

              console.log("STEP B: HTTP response:", response.status);

              const dummyJSONdata = await response.json();

              console.log(
                  "STEP C: Received product count:",
                  dummyJSONdata.products?.length
              );

              console.log("STEP D: Current request:", requestId);
              console.log("STEP E: Latest request:", state.requests.products);

              if (!response.ok) {
                  throw new Error("Unable to load DummyJSON products.");
              }

              // const data = await response.json();

              if (requestId !== state.requests.products) {
                  return;
              }

              if (!Array.isArray(dummyJSONdata.products)) {
                  throw new Error("Invalid DummyJSON product response.");
              }

              // Store all DummyJSON products.
              state.dummyProducts = dummyJSONdata.products;

              state.products = dummyJSONdata.products.map(product => ({
                  ...product,
                  originalPrice: utils.number(product.price),
                  sellingPrice: utils.number(product.price),
                  sku: product.sku || "",
                  barcode: product.meta?.barcode || "",
                  category: product.category || "Uncategorized"
              }));

              console.log(
                  "DUMMYJSON PRODUCTS LOADED:",
                  state.products.length
              );

              // Synchronize product category.
              state.activeCategory ??= "all";

              // Render categories and products.
              renderProductCategories();

              applyProductFilters();

              console.log("DUMMYJSON PRODUCT RENDERING COMPLETED");

          } catch (error) {

              if (requestId !== state.requests.products) {
                  return;
              }

              console.error(
                  "DummyJSON merchandise loading failed:",
                  error
              );

              utils.loading(
                  container,
                  error.message || "Unable to load merchandise."
              );

          }
      }

      /* ========================================================
        CHUNK 6B — PRODUCT CATEGORY FILTERS
        ======================================================== */
      function renderProductCategories() {
          console.log("PRODUCT CATEGORIES RENDERED");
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

              const active = state.activeCategory === category;

              const label = category === "all"
                  ? "All Products"
                  : category
                      .replace(/-/g, " ")
                      .replace(/\b\w/g, letter => letter.toUpperCase());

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
      /* ========================================================
        CHUNK 6B — APPLY PRODUCT FILTERS
        ======================================================== */
      function applyProductFilters() {
          console.log("PRODUCT FILTERS APPLIED");
          const filtered = state.activeCategory === "all"
              ? state.products
              : state.products.filter(
                  product => product.category === state.activeCategory
              );

          console.log("FILTERED PRODUCTS:", filtered.length);

          renderProducts(filtered);

      }
      /* ========================================================
        CHUNK 6C — RENDER PRODUCTS
        ======================================================== */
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
          // Initialize delegated card events.
          initializeProductCardEvents();
          // Refresh selected fixture information.
          updateProductFixtureCards();

      }
      /* ========================================================
        CHUNK 6D — INITIALIZE APPLICATION
        ======================================================== */
      async function initialize() {

          console.info(
              "AlwaysSmile Merchandise Planner initializing..."
          );

          // Initialize event listeners.
          initializeMerchandiseEvents();

          initializeSummaryButtons();

          initializeSummaryEvents();

          // Render existing saved merchandise.
          renderSummary();

          // Load selected floor.
          if (
              elements.floorSelector &&
              elements.floorCanvas &&
              elements.floorSelector.value
          ) {
              await loadFloor();
          }

          // Load merchandise products.
          if (elements.productResults) {
              await loadProducts();
          }

          console.info(
              "AlwaysSmile Merchandise Planner initialized."
          );

      }
      /* ========================================================
        CHUNK 7B — CONSOLIDATED PLANOGRAM EVENTS
        ======================================================== */
      function initializePlanogramEvents() {

          const container = elements.planogramContainer;

          if (!container || container.dataset.planogramEvents) {
              return;
          }

          container.dataset.planogramEvents = "true";
          // Remove planogram products.
          container.addEventListener("click", event => {

              const button = event.target.closest(
                  "[data-delete-planogram-item]"
              );

              if (
                  !button ||
                  !container.contains(button) ||
                  button.disabled
              ) {
                  return;
              }

              deletePlanogramItem(
                  button.dataset.deletePlanogramItem,
                  button
              );

          });
          // Start dragging a product.
          container.addEventListener("dragstart", event => {

              const item = event.target.closest(
                  "[data-planogram-item]"
              );

              if (!item || !container.contains(item)) return;

              state.dragging = {
                  itemId: item.dataset.planogramItem,
                  sourceShelf: item.dataset.shelfId || ""
              };

              event.dataTransfer.effectAllowed = "move";

              event.dataTransfer.setData(
                  "text/plain",
                  item.dataset.planogramItem
              );

          });
          // Allow shelf drops.
          container.addEventListener("dragover", event => {

              const shelf = event.target.closest(
                  "[data-shelf-drop]"
              );

              if (!shelf || !container.contains(shelf)) return;

              event.preventDefault();

              event.dataTransfer.dropEffect = "move";

          });
          // Assign products to shelves.
          container.addEventListener("drop", async event => {

              const shelf = event.target.closest(
                  "[data-shelf-drop]"
              );

              if (
                  !shelf ||
                  !container.contains(shelf) ||
                  !state.dragging
              ) {
                  return;
              }

              event.preventDefault();

              const { itemId, sourceShelf } = state.dragging;

              const targetShelf = shelf.dataset.shelfDrop;

              state.dragging = null;

              if (
                  String(sourceShelf) === String(targetShelf)
              ) {
                  return;
              }

              try {

                  await assignProductToShelf(
                      itemId,
                      targetShelf
                  );

                  await loadPlanogram(
                      state.selectedFixtureId
                  );

                  showSummaryMessage(
                      "Product moved successfully."
                  );

              } catch (error) {

                  console.error(
                      "Planogram movement failed:",
                      error
                  );

                  showSummaryMessage(
                      error.message || "Unable to move product.",
                      false
                  );

              }

          });
          // Clear dragging state when leaving the container.
          container.addEventListener("dragend", () => {
              state.dragging = null;
          });

      }
      /* ========================================================
        CHUNK 7C — SYNCHRONIZE FIXTURE SELECTION
        ======================================================== */
      async function selectFixture(fixture) {

          if (!fixture || !fixture.id) return;

          selectedFixture = fixture;

          state.selectedFixtureId = fixture.id;

          // Invalidate previous planogram requests.
          state.planogramRequestSequence++;

          // Update merchandise cards.
          updateProductFixtureCards();

          // Refresh floor appearance.
          if (state.floorData?.floor) {

              renderFloor(
                  state.floorData.floor,
                  state.floorData.architectural?.features || []
              );

          }

          // Render fixture details safely.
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
                                  ${escapeHTML(fixture.name || "Unnamed Fixture")}
                              </h3>

                              <p class="mt-1 text-xs text-gray-500">
                                  ${escapeHTML(fixtureType)}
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
                                  ${number(fixture.x).toFixed(1)} m,
                                  ${number(fixture.y).toFixed(1)} m
                              </p>

                          </div>

                          <div class="rounded-lg bg-gray-50 p-3">

                              <p class="text-xs text-gray-500">
                                  Dimensions
                              </p>

                              <p class="mt-1 text-sm font-semibold">
                                  ${number(fixture.width).toFixed(1)} ×
                                  ${number(fixture.depth).toFixed(1)} m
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
      /* ========================================================
        CHUNK 7D — SYNCHRONIZED PLANOGRAM LOADING
        ======================================================== */
      async function loadPlanogram(fixtureId) {

          const container = elements.planogramContainer;

          if (!container || !fixtureId) return;

          const requestId = ++state.planogramRequestSequence;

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
                  requestId !== state.planogramRequestSequence ||
                  String(state.selectedFixtureId) !== String(fixtureId)
              ) {
                  return;
              }

              state.planogram = data;

              renderPlanogram(data);

              renderPlanogram2D(data);

          } catch (error) {

              if (requestId !== state.planogramRequestSequence) {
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
      /* ========================================================
        CHUNK 8B — CATEGORY STATE SYNCHRONIZATION
        ======================================================== */

        function setActiveCategory(category) {

            state.activeCategory = category || "all";

            console.log(
                "ACTIVE CATEGORY:",
                state.activeCategory
            );

            applyProductFilters();

        }

      /* ========================================================
        APPLICATION INITIALIZATION
        ======================================================== */
      // async function initialize() {

      //     console.info(
      //         "AlwaysSmile Merchandise Planner initializing..."
      //     );

      //     initializeMerchandiseEvents();

      //     // Display initial loading messages.
      //     if (elements.floorCanvas) {
      //         utils.loading(
      //             elements.floorCanvas,
      //             "Loading floor plan..."
      //         );
      //     }

      //     if (elements.productResults) {
      //         utils.loading(
      //             elements.productResults,
      //             "Loading merchandise..."
      //         );
      //     }

      //     // Render saved merchandise records.
      //     renderSummary();

      //     // Load selected floor.
      //     if (
      //         elements.floorSelector &&
      //         elements.floorCanvas &&
      //         elements.floorSelector.value
      //     ) {
      //         await loadFloor();
      //     }

      //     // Load merchandise products.
      //     if (elements.productResults) {
      //         await loadProducts();
      //     }

      //     console.info(
      //         "AlwaysSmile Merchandise Planner initialized."
      //     );
      // }
      async function initialize() {

          console.log("STEP 1: Initialization started");

          initializeMerchandiseEvents();

          console.log("STEP 2: Events initialized");

          console.log("Floor selector:", elements.floorSelector);
          console.log("Floor canvas:", elements.floorCanvas);
          console.log("Product results:", elements.productResults);

          renderSummary();

          console.log("STEP 3: Summary rendered");

          if (
              elements.floorSelector &&
              elements.floorCanvas &&
              elements.floorSelector.value
          ) {
              console.log("STEP 4: Starting floor loading");

              await loadFloor();

              console.log("STEP 5: Floor loading finished");
          }

          if (elements.productResults) {

              console.log("STEP 6: Starting merchandise loading");

              await loadProducts();

              console.log("STEP 7: Merchandise loading finished");
          }

          console.log("STEP 8: Initialization completed");
      }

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
