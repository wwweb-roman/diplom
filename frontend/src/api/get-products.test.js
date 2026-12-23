import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import { getProducts, getProductFacets } from "./get-products"

describe("catalog API query params", () => {
    beforeEach(() => {
        vi.stubGlobal("fetch", vi.fn(async () => ({
            status: 200,
            json: async () => ({ error: null, data: { items: [], total: 0 } })
        })))
    })

    afterEach(() => {
        vi.unstubAllGlobals()
    })

    const lastUrl = () => new URL(globalThis.fetch.mock.calls[0][0])

    it("passes filters, sort and pagination to /products", async () => {
        await getProducts({
            limit_page: 6,
            query_text: "смартфон",
            page: 2,
            sort: "rating",
            selected_category: "electronics",
            price_min: 1000,
            price_max: 50000,
            color: ["чёрный", "белый"],
            in_stock: true,
            discounted: true,
            rating_min: 4
        })

        const url = lastUrl()
        expect(url.pathname).toBe("/products")
        const params = url.searchParams
        expect(params.get("limit_page")).toBe("6")
        expect(params.get("query_text")).toBe("смартфон")
        expect(params.get("page")).toBe("2")
        expect(params.get("sort")).toBe("rating")
        expect(params.get("selected_category")).toBe("electronics")
        expect(params.get("price_min")).toBe("1000")
        expect(params.get("price_max")).toBe("50000")
        expect(params.get("color")).toBe("чёрный,белый")
        expect(params.get("in_stock")).toBe("1")
        expect(params.get("discounted")).toBe("1")
        expect(params.get("rating_min")).toBe("4")
    })

    it("omits empty filters and false toggles", async () => {
        await getProducts({
            query_text: "",
            price_min: "",
            price_max: "",
            color: [],
            in_stock: false,
            discounted: false,
            rating_min: null
        })

        const params = lastUrl().searchParams
        for (const key of ["query_text", "price_min", "price_max", "color", "in_stock", "discounted", "rating_min", "sort"]) {
            expect(params.has(key)).toBe(false)
        }
    })

    it("keeps zero price bound", async () => {
        await getProducts({ price_min: 0, price_max: 1000 })
        const params = lastUrl().searchParams
        expect(params.get("price_min")).toBe("0")
        expect(params.get("price_max")).toBe("1000")
    })

    it("requests facets from /products/facets with the same filters", async () => {
        await getProductFacets({ query_text: "бутылка", selected_category: "sport", color: ["серебристый"], rating_min: 4 })

        const url = lastUrl()
        expect(url.pathname).toBe("/products/facets")
        expect(url.searchParams.get("query_text")).toBe("бутылка")
        expect(url.searchParams.get("selected_category")).toBe("sport")
        expect(url.searchParams.get("color")).toBe("серебристый")
        expect(url.searchParams.get("rating_min")).toBe("4")
    })
})
