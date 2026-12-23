import { describe, it, expect, vi, beforeEach } from "vitest"
import { screen, waitFor } from "@testing-library/react"
import { RelatedProducts } from "./RelatedProducts"
import { createTestStore, renderWithProviders } from "../../test/utils"

vi.mock("../../api", async (importOriginal) => {
    const actual = await importOriginal()
    return { ...actual, getRelatedProducts: vi.fn() }
})

import { getRelatedProducts } from "../../api"

const makeProduct = (id, title, overrides = {}) => ({
    _id: id,
    title,
    price: 1000 * id,
    image_url: `/products/${id}.svg`,
    discount: 0,
    rating_average: 4.5,
    rating_count: 2,
    count: 10,
    badges: [],
    category: { _id: 1, title: "electronics", name: "Электроника" },
    ...overrides
})

const renderRelated = (productId = 1) => renderWithProviders(
    <RelatedProducts productId={productId} />,
    { store: createTestStore() }
)

describe("RelatedProducts", () => {
    beforeEach(() => {
        getRelatedProducts.mockReset()
    })

    it("renders similar products and bought together with badges", async () => {
        getRelatedProducts.mockResolvedValue({
            error: null,
            data: {
                similar: [makeProduct(2, "Наушники Aurora Pro"), makeProduct(3, "Умные часы Pulse S2")],
                bought_together: [makeProduct(4, "Кофемашина Brew One", { badges: ["hit"] })]
            },
            status: 200
        })
        renderRelated(1)

        expect(await screen.findByRole("heading", { name: "Похожие товары" })).toBeInTheDocument()
        expect(screen.getByRole("heading", { name: "С этим покупают" })).toBeInTheDocument()
        expect(getRelatedProducts).toHaveBeenCalledWith(1)

        expect(screen.getByRole("heading", { name: "Наушники Aurora Pro" })).toBeInTheDocument()
        expect(screen.getByRole("heading", { name: "Умные часы Pulse S2" })).toBeInTheDocument()
        expect(screen.getByRole("heading", { name: "Кофемашина Brew One" })).toBeInTheDocument()
        expect(screen.getByText("Хит продаж")).toBeInTheDocument()
        expect(screen.getAllByRole("button", { name: "Подробнее" })).toHaveLength(3)
    })

    it("hides 'С этим покупают' when there are no co-purchases yet", async () => {
        getRelatedProducts.mockResolvedValue({
            error: null,
            data: { similar: [makeProduct(2, "Наушники Aurora Pro")], bought_together: [] },
            status: 200
        })
        renderRelated(1)

        expect(await screen.findByRole("heading", { name: "Похожие товары" })).toBeInTheDocument()
        expect(screen.queryByRole("heading", { name: "С этим покупают" })).not.toBeInTheDocument()
        expect(screen.getByRole("heading", { name: "Наушники Aurora Pro" })).toBeInTheDocument()
    })

    it("shows only bought together when similar list is empty", async () => {
        getRelatedProducts.mockResolvedValue({
            error: null,
            data: { similar: [], bought_together: [makeProduct(7, "Кроссовки Urban Run")] },
            status: 200
        })
        renderRelated(12)

        expect(await screen.findByRole("heading", { name: "С этим покупают" })).toBeInTheDocument()
        expect(screen.queryByRole("heading", { name: "Похожие товары" })).not.toBeInTheDocument()
        expect(getRelatedProducts).toHaveBeenCalledWith(12)
    })

    it("renders nothing when both lists are empty or the request fails", async () => {
        getRelatedProducts.mockResolvedValueOnce({ error: null, data: { similar: [], bought_together: [] }, status: 200 })
        const first = renderRelated(1)
        await waitFor(() => expect(getRelatedProducts).toHaveBeenCalledWith(1))
        expect(first.container).toBeEmptyDOMElement()
        first.unmount()

        getRelatedProducts.mockResolvedValueOnce({ error: "Не удалось загрузить", data: null, status: 500 })
        const second = renderRelated(2)
        await waitFor(() => expect(getRelatedProducts).toHaveBeenCalledWith(2))
        expect(second.container).toBeEmptyDOMElement()
    })
})
