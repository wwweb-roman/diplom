// Сериализация фильтров каталога в query-параметры URL и обратно.
// Ссылка вида /?category=home&discounted=1&sort=price_asc&color=чёрный,белый
// полностью восстанавливает состояние каталога.

export const CATALOG_SORTS = ["popular", "rating", "new", "price_asc", "price_desc", "discount"]

export const DEFAULT_CATALOG_FILTERS = {
    selectedCategory: "all",
    query_text: "",
    sort: "popular",
    priceMin: "",
    priceMax: "",
    colors: [],
    inStock: false,
    discounted: false,
    ratingMin: null
}

const sanitizePrice = (value) => {
    if (value === null || value === undefined) return ""
    const raw = String(value).trim()
    if (raw.startsWith("-")) return ""
    const digits = raw.replace(/\D/g, "").slice(0, 9)
    if (!digits) return ""
    return String(Number(digits))
}

const toNumber = (value) => {
    const number = Number(value)
    return Number.isFinite(number) ? number : null
}

export const parseCatalogSearch = (search = "") => {
    const params = search instanceof URLSearchParams ? search : new URLSearchParams(search)

    const category = (params.get("category") || params.get("selected_category") || "").trim() || "all"
    const query = (params.get("q") ?? params.get("query_text") ?? "").trim()

    const sortParam = params.get("sort")
    const sort = CATALOG_SORTS.includes(sortParam) ? sortParam : "popular"

    let priceMin = sanitizePrice(params.get("price_min"))
    let priceMax = sanitizePrice(params.get("price_max"))
    if (priceMin !== "" && priceMax !== "" && Number(priceMin) > Number(priceMax)) {
        [priceMin, priceMax] = [priceMax, priceMin]
    }

    const colors = [...new Set(
        String(params.get("color") || "")
            .split(",")
            .map((color) => color.trim())
            .filter(Boolean)
    )].slice(0, 20)

    const inStock = params.get("in_stock") === "1" || params.get("in_stock") === "true"
    const discounted = params.get("discounted") === "1" || params.get("discounted") === "true"

    const ratingValue = toNumber(params.get("rating_min"))
    const ratingMin = ratingValue !== null && Number.isInteger(ratingValue) && ratingValue >= 1 && ratingValue <= 5
        ? ratingValue
        : null

    return {
        selectedCategory: category,
        query_text: query,
        sort,
        priceMin,
        priceMax,
        colors,
        inStock,
        discounted,
        ratingMin
    }
}

// Собирает query-параметры только для непустых/недефолтных значений — ссылка остаётся короткой
export const buildCatalogSearch = (state = {}) => {
    const params = new URLSearchParams()

    const category = typeof state.selectedCategory === "string" ? state.selectedCategory.trim() : ""
    if (category && category !== "all") params.set("category", category)

    const query = typeof state.query_text === "string" ? state.query_text.trim() : ""
    if (query) params.set("q", query)

    if (CATALOG_SORTS.includes(state.sort) && state.sort !== "popular") params.set("sort", state.sort)

    const priceMin = sanitizePrice(state.priceMin)
    const priceMax = sanitizePrice(state.priceMax)
    if (priceMin !== "") params.set("price_min", priceMin)
    if (priceMax !== "") params.set("price_max", priceMax)

    if (Array.isArray(state.colors) && state.colors.length > 0) {
        params.set("color", state.colors.map((color) => String(color).trim()).filter(Boolean).join(","))
    }
    if (state.inStock) params.set("in_stock", "1")
    if (state.discounted) params.set("discounted", "1")
    if (state.ratingMin) params.set("rating_min", String(state.ratingMin))

    return params
}
