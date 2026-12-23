import { describe, it, expect } from "vitest"
import { screen, waitFor, fireEvent } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { CatalogFilters } from "./CatalogFilters"
import { createTestStore, renderWithProviders } from "../../test/utils"

const facets = {
    categories: [{ title: "electronics", name: "Электроника", count: 3 }],
    colors: [
        { value: "чёрный", count: 6 },
        { value: "белый", count: 2 }
    ],
    price: { min: 1290, max: 54990 },
    stock: { in_stock: 11, out_of_stock: 1 },
    discount: { with_discount: 10, without_discount: 2 },
    rating: { four_plus: 6, total: 12 }
}

const renderFilters = (overrides = {}) => {
    const store = createTestStore({ facets, ...overrides })
    return { store, ...renderWithProviders(<CatalogFilters />, { store }) }
}

describe("CatalogFilters", () => {
    it("renders facet sections with counts and price range hint", () => {
        const { container } = renderFilters()

        expect(screen.getByRole("heading", { name: "Фильтры" })).toBeInTheDocument()
        expect(screen.getByText(/В каталоге: 1\s290\s₽ — 54\s990\s₽/)).toBeInTheDocument()
        expect(screen.getByRole("checkbox", { name: /чёрный.*6/ })).toBeInTheDocument()
        expect(screen.getByRole("checkbox", { name: /белый.*2/ })).toBeInTheDocument()
        expect(screen.getByRole("checkbox", { name: /Только в наличии.*11/ })).toBeInTheDocument()
        expect(screen.getByRole("checkbox", { name: /Только со скидкой.*10/ })).toBeInTheDocument()
        expect(screen.getByRole("checkbox", { name: /4★ и выше.*6/ })).toBeInTheDocument()
        expect(screen.queryByRole("button", { name: /Показать все цвета/ })).not.toBeInTheDocument()
        expect(screen.queryByRole("button", { name: "Сбросить фильтры" })).not.toBeInTheDocument()
        expect(container.querySelector(".reset-all")).toBeNull()
    })

    it("collapses a long color list and keeps selected hidden colors visible", async () => {
        const user = userEvent.setup()
        const manyColors = [
            { value: "чёрный", count: 18 },
            { value: "белый", count: 8 },
            { value: "серый", count: 5 },
            { value: "зелёный", count: 3 },
            { value: "оливковый", count: 3 },
            { value: "серебристый", count: 3 },
            { value: "фиолетовый", count: 3 },
            { value: "бежевый", count: 2 },
            { value: "коричневый", count: 2 },
            { value: "синий", count: 1 }
        ]
        const { store } = renderFilters({
            facets: { ...facets, colors: manyColors },
            colors: ["синий"]
        })

        expect(screen.getByRole("checkbox", { name: /чёрный/ })).toBeInTheDocument()
        expect(screen.getByRole("checkbox", { name: /оливковый/ })).toBeInTheDocument()
        expect(screen.queryByRole("checkbox", { name: /серебристый/ })).not.toBeInTheDocument()
        expect(screen.getByRole("checkbox", { name: /синий/ })).toBeChecked()

        const expand = screen.getByRole("button", { name: "Показать все цвета (10)" })
        expect(expand).toHaveAttribute("aria-expanded", "false")
        await user.click(expand)

        expect(screen.getByRole("checkbox", { name: /серебристый/ })).toBeInTheDocument()
        expect(screen.getByRole("checkbox", { name: /бежевый/ })).toBeInTheDocument()
        const collapse = screen.getByRole("button", { name: "Свернуть цвета" })
        expect(collapse).toHaveAttribute("aria-expanded", "true")
        await user.click(collapse)

        expect(screen.queryByRole("checkbox", { name: /серебристый/ })).not.toBeInTheDocument()
        expect(screen.getByRole("checkbox", { name: /синий/ })).toBeChecked()
        expect(store.getState().product.colors).toEqual(["синий"])
    })

    it("toggles multiple colors and reflects the store state", async () => {
        const user = userEvent.setup()
        const { store } = renderFilters()

        await user.click(screen.getByRole("checkbox", { name: /чёрный/ }))
        expect(store.getState().product.colors).toEqual(["чёрный"])

        await user.click(screen.getByRole("checkbox", { name: /белый/ }))
        expect(store.getState().product.colors).toEqual(["чёрный", "белый"])
        expect(screen.getByRole("checkbox", { name: /чёрный/ })).toBeChecked()
        expect(screen.getByRole("checkbox", { name: /белый/ })).toBeChecked()

        await user.click(screen.getByRole("checkbox", { name: /чёрный/ }))
        expect(store.getState().product.colors).toEqual(["белый"])
        expect(screen.getByRole("checkbox", { name: /чёрный/ })).not.toBeChecked()
    })

    it("toggles in-stock, discount and rating filters", async () => {
        const user = userEvent.setup()
        const { store } = renderFilters()

        await user.click(screen.getByRole("checkbox", { name: /Только в наличии/ }))
        expect(store.getState().product.inStock).toBe(true)
        expect(store.getState().product.page).toBe(1)

        await user.click(screen.getByRole("checkbox", { name: /Только со скидкой/ }))
        expect(store.getState().product.discounted).toBe(true)

        await user.click(screen.getByRole("checkbox", { name: /4★ и выше/ }))
        expect(store.getState().product.ratingMin).toBe(4)

        await user.click(screen.getByRole("checkbox", { name: /4★ и выше/ }))
        expect(store.getState().product.ratingMin).toBeNull()
    })

    it("updates the price range via dual sliders after a short pause", async () => {
        const { store } = renderFilters()
        const minSlider = screen.getByLabelText("Цена от")
        const maxSlider = screen.getByLabelText("Цена до")

        expect(minSlider).toHaveValue("1290")
        expect(minSlider).toHaveAttribute("min", "1290")
        expect(minSlider).toHaveAttribute("max", "54990")
        expect(maxSlider).toHaveValue("54990")
        expect(screen.queryByRole("button", { name: "Применить" })).not.toBeInTheDocument()

        fireEvent.change(minSlider, { target: { value: "9000" } })
        expect(minSlider).toHaveValue("9000")

        await waitFor(() => expect(store.getState().product.priceMin).toBe(9000), { timeout: 1500 })
        expect(store.getState().product.priceMax).toBe("")
        expect(store.getState().product.page).toBe(1)

        fireEvent.change(maxSlider, { target: { value: "20000" } })
        await waitFor(() => expect(store.getState().product.priceMax).toBe(20000), { timeout: 1500 })
        expect(store.getState().product.priceMin).toBe(9000)
    })

    it("keeps price thumbs from crossing and returns a thumb to the edge as an empty bound", async () => {
        const { store } = renderFilters()
        const minSlider = screen.getByLabelText("Цена от")
        const maxSlider = screen.getByLabelText("Цена до")

        // Тянем верхний ползунок влево до 5 000 — минимум остаётся на нижней границе каталога
        fireEvent.change(maxSlider, { target: { value: "5000" } })
        await waitFor(() => expect(store.getState().product.priceMax).toBe(5000), { timeout: 1500 })
        expect(store.getState().product.priceMin).toBe("")

        // Тянем нижний ползунок вправо до 9 000 — максимум подтягивается за ним
        fireEvent.change(minSlider, { target: { value: "9000" } })
        await waitFor(() => expect(store.getState().product.priceMin).toBe(9000), { timeout: 1500 })
        expect(store.getState().product.priceMax).toBe(9000)

        // Опускаем максимум ниже текущего минимума — оба ползунка становятся на 5 000
        fireEvent.change(maxSlider, { target: { value: "5000" } })
        await waitFor(() => {
            expect(store.getState().product.priceMin).toBe(5000)
            expect(store.getState().product.priceMax).toBe(5000)
        }, { timeout: 1500 })
    })

    it("resets all filters with the reset button", async () => {
        const user = userEvent.setup()
        const { store } = renderFilters({
            selectedCategory: "sport",
            sort: "price_desc",
            page: 2,
            priceMin: 5000,
            priceMax: 20000,
            colors: ["чёрный"],
            inStock: true
        })

        expect(screen.getByLabelText("Цена от")).toHaveValue("5000")
        expect(screen.getByLabelText("Цена до")).toHaveValue("20000")
        expect(screen.getByRole("checkbox", { name: /чёрный/ })).toBeChecked()

        const resetButton = screen.getByRole("button", { name: "Сбросить фильтры" })
        await user.click(resetButton)

        await waitFor(() => expect(store.getState().product.selectedCategory).toBe("all"))
        expect(store.getState().product.sort).toBe("popular")
        expect(store.getState().product.priceMin).toBe("")
        expect(store.getState().product.priceMax).toBe("")
        expect(store.getState().product.colors).toEqual([])
        expect(store.getState().product.inStock).toBe(false)
        expect(store.getState().product.page).toBe(1)
    })

    it("still renders toggles and a price placeholder when facets are not loaded yet", () => {
        renderFilters({ facets: null })

        expect(screen.queryByText("Цвет")).not.toBeInTheDocument()
        expect(screen.queryByText(/В каталоге/)).not.toBeInTheDocument()
        expect(screen.getByText("Загрузка диапазона цен…")).toBeInTheDocument()
        expect(screen.queryByLabelText("Цена от")).not.toBeInTheDocument()
        expect(screen.getByRole("checkbox", { name: "Только в наличии" })).toBeInTheDocument()
        expect(screen.getByRole("checkbox", { name: "Только со скидкой" })).toBeInTheDocument()
        expect(screen.getByRole("checkbox", { name: "4★ и выше" })).toBeInTheDocument()
    })
})
