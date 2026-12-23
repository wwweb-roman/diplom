import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import { act, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useLocation } from "react-router"
import { Products } from "./Products"
import { createTestStore, renderWithProviders } from "../../test/utils"

vi.mock("../../api", async (importOriginal) => {
    const actual = await importOriginal()
    return {
        ...actual,
        getProducts: vi.fn(),
        getProductFacets: vi.fn(),
        getCategories: vi.fn(),
        getCollections: vi.fn(),
        postFavorite: vi.fn(),
        deleteFavorite: vi.fn()
    }
})

import { getProducts, getProductFacets, getCategories, getCollections } from "../../api"

const TOTAL = 45
const BATCH = 30

const makeProduct = (id) => ({
    _id: id,
    title: `Товар ${id}`,
    price: 1000 + id,
    image_url: `/products/${id}.svg`,
    count: 10,
    discount: 0,
    description: "Описание",
    specs: [],
    rating_average: 0,
    rating_count: 0,
    badges: [],
    category: { _id: 1, title: "electronics", name: "Электроника" }
})

const allProducts = Array.from({ length: TOTAL }, (_, index) => makeProduct(index + 1))

const pageItems = (page, size = BATCH) => allProducts.slice((page - 1) * size, page * size)

const facets = {
    categories: [{ title: "electronics", name: "Электроника", count: TOTAL }],
    colors: [],
    price: { min: 1001, max: 1045 },
    stock: { in_stock: TOTAL, out_of_stock: 0 },
    discount: { with_discount: 0, without_discount: TOTAL },
    rating: { four_plus: 0, total: TOTAL }
}

let observerCallbacks = []

class MockIntersectionObserver {
    constructor(callback) {
        this.callback = callback
        observerCallbacks.push(callback)
    }
    observe() {}
    unobserve() {}
    disconnect() {}
}

const triggerIntersection = () => {
    const callback = observerCallbacks[observerCallbacks.length - 1]
    act(() => {
        callback([{ isIntersecting: true }])
    })
}

const LocationProbe = () => {
    const location = useLocation()
    return <div data-testid="location">{location.pathname}{location.search}</div>
}

const renderProducts = (route = "/") => {
    const store = createTestStore()
    return {
        store,
        ...renderWithProviders(
            <>
                <Products />
                <LocationProbe />
            </>,
            { store, route }
        )
    }
}

const cardsCount = (container) => container.querySelectorAll(".block-products article").length

describe("Products page: infinite scroll", () => {
    beforeEach(() => {
        observerCallbacks = []
        vi.stubGlobal("IntersectionObserver", MockIntersectionObserver)

        getProducts.mockReset()
        getProductFacets.mockReset()
        getCategories.mockReset()
        getCollections.mockReset()

        getCollections.mockResolvedValue({ error: null, data: [], status: 200 })
        getProducts.mockImplementation(async (filters = {}) => {
            const page = filters.page || 1
            return { error: null, data: { items: pageItems(page, filters.limit_page), total: TOTAL }, status: 200 }
        })
        getProductFacets.mockResolvedValue({ error: null, data: facets, status: 200 })
        getCategories.mockResolvedValue({ error: null, data: [], status: 200 })
    })

    afterEach(() => {
        vi.unstubAllGlobals()
    })

    it("loads the first 30 products and shows the progress counter", async () => {
        const { store, container } = renderProducts()

        expect(await screen.findByText("Показано 30 из 45")).toBeInTheDocument()
        expect(screen.getByText("45 товаров")).toBeInTheDocument()
        expect(cardsCount(container)).toBe(30)
        expect(screen.getByRole("button", { name: "Показать ещё" })).toBeEnabled()

        expect(getProducts).toHaveBeenCalledTimes(1)
        expect(getProducts).toHaveBeenCalledWith(expect.objectContaining({
            limit_page: 30,
            page: 1,
            sort: "popular"
        }))
        expect(store.getState().product.listProducts).toHaveLength(30)
        expect(store.getState().product.count_products).toBe(45)
        expect(store.getState().product.page).toBe(1)
    })

    it("automatically loads the next batch when the bottom sentinel becomes visible", async () => {
        const { store, container } = renderProducts()
        await screen.findByText("Показано 30 из 45")

        triggerIntersection()

        expect(await screen.findByText("Показано 45 из 45")).toBeInTheDocument()
        expect(cardsCount(container)).toBe(45)
        expect(getProducts).toHaveBeenCalledTimes(2)
        expect(getProducts).toHaveBeenLastCalledWith(expect.objectContaining({ limit_page: 30, page: 2 }))
        expect(store.getState().product.page).toBe(2)
        expect(screen.queryByRole("button", { name: "Показать ещё" })).not.toBeInTheDocument()
    })

    it("loads the next batch on the 'Показать ещё' button click", async () => {
        const user = userEvent.setup()
        const { container } = renderProducts()
        await screen.findByText("Показано 30 из 45")

        await user.click(screen.getByRole("button", { name: "Показать ещё" }))

        expect(await screen.findByText("Показано 45 из 45")).toBeInTheDocument()
        expect(cardsCount(container)).toBe(45)
        expect(getProducts).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 }))
    })

    it("resets the feed to the first page when sorting or filters change", async () => {
        const user = userEvent.setup()
        const { store, container } = renderProducts()
        await screen.findByText("Показано 30 из 45")

        await user.click(screen.getByRole("button", { name: "Показать ещё" }))
        await screen.findByText("Показано 45 из 45")
        expect(store.getState().product.page).toBe(2)

        await user.selectOptions(screen.getByLabelText("Сортировка"), "price_desc")

        await waitFor(() => expect(getProducts).toHaveBeenLastCalledWith(expect.objectContaining({
            page: 1,
            sort: "price_desc",
            limit_page: 30
        })))
        expect(await screen.findByText("Показано 30 из 45")).toBeInTheDocument()
        expect(cardsCount(container)).toBe(30)
        expect(store.getState().product.page).toBe(1)
        expect(store.getState().product.sort).toBe("price_desc")
    })

    it("shows an error with retry when loading more fails", async () => {
        const user = userEvent.setup()
        let page2Attempts = 0
        getProducts.mockImplementation(async (filters = {}) => {
            const page = filters.page || 1
            if (page === 2) {
                page2Attempts += 1
                if (page2Attempts === 1) {
                    return { error: "Сервер временно недоступен", data: null, status: 500 }
                }
            }
            return { error: null, data: { items: pageItems(page, filters.limit_page), total: TOTAL }, status: 200 }
        })

        const { container } = renderProducts()
        await screen.findByText("Показано 30 из 45")

        await user.click(screen.getByRole("button", { name: "Показать ещё" }))

        expect(await screen.findByRole("alert")).toHaveTextContent("Сервер временно недоступен")
        expect(cardsCount(container)).toBe(30)
        expect(screen.getByRole("button", { name: "Повторить" })).toBeInTheDocument()

        await user.click(screen.getByRole("button", { name: "Повторить" }))

        expect(await screen.findByText("Показано 45 из 45")).toBeInTheDocument()
        expect(cardsCount(container)).toBe(45)
        expect(screen.queryByRole("alert")).not.toBeInTheDocument()
    })

    it("restores filters, search and sort from a shared URL on first load", async () => {
        const params = new URLSearchParams({
            category: "home",
            q: "лампа",
            sort: "price_desc",
            price_min: "1010",
            price_max: "1030",
            color: "чёрный,белый",
            in_stock: "1",
            discounted: "1",
            rating_min: "4"
        })
        const { store } = renderProducts(`/?${params.toString()}`)

        await waitFor(() => expect(getProducts).toHaveBeenCalledWith(expect.objectContaining({
            selected_category: "home",
            query_text: "лампа",
            sort: "price_desc",
            price_min: 1010,
            price_max: 1030,
            color: ["чёрный", "белый"],
            in_stock: true,
            discounted: true,
            rating_min: 4,
            page: 1,
            limit_page: 30
        })))

        const state = store.getState().product
        expect(state.selectedCategory).toBe("home")
        expect(state.query_text).toBe("лампа")
        expect(state.sort).toBe("price_desc")
        expect(state.priceMin).toBe(1010)
        expect(state.priceMax).toBe(1030)
        expect(state.colors).toEqual(["чёрный", "белый"])
        expect(state.inStock).toBe(true)
        expect(state.discounted).toBe(true)
        expect(state.ratingMin).toBe(4)
        expect(getProducts).toHaveBeenCalledTimes(1)

        // URL после нормализации содержит те же параметры
        const location = screen.getByTestId("location").textContent
        const locationParams = new URLSearchParams(location.split("?")[1] || "")
        expect(locationParams.get("category")).toBe("home")
        expect(locationParams.get("q")).toBe("лампа")
        expect(locationParams.get("color")).toBe("чёрный,белый")
        expect(locationParams.get("discounted")).toBe("1")
    })

    it("toggles the mobile filters panel and shows the number of active filters", async () => {
        const user = userEvent.setup()
        const { container } = renderProducts()
        await screen.findByText("Показано 30 из 45")

        const toggle = container.querySelector(".filters-toggle")
        expect(toggle).toHaveAttribute("aria-expanded", "false")
        expect(toggle).toHaveTextContent("Фильтры")
        expect(toggle).toHaveTextContent("Показать")
        expect(container.querySelector(".filters-wrap")).not.toHaveClass("open")

        await user.click(toggle)
        expect(toggle).toHaveAttribute("aria-expanded", "true")
        expect(toggle).toHaveTextContent("Скрыть")
        expect(container.querySelector(".filters-wrap")).toHaveClass("open")

        await user.click(screen.getByRole("checkbox", { name: /Только со скидкой/ }))
        await waitFor(() => expect(container.querySelector(".filters-count")).toHaveTextContent("1"))
        expect(toggle).toHaveTextContent("1")

        await user.click(toggle)
        expect(toggle).toHaveAttribute("aria-expanded", "false")
        expect(container.querySelector(".filters-wrap")).not.toHaveClass("open")
    })

    it("writes changed filters and sort into the URL and clears them on reset", async () => {
        const user = userEvent.setup()
        const { store } = renderProducts()
        await screen.findByText("Показано 30 из 45")
        expect(screen.getByTestId("location").textContent).toBe("/")

        await user.click(screen.getByRole("checkbox", { name: /Только со скидкой/ }))
        await waitFor(() => expect(screen.getByTestId("location").textContent).toBe("/?discounted=1"))

        await user.selectOptions(screen.getByLabelText("Сортировка"), "price_desc")
        await waitFor(() => expect(screen.getByTestId("location").textContent).toBe("/?sort=price_desc&discounted=1"))

        await user.click(screen.getByRole("button", { name: "Сбросить всё" }))
        await waitFor(() => expect(screen.getByTestId("location").textContent).toBe("/"))
        expect(store.getState().product.discounted).toBe(false)
        expect(store.getState().product.sort).toBe("popular")
    })
})
