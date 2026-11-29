
/* ============================================================
   ALWAYSSMILE — MERCHANDISE PRICE & PLANOGRAM
   Version 10
   Frontend only — existing Django backend preserved
   ============================================================ */


(() => {
    "use strict";

    /* ========================================================
       1. INITIALIZATION
       ======================================================== */

    if (window.__ALWAYSSMILE_MERCHANDISE_INITIALIZED__) {
        return;
    }

    const urls = window.MERCHANDISE_URLS;

    if (!urls) {
        console.error("MERCHANDISE_URLS configuration is missing.");
        return;
    }

    window.__ALWAYSSMILE_MERCHANDISE_INITIALIZED__ = true;

    const $ = id => document.getElementById(id);

    /* ========================================================
       2. DOM ELEMENTS
       ======================================================== */

    const elements = {
        app: $("merchandiseApp"),

        // Floor plan
        floorSelector: $("floorSelector"),
        floorCanvas: $("floorCanvas"),
        exportFloor: $("exportFloor"),
        clearFloor: $("clearFloor"),

        // Fixture form
        fixtureForm: $("fixtureForm"),
        fixtureName: $("fixtureName"),
        fixtureType: $("fixtureType"),
        fixtureX: $("fixtureX"),
        fixtureY: $("fixtureY"),
        fixtureWidth: $("fixtureWidth"),
        fixtureDepth: $("fixtureDepth"),
        fixtureMessage: $("fixtureMessage"),

        // Fixture details
        fixtureDetails: $("fixtureDetails"),
        planogramContainer: $("planogramContainer"),

        // Products
        productSearch: $("productSearch"),
        productResults: $("productResults"),
        productCategories: $("productCategories"),

        // Summary
        summaryTableBody: $("summaryTableBody"),
        summaryCount: $("summaryCount"),
        summaryMessage: $("summaryMessage"),
        saveAllSummary: $("saveAllSummary"),
        clearAllSummary: $("clearAllSummary")
    };

    /* ========================================================
       3. CONFIGURATION
       ======================================================== */

    const STORAGE_KEY = "alwaysSmileMerchandisePlanner_v1";

    const CHANNELS = [
        "Retail Store",
        "E-commerce",
        "Marketplace",
        "Wholesale",
        "Other"
    ];

    const FIXTURES = {
        retail_shelf: "Retail Shelf",
        clothing_rack: "Clothing Rack",
        display_table: "Display Table",
        display_cabinet: "Display Cabinet",
        promotional_island: "Promotional Island"
    };

    const currency = "USD";

    /* ========================================================
       4. APPLICATION STATE
       ======================================================== */

    let currentFloor = null;
    let currentFloorData = null;

    let currentFixtures = [];
    let currentRooms = [];

    let selectedFixture = null;

    let products = [];
    let dummyProducts = [];

    let activeCategory = "all";
    let activeCardTabs = {};

    let searchTimeout = null;

    // Prevent outdated asynchronous responses from replacing newer data.
    let floorRequestSequence = 0;
    let productRequestSequence = 0;

    let summary = loadStoredSummary();

    const csrfToken = getCookie("csrftoken");

    let planogramRequestSequence = 0;

    /* ========================================================
       5. COOKIE HELPER
       ======================================================== */

    function getCookie(name) {
        const prefix = `${name}=`;

        const cookie = document.cookie
            .split(";")
            .map(cookie => cookie.trim())
            .find(cookie => cookie.startsWith(prefix));

        if (!cookie) return "";

        try {
            return decodeURIComponent(
                cookie.substring(prefix.length)
            );
        } catch {
            return cookie.substring(prefix.length);
        }
    }

    /* ========================================================
       6. HTML SECURITY HELPER
       ======================================================== */

    function escapeHTML(value) {
        const characters = {
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        };

        return String(value ?? "").replace(
            /[&<>"']/g,
            character => characters[character]
        );
    }

    /* ========================================================
       7. CURRENCY HELPER
       ======================================================== */

    const currencyFormatter = new Intl.NumberFormat("en-US", {
        style: "currency",
        currency,
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });

    function money(value) {
        const amount = Number(value);

        return currencyFormatter.format(
            Number.isFinite(amount) ? amount : 0
        );
    }

    /* ========================================================
       8. NUMBER HELPER
       ======================================================== */

    function number(value, fallback = 0) {
        const result = Number(value);

        return Number.isFinite(result)
            ? result
            : fallback;
    }

    /* ========================================================
       9. API ENDPOINT HELPER
       ======================================================== */

      function endpoint(template, ...ids) {
          let url = String(template);

          ids.forEach(id => {
              const placeholder = url.includes("999999")
                  ? "999999"
                  : "888888";

              url = url.replace(
                  placeholder,
                  encodeURIComponent(id)
              );
          });

          return url;
      }

    /* ========================================================
       10. FIXTURE MESSAGE HELPER
       ======================================================== */

    function showMessage(message, success = true) {
        const element = elements.fixtureMessage;

        if (!element) return;

        element.textContent = message;

        element.className = [
            "mt-3 text-sm",
            success ? "text-green-700" : "text-red-700"
        ].join(" ");
    }

    /* ========================================================
       11. SUMMARY MESSAGE HELPER
       ======================================================== */

    function showSummaryMessage(message, success = true) {
        const element = elements.summaryMessage;

        if (!element) return;

        element.textContent = message;

        element.className = [
            "px-5 py-3 text-sm",
            success ? "text-green-700" : "text-red-700"
        ].join(" ");
    }

    /* ========================================================
       12. LOADING HELPER
       ======================================================== */

    function setLoading(element, message) {
        if (!element || !element.isConnected) return;

        element.innerHTML = `
            <p class="p-4 text-sm text-gray-500">
                ${escapeHTML(message)}
            </p>
        `;
    }

    /* ========================================================
       13. API REQUEST HELPER
       ======================================================== */

    async function apiRequest(url, options = {}) {
        const headers = {
            ...(options.headers || {}),
            "X-CSRFToken": csrfToken
        };

        const response = await fetch(url, {
            ...options,
            headers
        });

        let data;

        try {
            data = await response.json();
        } catch {
            throw new Error(
                "The server returned an invalid response."
            );
        }

        if (!response.ok || data.success === false) {
            throw new Error(
                data.error || `Request failed (${response.status}).`
            );
        }

        return data;
    }


    /* ========================================================
       SECTION 2: BROWSER STORAGE
       ======================================================== */

    function loadStoredSummary() {
        try {
            const stored = localStorage.getItem(STORAGE_KEY);

            if (!stored) return [];

            const parsed = JSON.parse(stored);

            return Array.isArray(parsed) ? parsed : [];

        } catch (error) {
            console.error(
                "Unable to load merchandise storage:",
                error
            );

            return [];
        }
    }

    function persistSummary() {
        try {
            localStorage.setItem(
                STORAGE_KEY,
                JSON.stringify(summary)
            );

            return true;

        } catch (error) {
            console.error(
                "Unable to save merchandise data:",
                error
            );

            showSummaryMessage(
                "Browser storage is unavailable or full. Your changes were not saved.",
                false
            );

            return false;
        }
    }

    /* ========================================================
       SECTION 3: SUMMARY LOOKUP
       ======================================================== */

    function findSummary(productId) {
        return summary.find(
            item => String(item.productId) === String(productId)
        );
    }

    /* ========================================================
       SECTION 4: PRODUCT NORMALIZATION
       ======================================================== */

    function normalizeProduct(product) {
        const originalPrice = Math.max(
            0,
            number(product.price)
        );

        const discountPercentage = Math.min(
            100,
            Math.max(0, number(product.discountPercentage))
        );

        const pricing = calculatePricing(
            originalPrice,
            discountPercentage
        );

        return {
            ...product,

            originalPrice: pricing.originalPrice,
            discountPercentage: pricing.discountPercentage,
            discountedPrice: pricing.discountedPrice,
            discountAmount: pricing.discountAmount,

            rating: number(product.rating),
            stock: Math.max(0, number(product.stock))
        };
    }

    /* ========================================================
       SECTION 5: PRICING CALCULATIONS
       ======================================================== */

    function calculatePricing(originalPrice, discountPercentage) {
        const original = Math.max(
            0,
            number(originalPrice)
        );

        const discount = Math.min(
            100,
            Math.max(0, number(discountPercentage))
        );

        const discountAmount = original * (discount / 100);

        const discountedPrice = Math.max(
            0,
            original - discountAmount
        );

        return {
            originalPrice: original,
            discountedPrice,
            discountAmount,
            discountPercentage: discount
        };
    }

    /* ========================================================
       SECTION 6: DUMMYJSON ENRICHMENT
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

            dummyProducts = Array.isArray(data.products)
                ? data.products
                : [];

        } catch (error) {
            console.warn(
                "DummyJSON enrichment unavailable. Using catalogue data.",
                error
            );

            dummyProducts = [];
        }
    }

    /* ========================================================
       SECTION 7: PRODUCT ENRICHMENT
       ======================================================== */


function enrichProduct(product) {

    const matching = dummyProducts.find(
        item => String(item.id) === String(product.id)
    );

    if (!matching) {
        return normalizeProduct(product);
    }

    // Prefer existing catalogue data.
    // Use DummyJSON only when catalogue data is missing.
    const prefer = (primary, fallback) => {
        return primary !== null &&
               primary !== undefined &&
               primary !== ""
            ? primary
            : fallback;
    };

    return normalizeProduct({

        ...product,

        rating: prefer(product.rating, matching.rating),

        price: prefer(product.price, matching.price),

        discountPercentage: prefer(
            product.discountPercentage,
            matching.discountPercentage
        ),

        stock: prefer(product.stock, matching.stock),

        weight: prefer(product.weight, matching.weight),

        dimensions: prefer(
            product.dimensions,
            matching.dimensions
        ),

        thumbnail: prefer(
            product.thumbnail,
            matching.thumbnail
        ),

        images: Array.isArray(product.images) &&
                product.images.length
            ? product.images
            : matching.images,

        category: prefer(
            product.category,
            matching.category
        )

    });
}

    /* ========================================================
       SECTION 8: PRODUCT LOADING
       ======================================================== */

    async function loadProducts(search = "") {
        if (!elements.productResults) return;

        const requestId = ++productRequestSequence;

        setLoading(
            elements.productResults,
            "Loading merchandise..."
        );

        try {
            const url = new URL(
                urls.products,
                window.location.origin
            );

            url.searchParams.set("search", search.trim());

            // Load catalogue and supplementary product data.
            const cataloguePromise = apiRequest(url.toString());

            const [catalogueResult] = await Promise.all([
                cataloguePromise,
                loadDummyJSON()
            ]);

            // Ignore outdated requests.
            if (requestId !== productRequestSequence) return;

            const source = Array.isArray(catalogueResult.products)
                ? catalogueResult.products
                : [];

            products = source.map(enrichProduct);

            // Reset invalid category selections.
            const availableCategories = new Set(
                products
                    .map(product => product.category)
                    .filter(Boolean)
            );

            if (
                activeCategory !== "all" &&
                !availableCategories.has(activeCategory)
            ) {
                activeCategory = "all";
            }

            renderProductCategories();
            applyProductFilters();

        } catch (error) {
            if (requestId !== productRequestSequence) return;

            console.error(
                "Product loading failed:",
                error
            );

            setLoading(
                elements.productResults,
                error.message || "Unable to load merchandise."
            );
        }
    }

    /* ========================================================
       SECTION 9: CATEGORY FILTERS
       ======================================================== */

    function renderProductCategories() {
        const container = elements.productCategories;

        if (!container) return;

        const categories = [
            ...new Set(
                products
                    .map(product => product.category)
                    .filter(Boolean)
            )
        ].sort((a, b) => a.localeCompare(b));

        const allCategories = ["all", ...categories];

        container.innerHTML = allCategories.map(category => {
            const isActive = activeCategory === category;

            const label = category === "all"
                ? "All Products"
                : category
                    .replace(/-/g, " ")
                    .replace(/\b\w/g, letter => letter.toUpperCase());

            return `
                <button
                    type="button"
                    data-category="${escapeHTML(category)}"
                    aria-pressed="${isActive}"
                    class="
                        shrink-0 whitespace-nowrap
                        rounded-lg px-4 py-2
                        text-sm font-medium
                        transition-colors duration-200
                        focus:outline-none
                        focus:ring-2 focus:ring-blue-500
                        focus:ring-offset-2
                        ${
                            isActive
                                ? "bg-blue-600 text-white"
                                : "border border-gray-200 bg-white text-gray-700 hover:bg-gray-50"
                        }
                    ">

                    ${escapeHTML(label)}

                </button>
            `;
        }).join("");
    }

    /* ========================================================
       SECTION 10: APPLY PRODUCT FILTERS
       ======================================================== */

    function applyProductFilters() {
        const filteredProducts = activeCategory === "all"
            ? products
            : products.filter(
                product => product.category === activeCategory
            );

        renderProducts(filteredProducts);
    }

    /* ========================================================
       PRODUCT CARD RENDERING
       REFACTORED SECTION 2A
       ======================================================== */

    function renderProductCard(product) {
        const id = escapeHTML(product.id);
        const saved = findSummary(product.id) || {};

        const pricing = calculatePricing(
            product.originalPrice,
            product.discountPercentage
        );

        const channels = Array.isArray(saved.channels)
            ? saved.channels
            : [];

        const fixtureName = selectedFixture
            ? selectedFixture.name
            : saved.fixtureName || "No fixture selected";

        const fixtureType = saved.fixtureType || "";

        const sellingPrice = Math.max(
            0,
            number(saved.sellingPrice, pricing.discountedPrice)
        );

        const plannerDiscount = Math.min(
            100,
            Math.max(0, number(saved.plannerDiscount, 0))
        );

        const plannerPricing = calculatePricing(
            sellingPrice,
            plannerDiscount
        );

        const plannerTotal = plannerPricing.discountedPrice;

        const quantity = Math.max(
            1,
            number(saved.quantity, 1)
        );

        const facings = Math.max(
            1,
            number(saved.facings, 1)
        );

        return `
            <article
                class="product-card flex min-w-0 flex-col overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm transition-shadow hover:shadow-md"
                data-product-id="${id}">

                <!-- PRODUCT INFORMATION -->

                <div class="p-4">

                    <img
                        src="${escapeHTML(product.thumbnail || "")}"
                        alt="${escapeHTML(product.title)}"
                        class="mb-3 h-36 w-full rounded-lg bg-gray-50 object-contain sm:h-40"
                        loading="lazy">

                    <h3 class="line-clamp-2 min-h-10 font-semibold text-gray-900">
                        ${escapeHTML(product.title)}
                    </h3>

                    <!-- PRODUCT SKU AND BARCODE -->

                    <div class="mt-2 space-y-1 rounded-lg bg-gray-50 p-3">

                        <div class="flex flex-wrap justify-between gap-2">

                            <span class="text-xs text-gray-500">
                                SKU
                            </span>

                            <span class="text-xs font-semibold text-gray-800">
                                ${escapeHTML(product.sku || "Not provided")}
                            </span>

                        </div>

                        <div class="flex flex-wrap justify-between gap-2">

                            <span class="text-xs text-gray-500">
                                Barcode
                            </span>

                            <span class="text-xs font-semibold text-gray-800">
                                ${escapeHTML(product.barcode || "Not provided")}
                            </span>

                        </div>

                    </div>

                    <p class="mt-1 text-xs text-gray-500">
                        ${escapeHTML(product.category || "Uncategorized")}
                    </p>

                    <!-- PRICE INFORMATION -->

                    <div class="mt-4 grid grid-cols-2 gap-3">

                        <div class="min-w-0 rounded-lg bg-gray-50 p-3">
                            <p class="text-xs text-gray-500">
                                Original Price
                            </p>
                            <p class="mt-1 truncate font-semibold text-gray-900">
                                ${money(pricing.originalPrice)}
                            </p>
                        </div>

                        <div class="min-w-0 rounded-lg bg-green-50 p-3">
                            <p class="text-xs text-gray-500">
                                Discounted Price
                            </p>
                            <p class="mt-1 truncate font-semibold text-green-700">
                                ${money(pricing.discountedPrice)}
                            </p>
                        </div>

                        <div>
                            <p class="text-xs text-gray-500">
                                API Discount
                            </p>
                            <p class="mt-1 text-sm font-semibold text-green-700">
                                ${pricing.discountPercentage.toFixed(2)}%
                            </p>
                        </div>

                        <div>
                            <p class="text-xs text-gray-500">
                                Total Savings
                            </p>
                            <p class="mt-1 text-sm font-semibold text-green-700">
                                ${money(pricing.discountAmount)}
                            </p>
                        </div>

                        <div>
                            <p class="text-xs text-gray-500">
                                Available Stock
                            </p>
                            <p class="mt-1 text-sm font-semibold text-gray-900">
                                ${number(product.stock)}
                            </p>
                        </div>

                        <div>
                            <p class="text-xs text-gray-500">
                                Customer Rating
                            </p>
                            <p class="mt-1 text-sm font-semibold text-amber-600">
                                ${number(product.rating).toFixed(2)} / 5
                            </p>
                        </div>

                        <div>
                            <p class="text-xs text-gray-500">
                                Product Dimensions
                            </p>

                            <p class="text-sm font-semibold text-gray-800">
                                ${
                                    product.dimensions
                                        ? `${number(product.dimensions.width)} (API units) x ${number(product.dimensions.height)} (API units) x ${number(product.dimensions.depth)} (API units)`
                                        : "Not provided"
                                }
                            </p>
                        </div>

                        <div>
                            <p class="text-xs text-gray-500">
                                Product Weight
                            </p>

                            <p class="text-sm font-semibold text-gray-800">
                                ${
                                    product.weight !== null &&
                                    product.weight !== undefined &&
                                    product.weight !== ""
                                        ? `${escapeHTML(product.weight)} (API units)`
                                        : "Not provided"
                                }
                            </p>
                        </div>

                    </div>
                </div>

                <!-- PRICE PLANNER -->

                <div
                    data-card-panel="price"
                    class="flex-1 space-y-4 p-4">

                    <div>
                        <h4 class="text-sm font-semibold text-gray-900">
                            Merchandise Price Planner
                        </h4>
                        <p class="mt-1 text-xs text-gray-500">
                            Configure selling price and additional discounts.
                        </p>
                    </div>

                    <label class="block text-sm font-medium text-gray-700">
                        Selling Price

                        <input
                            type="number"
                            min="0"
                            step="0.01"
                            data-selling-price
                            value="${sellingPrice}"
                            class="mt-1 w-full min-w-0 rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100">
                    </label>

                    <label class="block text-sm font-medium text-gray-700">
                        Additional Planner Discount (%)

                        <input
                            type="number"
                            min="0"
                            max="100"
                            step="0.01"
                            data-planner-discount
                            value="${plannerDiscount}"
                            class="mt-1 w-full min-w-0 rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100">
                    </label>

                    <div>
                        <label class="block text-sm font-medium text-gray-700">
                            Sales Channel
                        </label>

                        <select
                            multiple
                            data-sales-channel
                            class="mt-1 min-h-28 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm">

                            ${CHANNELS.map(channel => `
                                <option
                                    value="${escapeHTML(channel)}"
                                    ${channels.includes(channel) ? "selected" : ""}>
                                    ${escapeHTML(channel)}
                                </option>
                            `).join("")}

                        </select>

                        <p class="mt-1 text-xs text-gray-500">
                            Hold Ctrl (Windows) or Command (Mac) to select multiple channels.
                        </p>
                    </div>

                    <div class="rounded-lg border border-blue-100 bg-blue-50 p-3">

                        <p class="text-xs font-medium text-blue-900">
                            Final Planner Price
                        </p>

                        <p
                            data-planner-total
                            class="mt-1 text-xl font-bold text-blue-700">
                            ${money(plannerTotal)}
                        </p>

                    </div>

                </div>

                <!-- PLANOGRAM -->

                <div
                    <div
                        data-card-panel="planogram"
                        class="space-y-3 p-4">

                    <div>
                        <h4 class="text-sm font-semibold text-gray-900">
                            Merchandise Planogram
                        </h4>

                        <p class="mt-1 text-xs text-gray-500">
                            Assign this product to a building fixture.
                        </p>
                    </div>

                    <label class="block text-sm font-medium text-gray-700">
                        Fixture Type

                        <select
                            data-fixture-type
                            class="mt-1 w-full min-w-0 rounded-lg border border-gray-300 px-3 py-2 text-sm">

                            <option value="">Select fixture</option>

                            ${Object.entries(FIXTURES).map(([value, label]) => `
                                <option
                                    value="${value}"
                                    ${fixtureType === value ? "selected" : ""}>
                                    ${escapeHTML(label)}
                                </option>
                            `).join("")}

                        </select>
                    </label>

                    <div class="rounded-lg border border-gray-200 bg-gray-50 p-3">

                        <p class="text-xs font-medium text-gray-500">
                            Selected Floor Fixture
                        </p>

                        <p
                            data-fixture-name
                            class="mt-1 break-words text-sm font-semibold text-gray-900">
                            ${escapeHTML(fixtureName)}
                        </p>

                        <p class="mt-1 text-xs text-gray-500">
                            Select a fixture on the building floor plan to assign merchandise.
                        </p>

                    </div>

                    <div class="grid grid-cols-2 gap-3">

                        <label class="min-w-0 text-xs font-medium text-gray-600">
                            Quantity

                            <input
                                type="number"
                                min="1"
                                max="10000"
                                data-placement-quantity
                                value="${quantity}"
                                class="mt-1 w-full min-w-0 rounded-lg border border-gray-300 px-3 py-2 text-sm">
                        </label>

                        <label class="min-w-0 text-xs font-medium text-gray-600">
                            Facings

                            <input
                                type="number"
                                min="1"
                                data-placement-facings
                                value="${facings}"
                                class="mt-1 w-full min-w-0 rounded-lg border border-gray-300 px-3 py-2 text-sm">
                        </label>

                    </div>

                    <div
                        data-fixture-preview
                        class="min-w-0 overflow-hidden rounded-lg border border-gray-200 bg-white p-2">

                        ${renderFixturePreview(product, fixtureType)}

                    </div>

                    <button
                        type="button"
                        data-add-product="${id}"
                        ${selectedFixture ? "" : "disabled"}
                        class="w-full rounded-lg bg-blue-600 px-3 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-gray-300">

                        Add to Selected Floor Fixture

                    </button>

                </div>

                <!-- SAVE PRODUCT -->

                <div class="mt-auto border-t border-gray-100 p-4">

                    <button
                        type="button"
                        data-save-product="${id}"
                        class="w-full rounded-lg bg-green-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-green-700">

                        Save Product Planner

                    </button>

                </div>

            </article>
        `;
    }


    /* ========================================================
       SECTION 2B: 2D FIXTURE PREVIEW
       ======================================================== */

    function renderFixturePreview(product, fixtureType) {
        const fixtureLabel = FIXTURES[fixtureType];

        if (!fixtureLabel) {
            return `
                <p class="py-6 text-center text-sm text-gray-400">
                    Select a valid fixture type to preview the display.
                </p>
            `;
        }

        const image = escapeHTML(product.thumbnail || "");
        const title = escapeHTML(product.title || "Product");

        // Reusable product image.
        const productImage = (size = "h-12 w-12") => `
            <img
                src="${image}"
                alt="${title}"
                loading="lazy"
                class="${size} shrink-0 object-contain"
            >
        `;

        // Reusable product group.
        const productGroup = (count, size) => `
            ${Array.from({ length: count }, () => productImage(size)).join("")}
        `;

        const layouts = {

            /* RETAIL SHELF */

            retail_shelf: `
                <div class="space-y-2">
                    ${[1, 2, 3].map(() => `
                        <div class="flex min-w-0 items-center justify-center gap-2 border-b-4 border-gray-400 bg-gray-100 p-2">
                            ${productImage("h-10 w-10 sm:h-12 sm:w-12")}

                            <span class="min-w-0 truncate text-xs text-gray-700">
                                ${title}
                            </span>
                        </div>
                    `).join("")}
                </div>
            `,

            /* CLOTHING RACK */

            clothing_rack: `
                <div class="flex min-h-32 flex-col items-center justify-center">
                    <div class="h-2 w-4/5 rounded bg-gray-500"></div>

                    <div class="flex max-w-full items-end justify-center gap-2">
                        ${[1, 2, 3, 4].map(() => `
                            <div class="flex min-w-0 flex-col items-center">
                                <span class="text-lg text-gray-500">⌖</span>

                                ${productImage("h-12 w-9 sm:h-16 sm:w-12")}
                            </div>
                        `).join("")}
                    </div>

                    <div class="h-2 w-4/5 rounded bg-gray-500"></div>
                </div>
            `,

            /* DISPLAY TABLE */

            display_table: `
                <div class="flex min-h-32 flex-col items-center justify-center">
                    <div class="flex max-w-full justify-center gap-2">
                        ${productGroup(3, "h-12 w-12 sm:h-16 sm:w-16")}
                    </div>

                    <div class="mt-2 h-3 w-4/5 rounded bg-amber-700"></div>
                    <div class="h-7 w-3/4 rounded-b bg-amber-800"></div>
                </div>
            `,

            /* DISPLAY CABINET */

            display_cabinet: `
                <div class="grid min-h-32 grid-cols-2 gap-2 rounded border-2 border-slate-400 bg-slate-100 p-2">
                    ${[1, 2, 3, 4].map(() => `
                        <div class="flex min-w-0 items-center justify-center border-b-2 border-slate-300">
                            ${productImage("h-10 w-10 sm:h-12 sm:w-12")}
                        </div>
                    `).join("")}
                </div>
            `,

            /* PROMOTIONAL ISLAND */

            promotional_island: `
                <div class="flex min-h-32 items-center justify-center">
                    <div class="flex w-4/5 min-w-0 flex-col items-center rounded-lg border-2 border-blue-600 bg-blue-50 p-3">

                        <span class="mb-2 text-xs font-bold text-blue-700">
                            PROMOTION
                        </span>

                        <div class="flex max-w-full justify-center gap-1 sm:gap-2">
                            ${productGroup(3, "h-10 w-10 sm:h-14 sm:w-14")}
                        </div>

                    </div>
                </div>
            `
        };

        return `
            <div class="w-full min-w-0">

                <p class="mb-2 text-center text-xs font-semibold text-gray-600">
                    ${escapeHTML(fixtureLabel)} — 2D Preview
                </p>

                <div class="w-full overflow-hidden rounded-md bg-white">
                    ${layouts[fixtureType]}
                </div>

            </div>
        `;
    }


    /* ========================================================
       SECTION 3A: PRODUCT CARD EVENTS
       ======================================================== */

    function initializeProductCardEvents() {

        const container = elements.productResults;

        if (!container) return;

        // Prevent duplicate event delegation.
        if (container.dataset.eventsInitialized === "true") {
            return;
        }

        container.dataset.eventsInitialized = "true";

        /* ====================================================
           EVENT DELEGATION
           ==================================================== */

        container.addEventListener("click", event => {

            const card = event.target.closest(".product-card");

            if (!card || !container.contains(card)) return;

            const productId = card.dataset.productId;

            if (!productId) return;

            /* ================================================
               SWITCH PLANNER TABS
               ================================================ */

            const tab = event.target.closest("[data-card-tab]");

            if (tab && card.contains(tab)) {

                const selectedTab = tab.dataset.cardTab;

                if (!["price", "planogram"].includes(selectedTab)) {
                    return;
                }

                activeCardTabs[productId] = selectedTab;

                const tabs = card.querySelectorAll("[data-card-tab]");
                const panels = card.querySelectorAll("[data-card-panel]");

                tabs.forEach(button => {

                    const active =
                        button.dataset.cardTab === selectedTab;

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

                    button.classList.toggle(
                        "bg-white",
                        active
                    );

                    button.classList.toggle(
                        "text-gray-500",
                        !active
                    );

                });

                panels.forEach(panel => {

                    const active =
                        panel.dataset.cardPanel === selectedTab;

                    panel.classList.toggle("hidden", !active);

                });

                return;
            }

            /* ================================================
               ADD PRODUCT TO FLOOR FIXTURE
               ================================================ */

            const addButton = event.target.closest(
                "[data-add-product]"
            );

            if (addButton && card.contains(addButton)) {

                if (addButton.disabled) return;

                addProductToFixture(productId, card);

                return;
            }

            /* ================================================
               SAVE PRODUCT PLANNER
               ================================================ */

            const saveButton = event.target.closest(
                "[data-save-product]"
            );

            if (saveButton && card.contains(saveButton)) {

                saveProductPlanner(productId, card);

            }

        });

        /* ====================================================
           FIXTURE PREVIEW CHANGE
           ==================================================== */

        container.addEventListener("change", event => {

            const fixtureSelector = event.target.closest(
                "[data-fixture-type]"
            );

            if (!fixtureSelector) return;

            const card = fixtureSelector.closest(".product-card");

            if (!card || !container.contains(card)) return;

            const productId = card.dataset.productId;

            const product = products.find(
                item => String(item.id) === String(productId)
            );

            const preview = card.querySelector(
                "[data-fixture-preview]"
            );

            if (!product || !preview) return;

            preview.innerHTML = renderFixturePreview(
                product,
                fixtureSelector.value
            );

        });

    }


    /* ========================================================
       SECTION 3B: SAVE PRODUCT PLANNER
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

        /* ====================================================
           READ PRICING VALUES
           ==================================================== */

        const sellingPriceInput = card.querySelector(
            "[data-selling-price]"
        );

        const discountInput = card.querySelector(
            "[data-planner-discount]"
        );

        const sellingPrice = number(
            sellingPriceInput?.value,
            product.discountedPrice
        );

        const plannerDiscount = number(
            discountInput?.value,
            0
        );

        if (
            !Number.isFinite(sellingPrice) ||
            sellingPrice < 0 ||
            !Number.isFinite(plannerDiscount) ||
            plannerDiscount < 0 ||
            plannerDiscount > 100
        ) {
            alert(
                "Please enter a valid selling price and discount between 0 and 100%."
            );
            return;
        }

        /* ====================================================
           CALCULATE FINAL PRICE
           ==================================================== */

        const pricing = calculatePricing(
            sellingPrice,
            plannerDiscount
        );

        /* ====================================================
           READ SALES CHANNELS
           ==================================================== */

        const channelSelector = card.querySelector(
            "[data-sales-channel]"
        );

        const channels = channelSelector
            ? Array.from(channelSelector.selectedOptions)
                .map(option => option.value)
                .filter(channel => CHANNELS.includes(channel))
            : [];

        /* ====================================================
           READ FIXTURE INFORMATION
           ==================================================== */

        const fixtureSelector = card.querySelector(
            "[data-fixture-type]"
        );

        const fixtureType = fixtureSelector?.value || "";

        const quantityInput = card.querySelector(
            "[data-placement-quantity]"
        );

        const facingsInput = card.querySelector(
            "[data-placement-facings]"
        );

        const quantity = number(
            quantityInput?.value,
            1
        );

        const facings = number(
            facingsInput?.value,
            1
        );

        if (
            !Number.isInteger(quantity) ||
            quantity < 1 ||
            quantity > 10000 ||
            !Number.isInteger(facings) ||
            facings < 1
        ) {
            alert(
                "Quantity and facings must be positive whole numbers."
            );
            return;
        }

        /* ====================================================
           PRESERVE SELECTED FIXTURE
           ==================================================== */

        const existingRecord = findSummary(productId) || {};

        const fixtureId = selectedFixture
            ? selectedFixture.id
            : existingRecord.fixtureId || null;

        const fixtureName = selectedFixture
            ? selectedFixture.name
            : existingRecord.fixtureName || "";

        /* ====================================================
           BUILD SAVED RECORD
           ==================================================== */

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
            stock: number(product.stock),

            updatedAt: new Date().toISOString()
        };

        /* ====================================================
           UPDATE OR INSERT SUMMARY
           ==================================================== */

        const existingIndex = summary.findIndex(
            item => String(item.productId) === String(productId)
        );

        if (existingIndex >= 0) {
            summary[existingIndex] = record;
        } else {
            summary.push(record);
        }

        /* ====================================================
           SAVE TO BROWSER STORAGE
           ==================================================== */

        if (!persistSummary()) {
            return;
        }

        renderSummary();

        showSummaryMessage(
            `${product.title} saved successfully.`
        );
    }

    /* ========================================================
       SECTION 3B: SUMMARY TABLE
       ======================================================== */

    function renderSummary() {

        const tableBody = elements.summaryTableBody;

        if (!tableBody) return;

        /* ====================================================
           SUMMARY COUNT
           ==================================================== */

        if (elements.summaryCount) {
            elements.summaryCount.textContent =
                `${summary.length} Products`;
        }

        /* ====================================================
           EMPTY STATE
           ==================================================== */

        if (!summary.length) {

            tableBody.innerHTML = `
                <tr>
                    <td
                        colspan="12"
                        class="px-4 py-10 text-center text-sm text-gray-500">

                        No saved merchandise selections yet.

                    </td>
                </tr>
            `;

            return;
        }

        /* ====================================================
           SUMMARY ROWS
           ==================================================== */

        tableBody.innerHTML = summary.map(item => {

            const originalPrice = Math.max(
                0,
                number(item.originalPrice)
            );

            const sellingPrice = Math.max(
                0,
                number(item.sellingPrice, originalPrice)
            );

            const plannerDiscount = Math.min(
                100,
                Math.max(0, number(item.plannerDiscount))
            );

            const finalSellingPrice = calculatePricing(
                sellingPrice,
                plannerDiscount
            ).discountedPrice;

            const totalDiscount = Math.max(
                0,
                originalPrice - finalSellingPrice
            );

            const channels = Array.isArray(item.channels)
                ? item.channels
                : [];

            const product = products.find(
                product =>
                    String(product.id) === String(item.productId)
            );

            const stock = number(
                item.stock,
                number(product?.stock)
            );

            const quantity = Math.max(
                1,
                number(item.quantity, 1)
            );

            const fixtureType =
                FIXTURES[item.fixtureType] ||
                item.fixtureType ||
                "Not selected";

            return `
                <tr
                    data-summary-id="${escapeHTML(item.productId)}"
                    class="border-b border-gray-100 transition-colors hover:bg-gray-50">

                    <!-- CATEGORY -->

                    <td class="whitespace-nowrap px-4 py-3 text-gray-600">
                        ${escapeHTML(item.category || "Uncategorized")}
                    </td>

                    <!-- PRODUCT -->

                    <td class="min-w-40 px-4 py-3 font-medium text-gray-900">
                        ${escapeHTML(item.title || "Unnamed Product")}
                    </td>

                    <!-- ORIGINAL PRICE -->

                    <td class="whitespace-nowrap px-4 py-3 text-gray-700">
                        ${money(originalPrice)}
                    </td>

                    <!-- DISCOUNTED PRICE -->

                    <td class="px-4 py-3">
                        <input
                            type="number"
                            min="0"
                            step="0.01"
                            data-summary-price
                            aria-label="Selling price for ${escapeHTML(item.title)}"
                            value="${sellingPrice}"
                            class="w-28 max-w-full rounded-lg border border-gray-300 px-2 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100">
                    </td>

                    <!-- TOTAL DISCOUNT -->

                    <td class="whitespace-nowrap px-4 py-3 font-medium text-green-700">
                        ${money(totalDiscount)}
                    </td>

                    <!-- STOCK -->

                    <td class="whitespace-nowrap px-4 py-3 text-gray-700">
                        ${stock}
                    </td>

                    <!-- RATING -->

                    <td class="whitespace-nowrap px-4 py-3 text-amber-600">
                        ${number(item.rating).toFixed(2)} / 5
                    </td>

                    <!-- SALES CHANNEL -->

                    <td class="px-4 py-3">

                        <select
                            multiple
                            data-summary-channels
                            aria-label="Sales channels for ${escapeHTML(item.title)}"
                            class="min-h-20 w-36 max-w-full rounded-lg border border-gray-300 p-2 text-xs">

                            ${CHANNELS.map(channel => `
                                <option
                                    value="${escapeHTML(channel)}"
                                    ${channels.includes(channel) ? "selected" : ""}>

                                    ${escapeHTML(channel)}

                                </option>
                            `).join("")}

                        </select>

                    </td>

                    <!-- FLOOR -->

                    <td class="whitespace-nowrap px-4 py-3 text-gray-700">
                        ${escapeHTML(item.fixtureName || "Not assigned")}
                    </td>

                    <!-- FIXTURE TYPE -->

                    <td class="whitespace-nowrap px-4 py-3 text-gray-700">
                        ${escapeHTML(fixtureType)}
                    </td>

                    <!-- QUANTITY -->

                    <td class="whitespace-nowrap px-4 py-3 text-center text-gray-700">
                        ${quantity}
                    </td>

                    <!-- ACTIONS -->

                    <td class="whitespace-nowrap px-4 py-3">

                        <div class="flex items-center gap-2">

                            <button
                                type="button"
                                data-summary-save="${escapeHTML(item.productId)}"
                                class="rounded-lg bg-green-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-green-700">

                                Save

                            </button>

                            <button
                                type="button"
                                data-summary-delete="${escapeHTML(item.productId)}"
                                class="rounded-lg bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 transition hover:bg-red-100">

                                Delete

                            </button>

                        </div>

                    </td>

                </tr>
            `;

        }).join("");

        /* ====================================================
           INITIALIZE SUMMARY EVENTS
           ==================================================== */

        initializeSummaryEvents();
    }


    /* ========================================================
       SECTION 3C: SUMMARY TABLE EVENTS
       ======================================================== */

    function initializeSummaryEvents() {

        const tableBody = elements.summaryTableBody;

        if (!tableBody) return;

        // Prevent duplicate event listeners.
        if (tableBody.dataset.eventsInitialized === "true") {
            return;
        }

        tableBody.dataset.eventsInitialized = "true";

        tableBody.addEventListener("click", event => {

            const saveButton = event.target.closest(
                "[data-summary-save]"
            );

            if (saveButton && tableBody.contains(saveButton)) {

                saveSummaryRow(saveButton.dataset.summarySave);
                return;
            }

            const deleteButton = event.target.closest(
                "[data-summary-delete]"
            );

            if (deleteButton && tableBody.contains(deleteButton)) {

                deleteSummaryRow(deleteButton.dataset.summaryDelete);

            }

        });

    }

    /* ========================================================
       SAVE INDIVIDUAL SUMMARY ROW
       ======================================================== */

    function saveSummaryRow(productId) {

        const record = findSummary(productId);

        if (!record) return;

        const rows = elements.summaryTableBody;

        const row = Array.from(
            rows.querySelectorAll("[data-summary-id]")
        ).find(item =>
            item.dataset.summaryId === String(productId)
        );

        if (!row) return;

        /* ====================================================
           VALIDATE SELLING PRICE
           ==================================================== */

        const priceInput = row.querySelector(
            "[data-summary-price]"
        );

        const price = Number(priceInput?.value);

        if (
            !Number.isFinite(price) ||
            price < 0
        ) {

            alert("Please enter a valid selling price.");

            priceInput?.focus();

            return;
        }

        /* ====================================================
           VALIDATE SALES CHANNELS
           ==================================================== */

        const channelSelector = row.querySelector(
            "[data-summary-channels]"
        );

        const channels = channelSelector
            ? Array.from(channelSelector.selectedOptions)
                .map(option => option.value)
                .filter(channel => CHANNELS.includes(channel))
            : [];

        /* ====================================================
           RECALCULATE FINAL PRICE
           ==================================================== */

        const pricing = calculatePricing(
            price,
            record.plannerDiscount
        );

        /* ====================================================
           UPDATE EXISTING RECORD
           ==================================================== */

        record.sellingPrice = pricing.originalPrice;

        record.finalSellingPrice = pricing.discountedPrice;

        record.channels = channels;

        record.updatedAt = new Date().toISOString();

        /* ====================================================
           PERSIST CHANGES
           ==================================================== */

        if (!persistSummary()) return;

        renderSummary();

        showSummaryMessage(
            `${record.title} updated successfully.`
        );

    }

    /* ========================================================
       DELETE INDIVIDUAL SUMMARY ROW
       ======================================================== */

    function deleteSummaryRow(productId) {

        const record = findSummary(productId);

        if (!record) return;

        if (!confirm(
            `Are you sure you want to delete ${record.title} from the summary?`
        )) {
            return;
        }

        /* ====================================================
           REMOVE RECORD
           ==================================================== */

        const previousSummary = [...summary];

        summary = summary.filter(
            item => String(item.productId) !== String(productId)
        );

        /* ====================================================
           SAVE CHANGES
           ==================================================== */

        if (!persistSummary()) {

            summary = previousSummary;

            renderSummary();

            return;
        }

        renderSummary();

        showSummaryMessage(
            `${record.title} deleted successfully.`
        );

    }

    /* ========================================================
       SECTION 3D: SAVE ALL SUMMARY RECORDS
       ======================================================== */

    function saveAllSummary() {

        if (!summary.length) {
            showSummaryMessage(
                "There are no records to save.",
                false
            );
            return;
        }

        const tableBody = elements.summaryTableBody;

        if (!tableBody) return;

        const rows = Array.from(
            tableBody.querySelectorAll("[data-summary-id]")
        );

        const updates = [];

        /* ====================================================
           VALIDATE ALL ROWS BEFORE UPDATING
           ==================================================== */

        for (const row of rows) {

            const productId = row.dataset.summaryId;

            const record = findSummary(productId);

            if (!record) continue;

            const priceInput = row.querySelector(
                "[data-summary-price]"
            );

            const price = Number(priceInput?.value);

            if (!Number.isFinite(price) || price < 0) {

                showSummaryMessage(
                    `Invalid selling price for ${record.title}.`,
                    false
                );

                priceInput?.focus();

                return;
            }

            const channelSelector = row.querySelector(
                "[data-summary-channels]"
            );

            const channels = channelSelector
                ? Array.from(channelSelector.selectedOptions)
                    .map(option => option.value)
                    .filter(channel => CHANNELS.includes(channel))
                : [];

            updates.push({
                record,
                price,
                channels
            });
        }

        /* ====================================================
           APPLY VALIDATED CHANGES
           ==================================================== */

        const previousSummary = summary.map(item => ({
            ...item,
            channels: Array.isArray(item.channels)
                ? [...item.channels]
                : []
        }));

        updates.forEach(({ record, price, channels }) => {

            const pricing = calculatePricing(
                price,
                record.plannerDiscount
            );

            record.sellingPrice = pricing.originalPrice;

            record.finalSellingPrice = pricing.discountedPrice;

            record.channels = channels;

            record.updatedAt = new Date().toISOString();

        });

        /* ====================================================
           SAVE TO STORAGE
           ==================================================== */

        if (!persistSummary()) {

            summary = previousSummary;

            renderSummary();

            return;
        }

        renderSummary();

        showSummaryMessage(
            `${updates.length} summary records saved successfully.`
        );
    }


    /* ========================================================
       CLEAR ALL SUMMARY RECORDS
       ======================================================== */

    function clearAllSummary() {

        if (!summary.length) {

            showSummaryMessage(
                "The summary is already empty.",
                false
            );

            return;
        }

        const confirmed = confirm(
            "Are you sure you want to delete ALL saved merchandise summary records?"
        );

        if (!confirmed) return;

        const previousSummary = summary;

        summary = [];

        /* ====================================================
           SAVE EMPTY SUMMARY
           ==================================================== */

        if (!persistSummary()) {

            summary = previousSummary;

            renderSummary();

            return;
        }

        renderSummary();

        showSummaryMessage(
            "All summary records have been deleted."
        );
    }


    /* ========================================================
       SUMMARY BUTTON LISTENERS
       ======================================================== */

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


    /* ========================================================
       SECTION 3E: ADD PRODUCT TO FIXTURE
       ======================================================== */

    async function addProductToFixture(productId, card) {

        if (!selectedFixture) {
            alert("Please select a fixture on the floor plan first.");
            return;
        }

        if (!card) return;

        const product = products.find(
            item => String(item.id) === String(productId)
        );

        if (!product) {
            alert("Product could not be found.");
            return;
        }

        const addButton = card.querySelector(
            "[data-add-product]"
        );

        // Prevent duplicate submissions.
        if (addButton?.disabled) return;

        /* ====================================================
           VALIDATE QUANTITY AND FACINGS
           ==================================================== */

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
            alert(
                "Quantity must be between 1 and 10,000. Facings must be between 1 and the quantity."
            );
            return;
        }

        /* ====================================================
           SAVE BUTTON STATE
           ==================================================== */

        const originalText = addButton?.textContent;

        if (addButton) {
            addButton.disabled = true;
            addButton.textContent = "Adding...";
        }

        try {

            /* ================================================
               ADD PRODUCT THROUGH DJANGO API
               ================================================ */

            await apiRequest(
                endpoint(urls.addItem, selectedFixture.id),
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

            /* ================================================
               SAVE PRODUCT PLANNER INFORMATION
               ================================================ */

            saveProductPlanner(productId, card);

            /* ================================================
               REFRESH FIXTURE PLANOGRAM
               ================================================ */

            await loadPlanogram(selectedFixture.id);

            showSummaryMessage(
                `${product.title} added to ${selectedFixture.name}.`
            );

        } catch (error) {

            console.error(
                "Unable to add product to fixture:",
                error
            );

            alert(error.message || "Unable to add product.");

        } finally {

            if (addButton) {
                addButton.disabled = false;
                addButton.textContent = originalText || "Add to Selected Floor Fixture";
            }

        }
    }

    /* ========================================================
       LOAD FIXTURE PLANOGRAM
       ======================================================== */

    async function loadPlanogram(fixtureId) {

        const container = elements.planogramContainer;

        if (!container || !fixtureId) return;

        setLoading(container, "Loading fixture planogram...");

        try {

            const data = await apiRequest(
                endpoint(urls.fixturePlanogram, fixtureId)
            );

            // Render assigned product information.
            renderPlanogram(data);

            // Render the 2D fixture layout.
            renderPlanogram2D(data);

        } catch (error) {

            console.error("Planogram loading failed:", error);

            setLoading(
                container,
                error.message || "Unable to load fixture planogram."
            );

        }
    }


    async function assignProductToShelf(itemId, shelfId) {

        const fixtureId = elements.floorSelector?.value;

        if (!fixtureId || !itemId) {
            console.error("Missing fixture or product ID.");
            return;
        }

        const updateUrl = endpoint(
            urls.updateFixtureProduct,
            fixtureId,
            itemId
        );

        const formData = new URLSearchParams();

        formData.append(
            "shelf_id",
            shelfId == null ? "" : String(shelfId)
        );

        try {

            const response = await fetch(updateUrl, {
                method: "POST",
                headers: {
                    "X-CSRFToken": getCookie("csrftoken"),
                    "X-Requested-With": "XMLHttpRequest",
                    "Content-Type":
                        "application/x-www-form-urlencoded"
                },
                body: formData.toString(),
                credentials: "same-origin"
            });

            const result = await response.json();

            if (!response.ok || !result.success) {
                throw new Error(
                    result.error || "Unable to assign product."
                );
            }

            await loadPlanogram(fixtureId);

        } catch (error) {

            console.error("Shelf assignment failed:", error);

            alert(error.message);
        }
    }

/* ========================================================
   RENDER FIXTURE PLANOGRAM
   ======================================================== */

function renderPlanogram(data) {

    const container = elements.planogramContainer;

    if (!container) return;

    const items =
        data.items ||
        data.planogram_items ||
        (Array.isArray(data.planogram)
            ? data.planogram
            : data.planogram?.items) ||
        [];

    if (!Array.isArray(items) || items.length === 0) {

        setLoading(
            container,
            "No products assigned to this fixture."
        );

        return;
    }

    container.innerHTML = "";

    const fragment = document.createDocumentFragment();

    items.forEach(item => {

        const product = item.product || item;

        const title = product.title || "Unnamed Product";

        const thumbnail = product.thumbnail || null;

        const quantity = number(item.quantity, 1);
        const facings = number(item.facings, 1);

        const card = document.createElement("div");

        card.className = [
            "flex gap-4 rounded-xl border",
            "border-gray-200 bg-white p-3 mb-3"
        ].join(" ");

        /* PRODUCT IMAGE */

        const imageContainer = document.createElement("div");

        imageContainer.className = [
            "flex h-24 w-24 shrink-0",
            "items-center justify-center",
            "overflow-hidden rounded-lg bg-gray-100"
        ].join(" ");

        if (thumbnail) {

            const image = document.createElement("img");

            image.src = thumbnail;
            image.alt = title;

            image.loading = "lazy";

            image.className = "h-full w-full object-contain";

            image.onerror = () => {

                image.remove();

                imageContainer.textContent = "No image";

                imageContainer.classList.add(
                    "text-xs",
                    "text-gray-400"
                );

            };

            imageContainer.appendChild(image);

        } else {

            imageContainer.textContent = "No image";

            imageContainer.classList.add(
                "text-xs",
                "text-gray-400"
            );

        }

        /* PRODUCT INFORMATION */

        const details = document.createElement("div");

        details.className = "min-w-0 flex-1";

        const heading = document.createElement("h4");

        heading.className =
            "font-semibold text-sm text-gray-900";

        heading.textContent = title;

        const allocation = document.createElement("p");

        allocation.className =
            "mt-2 text-xs text-gray-600";

        allocation.textContent =
            `${facings} facing${facings !== 1 ? "s" : ""} · Qty: ${quantity}`;

        const specifications = document.createElement("p");

        specifications.className =
            "mt-2 text-xs text-gray-500";

        specifications.textContent =
            `Weight: ${number(product.weight)} (API units) · ` +
            `Dimensions: ${number(product.width)} × ` +
            `${number(product.height)} × ` +
            `${number(product.depth)} (API units)`;

        details.appendChild(heading);
        details.appendChild(allocation);
        details.appendChild(specifications);

        /* DELETE BUTTON */

        const actions = document.createElement("div");

        actions.className = "mt-3";

        const deleteButton = document.createElement("button");

        deleteButton.type = "button";

        deleteButton.dataset.deletePlanogramItem = item.id;

        deleteButton.className = [
            "rounded-lg bg-red-50 px-3 py-2",
            "text-xs font-medium text-red-700",
            "hover:bg-red-100"
        ].join(" ");

        deleteButton.textContent = "Remove";

        actions.appendChild(deleteButton);

        details.appendChild(actions);

        card.appendChild(imageContainer);
        card.appendChild(details);

        fragment.appendChild(card);

    });

    container.appendChild(fragment);

    initializePlanogramEvents();

}

/* ========================================================
   2D FIXTURE PLANOGRAM RENDERER
   ======================================================== */

function renderPlanogram2D(data) {

    const container = document.getElementById(
        "planogram2DContainer"
    );

    if (!container) return;

    const fixture = data.fixture || {};
    const items = Array.isArray(data.items) ? [...data.items] : [];

    const width = number(fixture.width);
    const depth = number(fixture.depth);

    if (width <= 0 || depth <= 0) {
        console.error("Invalid fixture dimensions.");
        return;
    }

    // Remove an existing canvas before rendering again.
    container.querySelector(
        "[data-planogram-2d]"
    )?.remove();

    const section = document.createElement("section");

    section.setAttribute("data-planogram-2d", "true");
    section.className = "mb-5 space-y-3";

    /* ----------------------------------------------------
       HEADER
       ---------------------------------------------------- */

    const header = document.createElement("div");

    header.className =
        "flex flex-wrap items-center justify-between gap-2";

    const heading = document.createElement("h4");

    heading.className =
        "text-sm font-semibold text-gray-900";

    heading.textContent = "2D Fixture Layout";

    const dimensions = document.createElement("span");

    dimensions.className =
        "text-xs text-gray-500";

    dimensions.textContent =
        `${width.toFixed(2)} m × ${depth.toFixed(2)} m`;

    header.append(heading, dimensions);

    section.appendChild(header);

    /* ----------------------------------------------------
       FIXTURE CANVAS
       ---------------------------------------------------- */

    const canvas = document.createElement("div");

    canvas.className = [
        "relative w-full overflow-hidden rounded-xl",
        "border-2 border-gray-400 bg-gray-100 p-3"
    ].join(" ");

    canvas.style.aspectRatio = `${width} / ${depth}`;
    canvas.style.minHeight = "190px";
    canvas.style.maxHeight = "420px";

    canvas.style.display = "flex";
    canvas.style.flexDirection = "column";

    canvas.style.backgroundImage =
        "linear-gradient(#d1d5db 1px, transparent 1px), " +
        "linear-gradient(90deg, #d1d5db 1px, transparent 1px)";

    canvas.style.backgroundSize = "20px 20px";

    /* ----------------------------------------------------
       PRODUCT GRID
       ---------------------------------------------------- */
    /* ----------------------------------------------------
       INDIVIDUAL SHELF ROWS
       ---------------------------------------------------- */

    const shelves = Array.isArray(data.shelves)
        ? [...data.shelves].sort(
            (a, b) => number(a.position) - number(b.position)
        )
        : [];

    const shelfContainer = document.createElement("div");

    shelfContainer.className = [
        "relative z-10 flex min-h-0 flex-1",
        "flex-col gap-2 overflow-y-auto"
    ].join(" ");

    shelves.forEach((shelfData, shelfIndex) => {

        const shelfItems = Array.isArray(shelfData.items)
            ? [...shelfData.items].sort(
                (a, b) => number(a.position) - number(b.position)
            )
            : [];

        const shelf = document.createElement("div");

        shelf.className = [
            "flex min-h-0 flex-1 flex-col gap-2",
            "rounded-lg border border-gray-300",
            "bg-white/95 p-2 shadow-sm"
        ].join(" ");

        // Shelf heading.
        const heading = document.createElement("div");

        heading.className =
            "text-xs font-bold uppercase tracking-wide text-gray-600";

        heading.textContent =
            shelfData.name || `SHELF ${shelfIndex + 1}`;

        shelf.appendChild(heading);

        if (!shelfItems.length) {

            const empty = document.createElement("div");

            empty.className = [
                "flex min-h-10 flex-1 items-center",
                "justify-center rounded-md",
                "border border-dashed border-gray-300",
                "text-xs text-gray-400"
            ].join(" ");

            empty.textContent =
                "Empty shelf · Available";

            shelf.appendChild(empty);

        } else {

            const productGrid = document.createElement("div");

            productGrid.className =
                "grid grid-cols-1 gap-2 sm:grid-cols-2";

            shelfItems.forEach((item, index) => {

                const title =
                    item.title ||
                    item.product_title ||
                    "Unnamed Product";

                const facings = Math.max(
                    0,
                    Math.floor(number(item.facings, 1))
                );

                const quantity = Math.max(
                    0,
                    Math.floor(number(item.quantity, 0))
                );

                const card = document.createElement("div");

                card.className = [
                    "flex min-w-0 items-center gap-3",
                    "rounded-lg border border-blue-300",
                    "bg-white p-2 shadow-sm"
                ].join(" ");

                card.dataset.planogramItemId =
                    item.id ?? "";

                card.dataset.position = index;

                card.dataset.shelfId =
                    item.shelf_id ?? shelfData.id ?? "";

                // Database thumbnail.
                const thumbnail =
                    document.createElement("img");

                const imageUrl =
                    item.thumbnail ||
                    item.images?.[0] ||
                    "";

                thumbnail.className = [
                    "h-14 w-14 shrink-0 rounded-lg",
                    "border border-gray-200",
                    "bg-white object-contain"
                ].join(" ");

                thumbnail.alt = title;
                thumbnail.loading = "lazy";

                if (
                    typeof imageUrl === "string" &&
                    /^https:\/\//i.test(imageUrl)
                ) {
                    thumbnail.src = imageUrl;
                }

                // Product information.
                const details =
                    document.createElement("div");

                details.className =
                    "flex min-w-0 flex-1 flex-col gap-1";

                const name =
                    document.createElement("p");

                name.className =
                    "break-words text-xs font-semibold text-gray-800";

                name.textContent = title;

                // Facing indicators.
                const facingContainer =
                    document.createElement("div");

                facingContainer.className =
                    "flex flex-wrap gap-1";

                for (
                    let i = 0;
                    i < Math.min(facings, 8);
                    i++
                ) {

                    const facing =
                        document.createElement("span");

                    facing.className =
                        "h-3 w-2 rounded-sm border border-blue-500 bg-blue-200";

                    facingContainer.appendChild(facing);
                }

                // Quantity and facings.
                const summary =
                    document.createElement("p");

                summary.className =
                    "text-xs text-gray-500";

                summary.textContent =
                    `${facings} facing${facings === 1 ? "" : "s"} · Qty ${quantity}`;

                details.append(
                    name,
                    facingContainer,
                    summary
                );

                card.append(thumbnail, details);

                productGrid.appendChild(card);
            });

            shelf.appendChild(productGrid);
        }

        shelfContainer.appendChild(shelf);
    });

    if (!shelves.length) {

        const empty = document.createElement("div");

        empty.className =
            "flex flex-1 items-center justify-center text-sm text-gray-500";

        empty.textContent =
            "No shelves configured for this fixture.";

        shelfContainer.appendChild(empty);
    }

    canvas.appendChild(shelfContainer);

    /* ----------------------------------------------------
      UNASSIGNED PRODUCTS
      ---------------------------------------------------- */

    const unassignedItems = Array.isArray(data.unassigned_items)
        ? data.unassigned_items
        : [];

    if (unassignedItems.length) {

        const unassignedSection = document.createElement("div");

        unassignedSection.className = [
            "mt-3 rounded-lg border border-amber-300",
            "bg-amber-50 p-3"
        ].join(" ");

        const unassignedHeading = document.createElement("p");

        unassignedHeading.className =
            "mb-2 text-xs font-bold uppercase tracking-wide text-amber-800";

        unassignedHeading.textContent =
            `Unassigned Products (${unassignedItems.length})`;

        unassignedSection.appendChild(unassignedHeading);

        unassignedItems.forEach(item => {

            const row = document.createElement("div");

            row.className =
                "flex items-center gap-3 rounded-lg border border-amber-200 bg-white p-2";

            const thumbnail = document.createElement("img");

            thumbnail.className =
                "h-12 w-12 shrink-0 rounded-lg object-contain";

            thumbnail.alt = item.title || "Product";

            const imageUrl = item.thumbnail || "";

            if (
                typeof imageUrl === "string" &&
                /^https:\/\//i.test(imageUrl)
            ) {
                thumbnail.src = imageUrl;
                thumbnail.loading = "lazy";
            }

            const details = document.createElement("div");

            details.className =
                "min-w-0 flex-1";

            const name = document.createElement("p");

            name.className =
                "text-xs font-semibold text-gray-800";

            name.textContent =
                item.title || "Unnamed Product";

            const status = document.createElement("p");

            status.className =
                "text-xs text-amber-700";

            status.textContent =
                `Not assigned · Qty ${number(item.quantity, 0)}`;

            details.append(name, status);

            row.append(thumbnail, details);

            unassignedSection.appendChild(row);
        });

    }


    /* ----------------------------------------------------
       FINAL RENDER
       ---------------------------------------------------- */

    // Add shelves to fixture canvas.
    canvas.appendChild(shelfContainer);

    // Add fixture canvas to section.
    section.appendChild(canvas);

    // Add unassigned products below the canvas.
    if (unassignedItems.length) {
        section.appendChild(unassignedSection);
    }

    // Calculate assigned products and facings.
    const assignedItems = shelves.flatMap(shelf => {
        return Array.isArray(shelf.items) ? shelf.items : [];
    });

    const totalFacings = assignedItems.reduce((total, item) => {
        return total + number(item.facings, 0);
    }, 0);

    const footer = document.createElement("p");

    footer.className = "text-xs text-gray-500";

    footer.textContent =
        `${data.total_items ?? data.items?.length ?? 0} total products · ` +
        `${assignedItems.length} assigned · ` +
        `${unassignedItems.length} unassigned · ` +
        `${totalFacings} assigned facings`;

    section.appendChild(footer);

    // Display the visual planogram above product cards.
    container.prepend(section);
}

    /* ========================================================
       PLANOGRAM EVENTS
       ======================================================== */

    function initializePlanogramEvents() {

        const container = elements.planogramContainer;

        if (!container) return;

        // Attach the event listener only once.
        if (container.dataset.eventsInitialized === "true") {
            return;
        }

        container.dataset.eventsInitialized = "true";

        container.addEventListener("click", event => {

            const button = event.target.closest(
                "[data-delete-planogram-item]"
            );

            if (!button || !container.contains(button)) return;

            if (button.disabled) return;

            deletePlanogramItem(
                button.dataset.deletePlanogramItem,
                button
            );

        });
    }


    /* ========================================================
       DELETE PLANOGRAM ITEM
       ======================================================== */

    async function deletePlanogramItem(itemId, button) {

        if (!selectedFixture) {
            showSummaryMessage(
                "Please select a fixture first.",
                false
            );
            return;
        }

        if (!confirm(
            "Remove this product from the selected fixture?"
        )) {
            return;
        }

        const originalText = button?.textContent;

        if (button) {
            button.disabled = true;
            button.textContent = "Removing...";
        }

        try {

            /* ================================================
               DELETE THROUGH DJANGO API
               ================================================ */

            await apiRequest(
                endpoint(urls.deleteItem, itemId),
                {
                    method: "POST"
                }
            );

            /* ================================================
               REFRESH PLANOGRAM
               ================================================ */

            await loadPlanogram(selectedFixture.id);

            showSummaryMessage(
                "Planogram product removed successfully."
            );

        } catch (error) {

            console.error(
                "Unable to remove planogram item:",
                error
            );

            if (button) {
                button.disabled = false;
                button.textContent = originalText || "Remove";
            }

            showSummaryMessage(
                error.message || "Unable to remove product.",
                false
            );

        }
    }

/* ========================================================
   SECTION 3E — FLOOR LOADING
   ======================================================== */

async function loadFloor() {

    if (!elements.floorSelector || !elements.floorCanvas) {
        return;
    }

    const floorId = elements.floorSelector.value;

    if (!floorId) {
        setLoading(elements.floorCanvas, "No floor selected.");
        return;
    }

    const requestId = ++floorRequestSequence;

    if (String(currentFloor) !== String(floorId)) {

        selectedFixture = null;

        setLoading(
            elements.fixtureDetails,
            "Select a fixture on this floor."
        );

        setLoading(
            elements.planogramContainer,
            "Select a fixture to view its planogram."
        );
    }

    currentFloor = floorId;

    setLoading(elements.floorCanvas, "Loading floor plan...");

    setLoading(
        elements.fixtureDetails,
        "Select a fixture to view its details."
    );

    setLoading(
        elements.planogramContainer,
        "Select a fixture to view its planogram."
    );

    try {

        const data = await apiRequest(
            endpoint(urls.floor, floorId)
        );

        // Ignore outdated requests.
        if (requestId !== floorRequestSequence) return;

        if (!data.floor) {
            throw new Error("Floor information is missing.");
        }

        const width = number(data.floor.width);
        const height = number(data.floor.height);

        if (width <= 0 || height <= 0) {
            throw new Error("Invalid floor dimensions.");
        }

        currentFloorData = data;

        currentRooms = Array.isArray(data.rooms)
            ? data.rooms
            : [];

        currentFixtures = Array.isArray(data.fixtures)
            ? data.fixtures
            : [];

        renderFloor(
            data.floor,
            data.architectural?.features || []
        );

        updateProductFixtureCards();

    } catch (error) {

        if (requestId !== floorRequestSequence) return;

        console.error("Floor loading failed:", error);

        setLoading(
            elements.floorCanvas,
            error.message || "Unable to load floor plan."
        );

    }
}


/* ========================================================
   SECTION 3E — RENDER FLOOR
   ======================================================== */

function renderFloor(floor, architecturalFeatures = []) {

    const canvas = elements.floorCanvas;

    if (!canvas) return;

    const width = number(floor.width);
    const height = number(floor.height);

    if (width <= 0 || height <= 0) {
        setLoading(canvas, "Invalid floor dimensions.");
        return;
    }

    // Responsive proportional canvas.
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

    // Build elements off-screen before inserting.
    const fragment = document.createDocumentFragment();

    /* ====================================================
       ARCHITECTURAL FEATURES
       ==================================================== */

    if (Array.isArray(architecturalFeatures)) {

        architecturalFeatures.forEach(feature => {

            const x = number(feature.x);
            const y = number(feature.y);
            const featureWidth = number(feature.width);
            const featureHeight = number(feature.height);

            if (featureWidth <= 0 || featureHeight <= 0) {
                return;
            }

            const element = document.createElement("div");

            const kind = String(feature.kind || "default")
                .replace(/[^a-zA-Z0-9_-]/g, "");

            element.className =
                `floor-architecture floor-architecture--${kind}`;

            element.style.left = `${x / width * 100}%`;
            element.style.top = `${y / height * 100}%`;

            element.style.width =
                `${featureWidth / width * 100}%`;

            element.style.height =
                `${featureHeight / height * 100}%`;

            fragment.appendChild(element);

        });

    }

    /* ====================================================
       FLOOR ROOMS
       ==================================================== */

    currentRooms.forEach(room => {

        const roomWidth = number(room.width);
        const roomHeight = number(room.height);

        if (roomWidth <= 0 || roomHeight <= 0) {
            return;
        }

        const element = document.createElement("div");

        element.className = "floor-room";

        element.style.left =
            `${number(room.x) / width * 100}%`;

        element.style.top =
            `${number(room.y) / height * 100}%`;

        element.style.width =
            `${roomWidth / width * 100}%`;

        element.style.height =
            `${roomHeight / height * 100}%`;

        element.style.background = room.color || "#DBEAFE";

        element.textContent = room.name || "";

        element.title = room.name || "Floor room";

        fragment.appendChild(element);

    });

    /* ====================================================
       FLOOR FIXTURES
       ==================================================== */

    currentFixtures.forEach(fixture => {

        const fixtureWidth = number(fixture.width);
        const fixtureDepth = number(fixture.depth);

        if (fixtureWidth <= 0 || fixtureDepth <= 0) {
            return;
        }

        const element = document.createElement("button");

        element.type = "button";

        const fixtureType = String(
            fixture.fixture_type || fixture.type || "shelf"
        ).replace(/[^a-zA-Z0-9_-]/g, "");

        element.className = `floor-fixture floor-fixture--${fixtureType}`;

        const isSelected =
            String(selectedFixture?.id) === String(fixture.id);

        if (isSelected) {
            element.classList.add("selected");
        }

        element.style.left =
            `${number(fixture.x) / width * 100}%`;

        element.style.top =
            `${number(fixture.y) / height * 100}%`;

        element.style.width =
            `${fixtureWidth / width * 100}%`;

        element.style.height =
            `${fixtureDepth / height * 100}%`;

        const fixtureLabel = document.createElement("span");

        fixtureLabel.className = "floor-fixture__label";

        fixtureLabel.textContent = fixture.name || "Fixture";

        element.title = fixture.name || "Select fixture";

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

    // Insert all floor elements together.
    canvas.appendChild(fragment);

}

/* ========================================================
   SECTION 3E — SELECT FIXTURE
   ======================================================== */

async function selectFixture(fixture) {

    const selectionId = ++planogramRequestSequence;

    if (!fixture || !fixture.id) return;

    selectedFixture = fixture;

    // Update fixture references on merchandise cards.
    updateProductFixtureCards();

    // Refresh the selected fixture appearance.
    if (currentFloorData?.floor) {

        renderFloor(
            currentFloorData.floor,
            currentFloorData.architectural?.features || []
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
                            ${escapeHTML(fixture.name || "Unnamed Fixture")}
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
            ?.addEventListener("click", deleteSelectedFixture);

    }

    // Load the selected fixture planogram.
    await loadPlanogram(fixture.id, selectionId);
}


/* ========================================================
   SECTION 3E — UPDATE PRODUCT FIXTURE CARDS
   ======================================================== */

function updateProductFixtureCards() {

    const container = elements.productResults;

    if (!container) return;

    container
        .querySelectorAll(".product-card")
        .forEach(card => {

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
   SECTION 3F — DELETE SELECTED FIXTURE
   ======================================================== */

async function deleteSelectedFixture() {

    if (!selectedFixture) return;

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

        // Delete fixture through the existing Django endpoint.
        await apiRequest(
            endpoint(urls.deleteFixture, fixture.id),
            {
                method: "POST"
            }
        );

        // Clear the selected fixture.
        selectedFixture = null;

        // Clear fixture details.
        setLoading(
            elements.fixtureDetails,
            "Select a fixture to view its details."
        );

        // Clear planogram details.
        setLoading(
            elements.planogramContainer,
            "Select a fixture to view its planogram."
        );

        // Refresh the floor and merchandise cards.
        await loadFloor();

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
   SECTION 3F — CLEAR FLOOR FIXTURES
   ======================================================== */

async function clearFloor() {

    if (!currentFloor) {

        showMessage("Please select a floor first.", false);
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

        // Clear fixtures through Django.
        await apiRequest(
            endpoint(urls.clearFloor, currentFloor),
            {
                method: "POST"
            }
        );

        // Reset selected fixture.
        selectedFixture = null;

        // Clear fixture details.
        setLoading(
            elements.fixtureDetails,
            "Select a fixture to view its details."
        );

        // Clear planogram.
        setLoading(
            elements.planogramContainer,
            "Select a fixture to view its planogram."
        );

        // Reload current floor.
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
   SECTION 3F — EXPORT FLOOR PLAN
   ======================================================== */

async function exportFloor() {

    if (!currentFloor) {

        showMessage("Please select a floor first.", false);
        return;

    }

    const button = elements.exportFloor;

    if (button) {

        button.disabled = true;
        button.textContent = "Exporting...";

    }

    try {

        // Request floor configuration.
        const data = await apiRequest(
            endpoint(urls.exportFloor, currentFloor),
            {
                method: "POST"
            }
        );

        if (!data.config) {

            throw new Error(
                "No floor configuration was returned."
            );

        }

        // Create downloadable JSON file.
        const blob = new Blob(
            [
                JSON.stringify(data.config, null, 2)
            ],
            {
                type: "application/json"
            }
        );

        const downloadUrl = URL.createObjectURL(blob);

        const link = document.createElement("a");

        link.href = downloadUrl;

        link.download = `floor-${currentFloor}-plan.json`;

        document.body.appendChild(link);

        link.click();

        link.remove();

        // Release browser memory after download processing.
        window.setTimeout(() => {
            URL.revokeObjectURL(downloadUrl);
        }, 1000);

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

        if (button) {

            button.disabled = false;
            button.textContent = "Export Drawing";

        }

    }
}



/* ========================================================
   SECTION 3G — CREATE FIXTURE
   ======================================================== */

async function createFixture(event) {

    event.preventDefault();

    if (!currentFloor) {
        showMessage("Please select a floor first.", false);
        return;
    }

    const form = elements.fixtureForm;

    const button = form?.querySelector(
        'button[type="submit"]'
    );

    if (!form || !form.checkValidity()) {
        form?.reportValidity();
        return;
    }

    if (button?.disabled) return;

    const fixture = {
        name: elements.fixtureName.value.trim(),
        type: elements.fixtureType.value,
        x: number(elements.fixtureX.value, -1),
        y: number(elements.fixtureY.value, -1),
        width: number(elements.fixtureWidth.value, 0),
        depth: number(elements.fixtureDepth.value, 0)
    };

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

    if (button) {
        button.disabled = true;
        button.textContent = "Adding Fixture...";
    }

    try {

        await apiRequest(
            endpoint(urls.addFixture, currentFloor),
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify(fixture)
            }
        );

        form.reset();

        await loadFloor();

        showMessage("Fixture created successfully.");

    } catch (error) {

        console.error("Fixture creation failed:", error);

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
   SECTION 3G — EVENT LISTENERS
   ======================================================== */

// Prevent duplicate event initialization.
let merchandiseEventsInitialized = false;

function initializeMerchandiseEvents() {

    if (merchandiseEventsInitialized) return;

    merchandiseEventsInitialized = true;

    /* ====================================================
       FLOOR SELECTOR
       ==================================================== */

    elements.floorSelector?.addEventListener(
        "change",
        loadFloor
    );


    /* ====================================================
       CLEAR FLOOR
       ==================================================== */

    elements.clearFloor?.addEventListener(
        "click",
        clearFloor
    );


    /* ====================================================
       EXPORT FLOOR
       ==================================================== */

    elements.exportFloor?.addEventListener(
        "click",
        exportFloor
    );


    /* ====================================================
       PRODUCT SEARCH
       ==================================================== */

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

            activeCategory = button.dataset.category;

            renderProductCategories();

            applyProductFilters();

        }
    );


    /* ====================================================
       CREATE FIXTURE
       ==================================================== */

    elements.fixtureForm?.addEventListener(
        "submit",
        createFixture
    );

}

/* ========================================================
   SECTION 3G — INITIALIZE EVENTS
   ======================================================== */

initializeMerchandiseEvents();



/* ========================================================
   SECTION 3G — RENDER PRODUCTS
   ======================================================== */

function renderProducts(items) {

    if (!elements.productResults) return;

    if (!Array.isArray(items) || items.length === 0) {

        elements.productResults.innerHTML = `
            <div class="col-span-full rounded-xl border border-gray-200 bg-white p-8 text-center">
                <p class="text-sm text-gray-500">
                    No merchandise products found.
                </p>
            </div>
        `;

        return;
    }

    elements.productResults.innerHTML = items
        .map(product => renderProductCard(product))
        .join("");

    initializeProductCardEvents();
}


/* ========================================================
   SECTION 3G — INITIALIZE APPLICATION
   ======================================================== */

async function initialize() {

    console.info("AlwaysSmile Merchandise Planner initializing...");

    initializeMerchandiseEvents();

    renderSummary();

    if (
        elements.floorSelector &&
        elements.floorCanvas &&
        elements.floorSelector.value
    ) {
        await loadFloor();
    }

    if (elements.productResults) {
        await loadProducts();
    }

    console.info("AlwaysSmile Merchandise Planner initialized.");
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
