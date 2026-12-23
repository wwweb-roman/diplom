import { describe, it, expect } from "vitest"
import { product } from "./product"

const getInitialState = () => product(undefined, { type: "@@INIT" })

describe("product reducer", () => {
    it("returns initial state", () => {
        const state = getInitialState()
        expect(state).toMatchObject({
            listProducts: [],
            listCategories: [],
            selectedCategory: "all",
            selectedProduct: {},
            basket: {},
            favorites: [],
            globalError: "",
            user: null,
            adminData: null,
            showModalAdmin: false,
            limit_page: 30,
            query_text: "",
            page: 1,
            count_products: 0,
            sort: "popular",
            priceMin: "",
            priceMax: "",
            colors: [],
            inStock: false,
            discounted: false,
            ratingMin: null,
            facets: null
        })
    })

    it("keeps the same state for unknown actions", () => {
        const state = getInitialState()
        expect(product(state, { type: "UNKNOWN" })).toBe(state)
    })

    it("CREATE_PRODUCTS stores items and total", () => {
        const items = [{ _id: 1 }, { _id: 2 }]
        const state = product(getInitialState(), { type: "CREATE_PRODUCTS", payload: { items, total: 10 } })
        expect(state.listProducts).toEqual(items)
        expect(state.count_products).toBe(10)
        expect(state.page).toBe(1)
    })

    it("CREATE_PRODUCTS clamps the current page when the last page disappears", () => {
        const before = { ...getInitialState(), limit_page: 4, page: 3 }
        const state = product(before, { type: "CREATE_PRODUCTS", payload: { items: [], total: 8 } })
        expect(state.page).toBe(2)
        expect(state.count_products).toBe(8)
    })

    it("CREATE_PRODUCTS keeps the page when it is still within range", () => {
        const before = { ...getInitialState(), limit_page: 4, page: 2 }
        const state = product(before, { type: "CREATE_PRODUCTS", payload: { items: [], total: 12 } })
        expect(state.page).toBe(2)
    })

    it("CREATE_PRODUCTS with explicit page resets the loaded page (new filter batch)", () => {
        const before = { ...getInitialState(), limit_page: 30, page: 3 }
        const state = product(before, { type: "CREATE_PRODUCTS", payload: { items: [{ _id: 1 }], total: 100, page: 1 } })
        expect(state.page).toBe(1)
        expect(state.listProducts).toEqual([{ _id: 1 }])
        expect(state.count_products).toBe(100)
    })

    it("APPEND_PRODUCTS appends the next batch without duplicates and updates page and total", () => {
        const before = {
            ...getInitialState(),
            page: 1,
            listProducts: [{ _id: 1 }, { _id: 2 }],
            count_products: 45
        }

        const state = product(before, {
            type: "APPEND_PRODUCTS",
            payload: { items: [{ _id: 2 }, { _id: 3 }, { _id: 4 }], total: 45, page: 2 }
        })

        expect(state.listProducts).toEqual([{ _id: 1 }, { _id: 2 }, { _id: 3 }, { _id: 4 }])
        expect(state.page).toBe(2)
        expect(state.count_products).toBe(45)

        const autoPage = product(before, {
            type: "APPEND_PRODUCTS",
            payload: { items: [{ _id: 3 }], total: 10 }
        })
        expect(autoPage.page).toBe(2)
        expect(autoPage.count_products).toBe(10)
    })

    it("stores product, categories, basket, error and admin data", () => {
        let state = getInitialState()
        state = product(state, { type: "CREATE_PRODUCT", payload: { _id: 5, title: "Лампа" } })
        expect(state.selectedProduct).toEqual({ _id: 5, title: "Лампа" })

        state = product(state, { type: "CREATE_CATEGORIES", payload: [{ _id: 1 }] })
        expect(state.listCategories).toEqual([{ _id: 1 }])

        state = product(state, { type: "CREATE_BASKET", payload: { _id: 1, products: [] } })
        expect(state.basket).toEqual({ _id: 1, products: [] })

        state = product(state, { type: "SET_GLOBAL_ERROR", payload: "Ошибка" })
        expect(state.globalError).toBe("Ошибка")

        state = product(state, { type: "SET_FAVORITES", payload: [3, 5] })
        expect(state.favorites).toEqual([3, 5])

        state = product(state, { type: "SET_ADMIN_DATA", payload: [{ _id: 1 }] })
        expect(state.adminData).toEqual([{ _id: 1 }])

        state = product(state, { type: "SET_SHOW_MODAL_ADMIN", payload: true })
        expect(state.showModalAdmin).toBe(true)

        state = product(state, { type: "SET_ACTIVE_EDITABLE_CONTENT", payload: "products" })
        expect(state.activeEditableContent).toBe("products")
    })

    it("SET_USER keeps basket and favorites on login and clears them on logout", () => {
        const loggedIn = {
            ...getInitialState(),
            basket: { _id: 1, products: [{ selected_count: 2 }] },
            favorites: [3, 5],
            listProducts: [{ _id: 1 }]
        }

        const asDemo = product(loggedIn, { type: "SET_USER", payload: { _id: 2, login: "demo" } })
        expect(asDemo.user).toEqual({ _id: 2, login: "demo" })
        expect(asDemo.basket).toEqual(loggedIn.basket)
        expect(asDemo.favorites).toEqual([3, 5])

        const loggedOut = product(asDemo, { type: "SET_USER", payload: null })
        expect(loggedOut.user).toBeNull()
        expect(loggedOut.basket).toEqual({})
        expect(loggedOut.favorites).toEqual([])
        expect(loggedOut.listProducts).toEqual([{ _id: 1 }])
        expect(loggedOut).not.toBe(asDemo)
    })

    it("filters and pagination actions update state", () => {
        let state = { ...getInitialState(), page: 3 }

        state = product(state, { type: "SET_LIMIT_PAGE", payload: 8 })
        expect(state.limit_page).toBe(8)

        state = product(state, { type: "SET_SELECTED_CATEGORY", payload: "sport" })
        expect(state.selectedCategory).toBe("sport")
        expect(state.page).toBe(1)

        state = { ...state, page: 3 }
        state = product(state, { type: "SET_QUERY_TEXT", payload: "бутылка" })
        expect(state.query_text).toBe("бутылка")
        expect(state.page).toBe(1)

        state = { ...state, page: 3 }
        state = product(state, { type: "SET_SORT", payload: "rating" })
        expect(state.sort).toBe("rating")
        expect(state.page).toBe(1)

        state = product(state, { type: "SET_COUNT_PRODUCTS", payload: 12 })
        expect(state.count_products).toBe(12)
    })

    it("SET_FILTERS merges partial filter updates and resets page", () => {
        const before = { ...getInitialState(), page: 3, sort: "rating", selectedCategory: "clothes" }

        let state = product(before, { type: "SET_FILTERS", payload: { priceMin: 1000, priceMax: 5000 } })
        expect(state.priceMin).toBe(1000)
        expect(state.priceMax).toBe(5000)
        expect(state.page).toBe(1)
        expect(state.sort).toBe("rating")
        expect(state.selectedCategory).toBe("clothes")

        state = { ...state, page: 4 }
        state = product(state, { type: "SET_FILTERS", payload: { colors: ["чёрный", "белый"] } })
        expect(state.colors).toEqual(["чёрный", "белый"])
        expect(state.priceMin).toBe(1000)
        expect(state.page).toBe(1)

        state = { ...state, page: 2 }
        state = product(state, { type: "SET_FILTERS", payload: { inStock: true, discounted: true, ratingMin: 4 } })
        expect(state.inStock).toBe(true)
        expect(state.discounted).toBe(true)
        expect(state.ratingMin).toBe(4)
        expect(state.page).toBe(1)
    })

    it("SET_FACETS stores facet counts", () => {
        const facets = { categories: [], colors: [], price: { min: 1290, max: 54990 }, stock: {}, discount: {}, rating: {} }
        const state = product(getInitialState(), { type: "SET_FACETS", payload: facets })
        expect(state.facets).toEqual(facets)
    })

    it("RESET_FILTER resets all filters, search and sort but keeps limits, data and facets", () => {
        const facets = { colors: [{ value: "чёрный", count: 6 }] }
        const before = {
            ...getInitialState(),
            selectedCategory: "sport",
            query_text: "бутылка",
            page: 3,
            sort: "price_desc",
            priceMin: 1000,
            priceMax: 5000,
            colors: ["чёрный"],
            inStock: true,
            discounted: true,
            ratingMin: 4,
            limit_page: 8,
            count_products: 12,
            listProducts: [{ _id: 1 }],
            facets
        }
        const state = product(before, { type: "RESET_FILTER" })
        expect(state.selectedCategory).toBe("all")
        expect(state.query_text).toBe("")
        expect(state.page).toBe(1)
        expect(state.sort).toBe("popular")
        expect(state.priceMin).toBe("")
        expect(state.priceMax).toBe("")
        expect(state.colors).toEqual([])
        expect(state.inStock).toBe(false)
        expect(state.discounted).toBe(false)
        expect(state.ratingMin).toBeNull()
        expect(state.limit_page).toBe(8)
        expect(state.count_products).toBe(12)
        expect(state.listProducts).toEqual([{ _id: 1 }])
        expect(state.facets).toEqual(facets)
    })
})
