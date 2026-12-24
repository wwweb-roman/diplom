import { describe, it, expect, vi, beforeEach } from "vitest"
import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { Route, Routes } from "react-router"
import { Profile } from "./Profile"
import { createTestStore, renderWithProviders } from "../../test/utils"

vi.mock("../../api", async (importOriginal) => {
    const actual = await importOriginal()
    return {
        ...actual,
        getOrders: vi.fn(),
        putProfile: vi.fn(),
        putProfilePassword: vi.fn(),
        postLogout: vi.fn()
    }
})

import { getOrders, putProfile } from "../../api"

const demoUser = { _id: 2, name: "Демо", login: "demo", email: "demo@shop.test", role: "2" }

const renderProfile = () => {
    const store = createTestStore({ user: demoUser })
    return {
        store,
        ...renderWithProviders(
            <Routes>
                <Route path="/profile" element={<Profile />} />
                <Route path="/login" element={<div>Авторизация</div>} />
                <Route path="/orders" element={<div>Мои заказы</div>} />
            </Routes>,
            { store, route: "/profile" }
        )
    }
}

describe("Profile page: name autocomplete", () => {
    beforeEach(() => {
        getOrders.mockReset()
        putProfile.mockReset()
        getOrders.mockResolvedValue({ error: null, data: [], status: 200 })
    })

    it("suggests popular names and saves the selected one", async () => {
        const user = userEvent.setup()
        putProfile.mockResolvedValue({ error: null, data: { ...demoUser, name: "Анна" }, status: 200 })
        renderProfile()

        expect(await screen.findByRole("heading", { name: "Профиль" })).toBeInTheDocument()
        const nameInput = screen.getByRole("combobox", { name: "Имя" })
        expect(nameInput).toHaveValue("Демо")

        await user.clear(nameInput)
        await user.type(nameInput, "Ан")
        const listbox = screen.getByRole("listbox", { name: "Имена" })
        await user.click(within(listbox).getByRole("option", { name: "Анна" }))
        expect(nameInput).toHaveValue("Анна")

        await user.click(screen.getByRole("button", { name: "Сохранить имя" }))
        await waitFor(() => expect(putProfile).toHaveBeenCalledWith({ name: "Анна" }))
        expect(await screen.findByRole("status")).toHaveTextContent("Имя сохранено")
    })
})
