import { describe, it, expect, vi, beforeEach } from "vitest"
import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { CollectionsShowcase } from "./CollectionsShowcase"
import { createTestStore, renderWithProviders } from "../../test/utils"

vi.mock("../../api", () => ({
    getCollections: vi.fn()
}))

import { getCollections } from "../../api"

const collections = [
    {
        _id: 1,
        title: "Хиты продаж",
        subtitle: "То, что покупают чаще всего",
        badge_text: "Выбор покупателей",
        rule: "hit",
        filter_value: null,
        products_count: 48,
        preview_products: [
            { _id: 12, title: "Бутылка", image_url: "/products/bottle-aqua.svg" },
            { _id: 7, title: "Кроссовки", image_url: "/products/sneakers-urban.svg" },
            { _id: 1, title: "Смартфон Nova", image_url: "/products/smartphone-nova.svg" }
        ]
    },
    {
        _id: 2,
        title: "Новинки",
        subtitle: "Свежие поступления",
        badge_text: "Только что привезли",
        rule: "new",
        filter_value: null,
        products_count: 48,
        preview_products: [{ _id: 48, title: "Массажный мяч", image_url: "/products/massage-ball.svg" }]
    },
    {
        _id: 3,
        title: "Скидки недели",
        subtitle: "Лучшие предложения",
        badge_text: "Выгодно",
        rule: "discounted",
        filter_value: null,
        products_count: 34,
        preview_products: []
    },
    {
        _id: 4,
        title: "Товары до 2 000 ₽",
        subtitle: "Приятные покупки",
        badge_text: "Бюджетно",
        rule: "price_max",
        filter_value: 2000,
        products_count: 7,
        preview_products: []
    }
]

const renderShowcase = (storeOverrides = {}) => {
    const store = createTestStore(storeOverrides)
    return { store, ...renderWithProviders(<CollectionsShowcase />, { store }) }
}

describe("CollectionsShowcase", () => {
    beforeEach(() => {
        getCollections.mockReset()
        getCollections.mockResolvedValue({ error: null, data: collections, status: 200 })
    })

    it("renders four banners with badges, counts, previews and product titles", async () => {
        renderShowcase()

        expect(await screen.findByRole("heading", { name: "Подборки" })).toBeInTheDocument()
        expect(getCollections).toHaveBeenCalledTimes(1)
        expect(screen.getByText("Готовые идеи для покупок")).toBeInTheDocument()

        const hits = screen.getByRole("button", { name: "Подборка: Хиты продаж" })
        expect(hits).toHaveTextContent("Выбор покупателей")
        expect(hits).toHaveTextContent("48 товаров")
        expect(hits).toHaveTextContent("То, что покупают чаще всего")
        expect(hits.querySelectorAll(".collection-previews img")).toHaveLength(3)
        expect(hits.querySelector("img")).toHaveAttribute("src", "/products/bottle-aqua.svg")
        expect(hits).toHaveClass("theme-hit")

        expect(screen.getByRole("button", { name: "Подборка: Скидки недели" })).toHaveTextContent("34 товара")
        expect(screen.getByRole("button", { name: "Подборка: Товары до 2 000 ₽" })).toHaveTextContent("7 товаров")
        expect(screen.getByRole("button", { name: "Подборка: Новинки" })).toHaveClass("theme-new")
    })

    it("applies hits: resets filters and sorts by popularity", async () => {
        const user = userEvent.setup()
        const { store } = renderShowcase({
            selectedCategory: "home",
            query_text: "лампа",
            sort: "price_desc",
            priceMin: 100,
            priceMax: 500,
            discounted: true,
            colors: ["чёрный"],
            inStock: true,
            ratingMin: 4
        })

        await user.click(await screen.findByRole("button", { name: "Подборка: Хиты продаж" }))

        const state = store.getState().product
        expect(state.selectedCategory).toBe("all")
        expect(state.query_text).toBe("")
        expect(state.sort).toBe("popular")
        expect(state.priceMin).toBe("")
        expect(state.priceMax).toBe("")
        expect(state.discounted).toBe(false)
        expect(state.colors).toEqual([])
        expect(state.inStock).toBe(false)
        expect(state.ratingMin).toBeNull()
        expect(state.page).toBe(1)
    })

    it("applies new arrivals and weekly discounts", async () => {
        const user = userEvent.setup()
        const { store } = renderShowcase()

        await user.click(await screen.findByRole("button", { name: "Подборка: Новинки" }))
        expect(store.getState().product.sort).toBe("new")
        expect(store.getState().product.discounted).toBe(false)

        await user.click(screen.getByRole("button", { name: "Подборка: Скидки недели" }))
        expect(store.getState().product.discounted).toBe(true)
        expect(store.getState().product.sort).toBe("discount")
        expect(store.getState().product.priceMax).toBe("")
        expect(store.getState().product.page).toBe(1)
    })

    it("applies the price limit and sorts cheap products first", async () => {
        const user = userEvent.setup()
        const { store } = renderShowcase({ sort: "popular", discounted: true })

        await user.click(await screen.findByRole("button", { name: "Подборка: Товары до 2 000 ₽" }))

        await waitFor(() => expect(store.getState().product.priceMax).toBe(2000))
        expect(store.getState().product.priceMin).toBe("")
        expect(store.getState().product.discounted).toBe(false)
        expect(store.getState().product.sort).toBe("price_asc")
        expect(store.getState().product.page).toBe(1)
    })

    it("renders nothing when there are no active collections or the request fails", async () => {
        getCollections.mockResolvedValueOnce({ error: null, data: [], status: 200 })
        const first = renderShowcase()
        await waitFor(() => expect(getCollections).toHaveBeenCalledTimes(1))
        expect(first.container).toBeEmptyDOMElement()
        first.unmount()

        getCollections.mockResolvedValueOnce({ error: "Ошибка", data: null, status: 500 })
        const second = renderShowcase()
        await waitFor(() => expect(getCollections).toHaveBeenCalledTimes(2))
        expect(second.container).toBeEmptyDOMElement()
    })
})
