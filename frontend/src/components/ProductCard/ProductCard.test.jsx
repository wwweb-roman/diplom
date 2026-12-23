import { describe, it, expect, vi, beforeEach } from "vitest"
import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { Routes, Route } from "react-router"
import { ProductCard } from "./ProductCard"
import { createTestStore, renderWithProviders } from "../../test/utils"

vi.mock("../../api", () => ({
    postFavorite: vi.fn(),
    deleteFavorite: vi.fn(),
    postProductOnBasket: vi.fn()
}))

import { postFavorite, deleteFavorite, postProductOnBasket } from "../../api"

const product = {
    _id: 1,
    title: "Смартфон Nova",
    price: 54990,
    image_url: "/products/smartphone-nova.svg",
    discount: 10,
    rating_average: 4.5,
    rating_count: 2,
    count: 24,
    badges: ["hit", "new"]
}

const demoUser = { _id: 2, name: "Демо", role: 2 }

const basketWithPhone = {
    _id: 1,
    user: 2,
    products: [
        { _id: 10, selected_count: 1, product: { _id: 1, title: "Смартфон Nova", price: 54990, discount: 10, count: 24 } }
    ]
}

const renderCard = (store = createTestStore(), productData = product) => renderWithProviders(
    <>
        <ProductCard product={productData} />
        <Routes>
            <Route path="/login" element={<div>Страница входа</div>} />
            <Route path="/basket" element={<div>Корзина товаров</div>} />
            <Route path="/product/:id" element={<div>Страница товара</div>} />
            <Route path="/errors" element={<div>Страница ошибки</div>} />
        </Routes>
    </>,
    { store }
)

describe("ProductCard", () => {
    beforeEach(() => {
        postFavorite.mockReset()
        deleteFavorite.mockReset()
        postProductOnBasket.mockReset()
    })

    it("shows product badges, discount, price and action buttons", () => {
        const { container } = renderCard()

        expect(screen.getByRole("heading", { name: "Смартфон Nova" })).toBeInTheDocument()
        expect(screen.getByText("Хит продаж")).toBeInTheDocument()
        expect(screen.getByText("Новинка")).toBeInTheDocument()
        expect(screen.getByText("−10%")).toBeInTheDocument()
        expect(container.querySelector(".price").textContent).toMatch(/49\s491\s₽/)
        expect(screen.getByRole("button", { name: "В корзину" })).toBeInTheDocument()
        expect(screen.getByRole("button", { name: "Подробнее" })).toBeInTheDocument()
        expect(screen.getByRole("button", { name: "Открыть карточку товара «Смартфон Nova»" })).toBeInTheDocument()
        expect(screen.getByRole("button", { name: "Добавить «Смартфон Nova» в избранное" })).toBeInTheDocument()
        expect(container.querySelectorAll(".media-badges .badge")).toHaveLength(2)
    })

    it("shows only the discount tag when there are no badges", () => {
        renderCard(createTestStore(), { ...product, badges: [] })

        expect(screen.queryByText("Хит продаж")).not.toBeInTheDocument()
        expect(screen.queryByText("Новинка")).not.toBeInTheDocument()
        expect(screen.getByText("−10%")).toBeInTheDocument()
    })

    it("handles products without a badges field (e.g. favorites)", () => {
        const withoutBadges = { ...product, discount: 0 }
        delete withoutBadges.badges
        const { container } = renderCard(createTestStore(), withoutBadges)

        expect(screen.getByRole("heading", { name: "Смартфон Nova" })).toBeInTheDocument()
        expect(container.querySelectorAll(".badge")).toHaveLength(0)
        expect(screen.queryByText(/−\d+%/)).not.toBeInTheDocument()
    })

    it("opens the product page from the image and the details button", async () => {
        const user = userEvent.setup()
        const { unmount } = renderCard()

        await user.click(screen.getByRole("button", { name: "Открыть карточку товара «Смартфон Nova»" }))
        expect(await screen.findByText("Страница товара")).toBeInTheDocument()
        unmount()

        renderCard()
        await user.click(screen.getByRole("button", { name: "Подробнее" }))
        expect(await screen.findByText("Страница товара")).toBeInTheDocument()
    })

    it("sends a guest to the login page when adding to the basket", async () => {
        const user = userEvent.setup()
        const store = createTestStore()
        renderCard(store)

        await user.click(screen.getByRole("button", { name: "В корзину" }))

        expect(await screen.findByText("Страница входа")).toBeInTheDocument()
        expect(postProductOnBasket).not.toHaveBeenCalled()
        expect(store.getState().product.basket).toEqual({})
    })

    it("adds the product to the basket for an authenticated user and then leads to the basket", async () => {
        const user = userEvent.setup()
        postProductOnBasket.mockResolvedValue({ error: null, data: basketWithPhone, status: 200 })
        const store = createTestStore({ user: demoUser, basket: { _id: 1, user: 2, products: [] }, favorites: [] })
        renderCard(store)

        await user.click(screen.getByRole("button", { name: "В корзину" }))

        await waitFor(() => expect(postProductOnBasket).toHaveBeenCalledWith(2, 1))
        expect(store.getState().product.basket).toEqual(basketWithPhone)
        expect(store.getState().product.toasts[0]).toMatchObject({
            message: "«Смартфон Nova» добавлен в корзину",
            type: "success"
        })
        expect(await screen.findByRole("button", { name: "В корзине" })).toBeInTheDocument()

        await user.click(screen.getByRole("button", { name: "В корзине" }))
        expect(await screen.findByText("Корзина товаров")).toBeInTheDocument()
        expect(postProductOnBasket).toHaveBeenCalledTimes(1)
    })

    it("disables the basket button for an out-of-stock product", async () => {
        const user = userEvent.setup()
        renderCard(createTestStore({ user: demoUser }), { ...product, count: 0 })

        const button = screen.getByRole("button", { name: "Нет в наличии" })
        expect(button).toBeDisabled()
        await user.click(button)
        expect(postProductOnBasket).not.toHaveBeenCalled()
    })
})
