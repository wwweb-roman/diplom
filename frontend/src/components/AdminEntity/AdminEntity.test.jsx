import { describe, it, expect, vi, beforeEach } from "vitest"
import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { Route, Routes } from "react-router"
import { AdminEntity } from "./AdminEntity"
import { createTestStore, renderWithProviders } from "../../test/utils"

vi.mock("../../api", () => ({
    deleteAdminData: vi.fn()
}))

import { deleteAdminData } from "../../api"

const admin = { _id: 1, name: "Admin", login: "admin", role: "0" }

const renderEntity = () => {
    const store = createTestStore({ user: admin, adminData: [{ _id: 5, title: "Товар" }] })
    return {
        store,
        ...renderWithProviders(
            <Routes>
                <Route path="/admin" element={<AdminEntity type="products" data={{ _id: 5, title: "Товар" }} index={0} />} />
                <Route path="/login" element={<div>Страница входа</div>} />
                <Route path="/errors" element={<div>Страница ошибки</div>} />
            </Routes>,
            { store, route: "/admin" }
        )
    }
}

describe("AdminEntity: delete session handling", () => {
    beforeEach(() => {
        deleteAdminData.mockReset()
        localStorage.clear()
    })

    it("redirects to login when deleting an item returns 401", async () => {
        const user = userEvent.setup()
        localStorage.setItem("user", JSON.stringify(admin))
        deleteAdminData.mockResolvedValue({ error: "Unauthorized", data: null, status: 401 })
        const { store } = renderEntity()

        await user.click(screen.getByRole("button", { name: "Удалить: Товар" }))

        expect(await screen.findByText("Страница входа")).toBeInTheDocument()
        expect(store.getState().product.user).toBeNull()
        expect(localStorage.getItem("user")).toBeNull()
    })
})
