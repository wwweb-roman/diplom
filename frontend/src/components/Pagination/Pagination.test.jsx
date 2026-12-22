import { describe, it, expect } from "vitest"
import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { Pagination } from "./Pagination"
import { createTestStore, renderWithProviders } from "../../test/utils"

describe("Pagination", () => {
    it("renders nothing when there is only one page or no products", () => {
        const store = createTestStore({ count_products: 4, limit_page: 4 })
        const { container, unmount } = renderWithProviders(<Pagination />, { store })
        expect(container).toBeEmptyDOMElement()
        unmount()

        const emptyStore = createTestStore({ count_products: 0, limit_page: 4 })
        const empty = renderWithProviders(<Pagination />, { store: emptyStore })
        expect(empty.container).toBeEmptyDOMElement()
    })

    it("renders page buttons and marks the current page", () => {
        const store = createTestStore({ count_products: 12, limit_page: 4, page: 1 })
        renderWithProviders(<Pagination />, { store })

        const nav = screen.getByRole("navigation", { name: "Страницы каталога" })
        expect(nav).toBeInTheDocument()
        const buttons = screen.getAllByRole("button", { name: /Страница/ })
        expect(buttons.map((button) => button.textContent)).toEqual(["1", "2", "3"])
        expect(screen.getByRole("button", { name: "Страница 1" })).toHaveAttribute("aria-current", "page")
        expect(screen.getByRole("button", { name: "Страница 2" })).not.toHaveAttribute("aria-current")
    })

    it("dispatches the selected page to the store", async () => {
        const user = userEvent.setup()
        const store = createTestStore({ count_products: 12, limit_page: 4, page: 1 })
        renderWithProviders(<Pagination />, { store })

        await user.click(screen.getByRole("button", { name: "Страница 3" }))

        expect(store.getState().product.page).toBe(3)
        expect(screen.getByRole("button", { name: "Страница 3" })).toHaveAttribute("aria-current", "page")
        expect(screen.getByRole("button", { name: "Страница 1" })).not.toHaveAttribute("aria-current")
    })
})
