import { describe, it, expect, vi, beforeEach } from "vitest"
import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { Route, Routes } from "react-router"
import { Panel } from "./Panel"
import { createTestStore, renderWithProviders } from "../../test/utils"

vi.mock("../../api", async (importOriginal) => {
    const actual = await importOriginal()
    return { ...actual, postLogout: vi.fn() }
})

import { postLogout } from "../../api"

const renderPanel = (overrides, route = "/") => {
    const store = createTestStore(overrides)
    const utils = renderWithProviders(
        <Routes>
            <Route path="/" element={<Panel />} />
            <Route path="/profile" element={<div>Страница профиля</div>} />
            <Route path="/orders" element={<div>Мои заказы</div>} />
            <Route path="/favorites" element={<div>Избранное</div>} />
            <Route path="/basket" element={<div>Корзина товаров</div>} />
            <Route path="/promo" element={<div>Акции и промокоды</div>} />
            <Route path="/login" element={<div>Авторизация</div>} />
        </Routes>,
        { store, route }
    )
    return { store, ...utils }
}

const demoUser = { _id: 2, name: "Демо", login: "demo", role: "2" }
const basketWithItems = {
    _id: 1,
    user: 2,
    products: [{ selected_count: 2 }, { selected_count: 1 }]
}

describe("Panel (header navigation)", () => {
    beforeEach(() => {
        postLogout.mockReset()
    })

    it("shows only basket and login for a guest", () => {
        const { container } = renderPanel()

        expect(screen.getByRole("button", { name: /Войти/ })).toBeInTheDocument()
        expect(screen.getByRole("button", { name: /Корзина/ })).toBeInTheDocument()
        expect(screen.getByRole("button", { name: "Акции" })).toBeInTheDocument()
        expect(screen.queryByRole("button", { name: "Профиль" })).not.toBeInTheDocument()
        expect(screen.queryByText("Заказы")).not.toBeInTheDocument()
        expect(screen.queryByText("Избранное")).not.toBeInTheDocument()
        expect(container.querySelector(".cart-badge")).toBeNull()
        expect(container.querySelector(".fav-badge")).toBeNull()
    })

    it("shows user chip and counters for an authenticated user", () => {
        const { container } = renderPanel({ user: demoUser, basket: basketWithItems, favorites: [3, 5] })

        const chip = screen.getByRole("button", { name: "Профиль" })
        expect(chip).toHaveTextContent("Д")
        expect(chip).toHaveTextContent("Демо")
        expect(container.querySelector(".cart-badge")).toHaveTextContent("3")
        expect(container.querySelector(".fav-badge")).toHaveTextContent("2")
        expect(screen.getByRole("button", { name: /Выйти/ })).toBeInTheDocument()
        expect(screen.queryByRole("button", { name: /Войти/ })).not.toBeInTheDocument()
    })

    it("navigates to profile by clicking the user chip", async () => {
        const user = userEvent.setup()
        renderPanel({ user: demoUser })

        await user.click(screen.getByRole("button", { name: "Профиль" }))

        expect(await screen.findByText("Страница профиля")).toBeInTheDocument()
    })

    it("navigates to orders and favorites", async () => {
        const user = userEvent.setup()
        const { unmount } = renderPanel({ user: demoUser })

        await user.click(screen.getByRole("button", { name: "Заказы" }))
        expect(await screen.findByText("Мои заказы")).toBeInTheDocument()
        unmount()

        renderPanel({ user: demoUser })
        await user.click(screen.getByRole("button", { name: "Избранное" }))
        expect(await screen.findByText("Избранное")).toBeInTheDocument()
    })

    it("navigates to the promo page from the header", async () => {
        const user = userEvent.setup()
        renderPanel()

        await user.click(screen.getByRole("button", { name: "Акции" }))

        expect(await screen.findByText("Акции и промокоды")).toBeInTheDocument()
    })

    it("logs out, clears the store and localStorage and shows the login button", async () => {
        const user = userEvent.setup()
        localStorage.setItem("user", JSON.stringify(demoUser))
        postLogout.mockResolvedValue({ error: null, data: null, status: 200 })
        const { store } = renderPanel({ user: demoUser, basket: basketWithItems, favorites: [3, 5] })

        await user.click(screen.getByRole("button", { name: "Выйти" }))

        await waitFor(() => expect(store.getState().product.user).toBeNull())
        expect(postLogout).toHaveBeenCalledTimes(1)
        expect(localStorage.getItem("user")).toBeNull()
        expect(store.getState().product.basket).toEqual({})
        expect(store.getState().product.favorites).toEqual([])
        expect(await screen.findByRole("button", { name: /Войти/ })).toBeInTheDocument()
    })
})
