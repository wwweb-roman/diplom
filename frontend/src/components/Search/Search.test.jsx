import { describe, it, expect, vi, beforeEach } from "vitest"
import { screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { Routes, Route } from "react-router"
import { Search } from "./Search"
import { createTestStore, renderWithProviders } from "../../test/utils"

vi.mock("../../api", () => ({
    getSearchSuggestions: vi.fn()
}))

import { getSearchSuggestions } from "../../api"

const products = [
    {
        _id: 1,
        title: "Смартфон Nova",
        price: 54990,
        discount: 10,
        image_url: "/products/smartphone-nova.svg",
        category: { title: "electronics", name: "Электроника" }
    },
    {
        _id: 13,
        title: "Смартфон Nova Ultra",
        price: 69990,
        discount: 5,
        image_url: "/products/smartphone-ultra.svg",
        category: { title: "electronics", name: "Электроника" }
    }
]

const categories = [{ _id: 1, title: "electronics", name: "Электроника", products_count: 12 }]

const renderSearch = (overrides = {}) => {
    const store = createTestStore(overrides)
    const view = renderWithProviders(
        <>
            <Search />
            <Routes>
                <Route path="/" element={<div>Страница каталога</div>} />
                <Route path="/product/:id" element={<div>Страница товара</div>} />
            </Routes>
        </>,
        { store }
    )
    return { store, ...view }
}

describe("Search: live suggestions, history and keyboard", () => {
    beforeEach(() => {
        localStorage.clear()
        getSearchSuggestions.mockReset()
        getSearchSuggestions.mockResolvedValue({
            error: null,
            data: { query: "смарт", products, categories },
            status: 200
        })
    })

    it("debounces requests and shows product thumbnails, prices and categories", async () => {
        const user = userEvent.setup()
        const { store } = renderSearch()

        const input = screen.getByRole("combobox", { name: "Поиск товаров" })
        await user.type(input, "смарт")

        // Каталог фильтруется сразу, а подсказки запрашиваются один раз после паузы
        expect(store.getState().product.query_text).toBe("смарт")
        expect(screen.getByRole("listbox", { name: "Подсказки поиска" })).toBeInTheDocument()
        expect(await screen.findByRole("option", { name: /Смартфон Nova Ultra/ }, { timeout: 2000 })).toBeInTheDocument()

        expect(getSearchSuggestions).toHaveBeenCalledTimes(1)
        expect(getSearchSuggestions).toHaveBeenCalledWith("смарт")

        const productOption = screen.getAllByRole("option").find((option) => (
            option.textContent.includes("Смартфон Nova") && !option.textContent.includes("Ultra")
        ))
        expect(productOption).toBeDefined()
        expect(productOption.querySelector("img.suggest-thumb")).toHaveAttribute("src", "/products/smartphone-nova.svg")
        expect(productOption).toHaveTextContent(/49\s491\s₽/)
        expect(productOption).toHaveTextContent("Электроника")

        const categoryOption = screen.getAllByRole("option").find((option) => option.textContent.includes("12 товаров"))
        expect(categoryOption).toBeDefined()
        expect(categoryOption).toHaveTextContent("Электроника")
        expect(screen.getByText("Товары")).toBeInTheDocument()
        expect(screen.getByText("Категории")).toBeInTheDocument()
        expect(input).toHaveAttribute("aria-expanded", "true")
    })

    it("opens a product from suggestions, closes the dropdown and remembers the query", async () => {
        const user = userEvent.setup()
        const { store } = renderSearch()

        const input = screen.getByRole("combobox", { name: "Поиск товаров" })
        await user.type(input, "смарт")
        await user.click(await screen.findByRole("option", { name: /Смартфон Nova Ultra/ }, { timeout: 2000 }))

        expect(await screen.findByText("Страница товара")).toBeInTheDocument()
        expect(screen.queryByRole("listbox")).not.toBeInTheDocument()
        expect(store.getState().product.query_text).toBe("смарт")
        expect(JSON.parse(localStorage.getItem("searchHistory"))).toEqual(["смарт"])
    })

    it("opens a category from suggestions: selects it, clears the query and goes to catalog", async () => {
        const user = userEvent.setup()
        const { store } = renderSearch({ selectedCategory: "all", query_text: "смарт" })
        getSearchSuggestions.mockResolvedValue({
            error: null,
            data: { query: "смарт", products: [], categories },
            status: 200
        })

        await user.click(screen.getByRole("combobox", { name: "Поиск товаров" }))
        await user.click(await screen.findByRole("option", { name: /Электроника/ }, { timeout: 2000 }))

        expect(store.getState().product.selectedCategory).toBe("electronics")
        expect(store.getState().product.query_text).toBe("")
        expect(screen.queryByRole("listbox")).not.toBeInTheDocument()
        expect(JSON.parse(localStorage.getItem("searchHistory"))).toEqual(["смарт"])
    })

    it("shows search history on focus with an empty query and reuses a history term", async () => {
        const user = userEvent.setup()
        localStorage.setItem("searchHistory", JSON.stringify(["наушники", "бумага"]))
        const { store } = renderSearch()

        await user.click(screen.getByRole("combobox", { name: "Поиск товаров" }))

        const listbox = screen.getByRole("listbox", { name: "Подсказки поиска" })
        expect(within(listbox).getByText("История поиска")).toBeInTheDocument()
        expect(within(listbox).getByRole("option", { name: "наушники" })).toBeInTheDocument()
        expect(within(listbox).getByRole("option", { name: "бумага" })).toBeInTheDocument()
        expect(getSearchSuggestions).not.toHaveBeenCalled()

        await user.click(within(listbox).getByRole("option", { name: "бумага" }))

        expect(store.getState().product.query_text).toBe("бумага")
        expect(JSON.parse(localStorage.getItem("searchHistory"))).toEqual(["бумага", "наушники"])
        expect(screen.queryByRole("listbox")).not.toBeInTheDocument()
    })

    it("clears the search history", async () => {
        const user = userEvent.setup()
        localStorage.setItem("searchHistory", JSON.stringify(["наушники", "бумага"]))
        renderSearch()

        await user.click(screen.getByRole("combobox", { name: "Поиск товаров" }))
        await user.click(screen.getByRole("button", { name: "Очистить" }))

        expect(screen.queryByRole("listbox")).not.toBeInTheDocument()
        expect(JSON.parse(localStorage.getItem("searchHistory"))).toEqual([])
    })

    it("supports ArrowDown/Enter selection and Escape to close", async () => {
        const user = userEvent.setup()
        localStorage.setItem("searchHistory", JSON.stringify(["наушники", "бумага"]))
        const { store } = renderSearch()

        const input = screen.getByRole("combobox", { name: "Поиск товаров" })
        await user.click(input)
        await user.keyboard("{ArrowDown}{ArrowDown}{ArrowUp}{Enter}")

        expect(store.getState().product.query_text).toBe("наушники")
        expect(screen.queryByRole("listbox")).not.toBeInTheDocument()

        await user.clear(input)
        await user.click(input)
        await user.keyboard("{Escape}")
        expect(screen.queryByRole("listbox")).not.toBeInTheDocument()
    })

    it("navigates product suggestions with the keyboard", async () => {
        const user = userEvent.setup()
        const { store } = renderSearch()

        const input = screen.getByRole("combobox", { name: "Поиск товаров" })
        await user.type(input, "смарт")
        await screen.findByRole("option", { name: /Смартфон Nova Ultra/ }, { timeout: 2000 })

        await user.keyboard("{ArrowDown}{ArrowDown}{Enter}")

        expect(await screen.findByText("Страница товара")).toBeInTheDocument()
        expect(store.getState().product.query_text).toBe("смарт")
        expect(JSON.parse(localStorage.getItem("searchHistory"))).toEqual(["смарт"])
    })

    it("shows an empty state when nothing matches and remembers the query on Enter", async () => {
        const user = userEvent.setup()
        getSearchSuggestions.mockResolvedValue({
            error: null,
            data: { query: "квадро", products: [], categories: [] },
            status: 200
        })
        renderSearch()

        const input = screen.getByRole("combobox", { name: "Поиск товаров" })
        await user.type(input, "квадро")

        expect(await screen.findByText(/Ничего не нашлось/, {}, { timeout: 2000 })).toBeInTheDocument()
        expect(screen.queryByRole("option")).not.toBeInTheDocument()

        await user.keyboard("{Enter}")
        expect(screen.queryByRole("listbox")).not.toBeInTheDocument()
        expect(JSON.parse(localStorage.getItem("searchHistory"))).toEqual(["квадро"])
    })

    it("does not request suggestions for a single character", async () => {
        const user = userEvent.setup()
        renderSearch()

        await user.type(screen.getByRole("combobox", { name: "Поиск товаров" }), "с")
        await new Promise((resolve) => setTimeout(resolve, 350))

        expect(getSearchSuggestions).not.toHaveBeenCalled()
        expect(screen.queryByRole("listbox")).not.toBeInTheDocument()
    })
})
