import { describe, it, expect } from "vitest"
import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { CatalogActiveFilters } from "./CatalogActiveFilters"
import { createTestStore, renderWithProviders } from "../../test/utils"

const categories = [
    { _id: 1, title: "electronics", name: "Электроника" },
    { _id: 2, title: "home", name: "Дом и кухня" }
]

const renderActiveFilters = (overrides = {}) => {
    const store = createTestStore({ listCategories: categories, ...overrides })
    return { store, ...renderWithProviders(<CatalogActiveFilters />, { store }) }
}

describe("CatalogActiveFilters", () => {
    it("renders nothing when no filters are active", () => {
        const { container } = renderActiveFilters()
        expect(container).toBeEmptyDOMElement()
    })

    it("shows a chip for every active filter", () => {
        renderActiveFilters({
            selectedCategory: "electronics",
            query_text: "смартфон",
            priceMin: 5000,
            priceMax: 20000,
            colors: ["чёрный"],
            inStock: true,
            discounted: true,
            ratingMin: 4
        })

        expect(screen.getByText("Категория: Электроника")).toBeInTheDocument()
        expect(screen.getByText("Поиск: «смартфон»")).toBeInTheDocument()
        expect(screen.getByText("Цвет: чёрный")).toBeInTheDocument()
        expect(screen.getByText(/Цена: от 5\s000\s₽ до 20\s000\s₽/)).toBeInTheDocument()
        expect(screen.getByText("В наличии")).toBeInTheDocument()
        expect(screen.getByText("Со скидкой")).toBeInTheDocument()
        expect(screen.getByText("Рейтинг 4★ и выше")).toBeInTheDocument()
        expect(screen.getByRole("button", { name: "Сбросить всё" })).toBeInTheDocument()
    })

    it("removes individual filters via chip buttons", async () => {
        const user = userEvent.setup()
        const { store } = renderActiveFilters({
            selectedCategory: "electronics",
            query_text: "смартфон",
            priceMin: 5000,
            priceMax: 20000,
            colors: ["чёрный", "белый"],
            inStock: true,
            discounted: true,
            ratingMin: 4
        })

        await user.click(screen.getByRole("button", { name: "Убрать фильтр: Категория: Электроника" }))
        expect(store.getState().product.selectedCategory).toBe("all")

        await user.click(screen.getByRole("button", { name: "Убрать фильтр: Поиск: «смартфон»" }))
        expect(store.getState().product.query_text).toBe("")

        await user.click(screen.getByRole("button", { name: "Убрать фильтр: Цвет: чёрный" }))
        expect(store.getState().product.colors).toEqual(["белый"])

        await user.click(screen.getByRole("button", { name: /Убрать фильтр: Цена: от 5\s000\s₽ до 20\s000\s₽/ }))
        expect(store.getState().product.priceMin).toBe("")
        expect(store.getState().product.priceMax).toBe("")

        await user.click(screen.getByRole("button", { name: "Убрать фильтр: В наличии" }))
        expect(store.getState().product.inStock).toBe(false)

        await user.click(screen.getByRole("button", { name: "Убрать фильтр: Со скидкой" }))
        expect(store.getState().product.discounted).toBe(false)

        await user.click(screen.getByRole("button", { name: "Убрать фильтр: Рейтинг 4★ и выше" }))
        expect(store.getState().product.ratingMin).toBeNull()
    })

    it("resets all filters with the clear-all button", async () => {
        const user = userEvent.setup()
        const { store } = renderActiveFilters({
            selectedCategory: "electronics",
            sort: "price_desc",
            colors: ["чёрный"],
            discounted: true,
            page: 3
        })

        await user.click(screen.getByRole("button", { name: "Сбросить всё" }))

        expect(store.getState().product.selectedCategory).toBe("all")
        expect(store.getState().product.sort).toBe("popular")
        expect(store.getState().product.colors).toEqual([])
        expect(store.getState().product.discounted).toBe(false)
        expect(store.getState().product.page).toBe(1)
    })
})
