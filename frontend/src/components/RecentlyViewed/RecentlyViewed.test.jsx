import { describe, it, expect, beforeEach } from "vitest"
import { act, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { RecentlyViewed } from "./RecentlyViewed"
import { createTestStore, renderWithProviders } from "../../test/utils"
import { RECENTLY_VIEWED_KEY, readRecentlyViewed, saveRecentlyViewedProduct } from "../../utils"

const makeProduct = (id) => ({
    _id: id,
    title: `Товар ${id}`,
    price: 1000 * id,
    image_url: `/products/${id}.svg`,
    count: 5,
    discount: 0,
    rating_average: 4,
    rating_count: 1,
    badges: [],
    category: { _id: 1, title: "electronics", name: "Электроника" }
})

const seedViewed = (...ids) => {
    ids.forEach((id) => saveRecentlyViewedProduct(makeProduct(id)))
}

const renderRecentlyViewed = (props = {}) => renderWithProviders(
    <RecentlyViewed {...props} />,
    { store: createTestStore() }
)

describe("RecentlyViewed", () => {
    beforeEach(() => {
        localStorage.clear()
    })

    it("renders nothing when there is no viewing history", () => {
        const { container } = renderRecentlyViewed()
        expect(container).toBeEmptyDOMElement()
    })

    it("shows the latest four viewed products with a heading", () => {
        seedViewed(1, 2, 3, 4, 5)
        const { container } = renderRecentlyViewed()

        expect(screen.getByRole("heading", { name: "Вы смотрели" })).toBeInTheDocument()
        expect(screen.getByRole("heading", { name: "Товар 5" })).toBeInTheDocument()
        expect(screen.getByRole("heading", { name: "Товар 4" })).toBeInTheDocument()
        expect(screen.getByRole("heading", { name: "Товар 3" })).toBeInTheDocument()
        expect(screen.getByRole("heading", { name: "Товар 2" })).toBeInTheDocument()
        expect(screen.queryByRole("heading", { name: "Товар 1" })).not.toBeInTheDocument()
        expect(container.querySelectorAll(".recent-grid article")).toHaveLength(4)
    })

    it("excludes the current product and respects the limit", () => {
        seedViewed(1, 2, 3)
        renderRecentlyViewed({ excludeId: 3, limit: 2 })

        expect(screen.queryByRole("heading", { name: "Товар 3" })).not.toBeInTheDocument()
        expect(screen.getByRole("heading", { name: "Товар 2" })).toBeInTheDocument()
        expect(screen.getByRole("heading", { name: "Товар 1" })).toBeInTheDocument()
    })

    it("hides itself when only the current product was viewed", () => {
        seedViewed(7)
        const { container } = renderRecentlyViewed({ excludeId: 7 })
        expect(container).toBeEmptyDOMElement()
    })

    it("updates live when a product is viewed and clears history on button click", async () => {
        const user = userEvent.setup()
        seedViewed(1)
        renderRecentlyViewed()
        expect(screen.getByRole("heading", { name: "Товар 1" })).toBeInTheDocument()

        act(() => {
            saveRecentlyViewedProduct(makeProduct(8))
        })
        expect(screen.getByRole("heading", { name: "Товар 8" })).toBeInTheDocument()

        await user.click(screen.getByRole("button", { name: "Очистить историю" }))

        expect(screen.queryByRole("heading", { name: "Вы смотрели" })).not.toBeInTheDocument()
        expect(readRecentlyViewed()).toEqual([])
        expect(localStorage.getItem(RECENTLY_VIEWED_KEY)).toBeNull()
    })
})
