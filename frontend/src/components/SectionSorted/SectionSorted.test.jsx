import { describe, it, expect } from "vitest"
import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { SectionSorted } from "./SectionSorted"
import { createTestStore, renderWithProviders } from "../../test/utils"

describe("SectionSorted", () => {
    it("renders all sort options and selects the store value", () => {
        const store = createTestStore({ sort: "rating" })
        renderWithProviders(<SectionSorted />, { store })

        const select = screen.getByLabelText("Сортировка")
        expect(select).toHaveValue("rating")
        expect(Array.from(select.options).map((option) => option.textContent)).toEqual([
            "Популярные",
            "По рейтингу",
            "Новинки",
            "Сначала дешёвые",
            "Сначала дорогие",
            "По размеру скидки"
        ])
    })

    it("updates sort in the store and resets the page", async () => {
        const user = userEvent.setup()
        const store = createTestStore({ sort: "popular", page: 3 })
        renderWithProviders(<SectionSorted />, { store })

        await user.selectOptions(screen.getByLabelText("Сортировка"), "price_asc")

        expect(store.getState().product.sort).toBe("price_asc")
        expect(store.getState().product.page).toBe(1)
        expect(screen.getByLabelText("Сортировка")).toHaveValue("price_asc")
    })
})
