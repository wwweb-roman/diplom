import { describe, it, expect } from "vitest"
import { buildCatalogSearch, parseCatalogSearch, DEFAULT_CATALOG_FILTERS } from "./catalog-url"

describe("catalog URL params", () => {
    it("returns default filters for an empty search string", () => {
        expect(parseCatalogSearch("")).toEqual(DEFAULT_CATALOG_FILTERS)
        expect(parseCatalogSearch("?unknown=1")).toEqual(DEFAULT_CATALOG_FILTERS)
    })

    it("parses full filter state from URL", () => {
        const params = buildCatalogSearch({
            selectedCategory: "home",
            query_text: "лампа",
            sort: "price_desc",
            priceMin: 5000,
            priceMax: 20000,
            colors: ["чёрный", "белый"],
            inStock: true,
            discounted: true,
            ratingMin: 4
        })
        const parsed = parseCatalogSearch(params)

        expect(parsed).toEqual({
            selectedCategory: "home",
            query_text: "лампа",
            sort: "price_desc",
            priceMin: "5000",
            priceMax: "20000",
            colors: ["чёрный", "белый"],
            inStock: true,
            discounted: true,
            ratingMin: 4
        })
        // Кириллица корректно кодируется и декодируется
        expect(params.toString()).toContain("color=%D1%87")
        expect(params.toString()).toContain("q=%D0%BB")
    })

    it("omits defaults from the URL", () => {
        expect(buildCatalogSearch(DEFAULT_CATALOG_FILTERS).toString()).toBe("")
        expect(buildCatalogSearch({}).toString()).toBe("")
        expect(buildCatalogSearch({ selectedCategory: "all", query_text: "   ", sort: "popular" }).toString()).toBe("")
    })

    it("supports legacy parameter names and ignores invalid values", () => {
        const parsed = parseCatalogSearch(
            "?selected_category=clothes&query_text=худи&sort=unknown&rating_min=9&price_min=abc&price_max=-5&color=чёрный,чёрный,,синий&in_stock=true&discounted=0"
        )
        expect(parsed.selectedCategory).toBe("clothes")
        expect(parsed.query_text).toBe("худи")
        expect(parsed.sort).toBe("popular")
        expect(parsed.ratingMin).toBeNull()
        expect(parsed.priceMin).toBe("")
        expect(parsed.priceMax).toBe("")
        expect(parsed.colors).toEqual(["чёрный", "синий"])
        expect(parsed.inStock).toBe(true)
        expect(parsed.discounted).toBe(false)
    })

    it("swaps reversed price bounds and sanitizes price digits", () => {
        const parsed = parseCatalogSearch("?price_min=9000&price_max=1000")
        expect(parsed.priceMin).toBe("1000")
        expect(parsed.priceMax).toBe("9000")

        // Нецифровые символы вычищаются, а перевёрнутые границы меняются местами (0 — допустимая цена)
        const sanitized = parseCatalogSearch("?price_min=1abc000&price_max=0")
        expect(sanitized.priceMin).toBe("0")
        expect(sanitized.priceMax).toBe("1000")
    })

    it("round-trips state through URLSearchParams", () => {
        const state = {
            selectedCategory: "electronics",
            query_text: "смартфон",
            sort: "new",
            priceMin: "1000",
            priceMax: "",
            colors: ["серый"],
            inStock: false,
            discounted: true,
            ratingMin: null
        }
        const parsed = parseCatalogSearch(buildCatalogSearch(state))
        expect(parsed).toEqual(state)
        expect(buildCatalogSearch(parsed).toString()).toBe(buildCatalogSearch(state).toString())
    })
})
