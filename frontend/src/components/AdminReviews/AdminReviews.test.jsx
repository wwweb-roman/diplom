import { describe, it, expect, vi, beforeEach } from "vitest"
import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { Route, Routes } from "react-router"
import { AdminReviews } from "./AdminReviews"
import { createTestStore, renderWithProviders } from "../../test/utils"

vi.mock("../../api", () => ({
    deleteAdminData: vi.fn(),
    putAdminData: vi.fn()
}))

import { putAdminData, deleteAdminData } from "../../api"

const makeReviews = () => [
    {
        _id: 11,
        product_title: "Смартфон Nova",
        author_name: "Анна",
        rating: 5,
        text: "Отличный смартфон",
        photos: [],
        admin_reply: "Спасибо за отзыв!",
        admin_reply_at: "2026-12-20T10:00:00.000Z",
        createdAt: "2026-12-19T10:00:00.000Z"
    },
    {
        _id: 12,
        product_title: "Наушники Aurora Pro",
        author_name: "Демо",
        rating: 4,
        text: "Хороший звук",
        photos: [],
        admin_reply: "",
        admin_reply_at: null,
        createdAt: "2026-12-18T10:00:00.000Z"
    }
]

const renderReviews = (reviews = makeReviews()) => {
    const store = createTestStore({ adminData: reviews })
    return { store, ...renderWithProviders(<AdminReviews />, { store }) }
}

describe("AdminReviews: replies and photos", () => {
    beforeEach(() => {
        putAdminData.mockReset()
        deleteAdminData.mockReset()
    })

    it("shows existing replies, photos and reply buttons", () => {
        const withPhoto = makeReviews()
        withPhoto[1].photos = ["/uploads/reviews/photo.jpg"]
        renderReviews(withPhoto)

        expect(screen.getByText("Ответ магазина")).toBeInTheDocument()
        expect(screen.getByText("Спасибо за отзыв!")).toBeInTheDocument()
        expect(screen.getByRole("button", { name: "Изменить ответ на отзыв: Анна" })).toBeInTheDocument()
        expect(screen.getByRole("button", { name: "Ответить на отзыв: Демо" })).toBeInTheDocument()
        expect(screen.getByAltText("Фото 1 из отзыва: Демо")).toHaveAttribute("src", "/uploads/reviews/photo.jpg")
    })

    it("lets the admin write and save a reply", async () => {
        const user = userEvent.setup()
        const updated = makeReviews()
        updated[1].admin_reply = "Спасибо! Рады стараться."
        updated[1].admin_reply_at = "2026-12-23T12:00:00.000Z"
        putAdminData.mockResolvedValue({ error: null, data: updated, status: 200 })
        const { store } = renderReviews()

        await user.click(screen.getByRole("button", { name: "Ответить на отзыв: Демо" }))
        const textarea = screen.getByLabelText("Ответ магазина")
        expect(textarea).toHaveValue("")
        await user.type(textarea, "  Спасибо! Рады стараться.  ")
        await user.click(screen.getByRole("button", { name: "Сохранить ответ" }))

        await waitFor(() => expect(putAdminData).toHaveBeenCalledWith("reviews", {
            _id: 12,
            admin_reply: "Спасибо! Рады стараться."
        }))
        expect(store.getState().product.adminData[1].admin_reply).toBe("Спасибо! Рады стараться.")
        expect(screen.getByText("Спасибо! Рады стараться.")).toBeInTheDocument()
        expect(screen.queryByLabelText("Ответ магазина")).not.toBeInTheDocument()
    })

    it("prefills an existing reply, supports cancel and shows server errors", async () => {
        const user = userEvent.setup()
        putAdminData.mockResolvedValue({ error: "Ответ не длиннее 1000 символов", data: null, status: 400 })
        renderReviews()

        await user.click(screen.getByRole("button", { name: "Изменить ответ на отзыв: Анна" }))
        const textarea = screen.getByLabelText("Ответ магазина")
        expect(textarea).toHaveValue("Спасибо за отзыв!")

        await user.clear(textarea)
        await user.type(textarea, "Новый ответ")
        await user.click(screen.getByRole("button", { name: "Сохранить ответ" }))

        expect(await screen.findByRole("alert")).toHaveTextContent("Ответ не длиннее 1000 символов")
        expect(screen.getByLabelText("Ответ магазина")).toBeInTheDocument()

        await user.click(screen.getByRole("button", { name: "Отмена" }))
        expect(screen.queryByLabelText("Ответ магазина")).not.toBeInTheDocument()
        expect(screen.getByText("Спасибо за отзыв!")).toBeInTheDocument()
    })

    it("redirects to login when deleting a review returns 401", async () => {
        const user = userEvent.setup()
        const admin = { _id: 1, name: "Admin", login: "admin", role: "0" }
        localStorage.setItem("user", JSON.stringify(admin))
        deleteAdminData.mockResolvedValue({ error: "Unauthorized", data: null, status: 401 })
        const store = createTestStore({ adminData: makeReviews(), user: admin })

        renderWithProviders(
            <Routes>
                <Route path="/admin" element={<AdminReviews />} />
                <Route path="/login" element={<div>Страница входа</div>} />
            </Routes>,
            { store, route: "/admin" }
        )

        await user.click(screen.getByRole("button", { name: "Удалить отзыв: Анна" }))

        expect(await screen.findByText("Страница входа")).toBeInTheDocument()
        expect(store.getState().product.user).toBeNull()
        expect(localStorage.getItem("user")).toBeNull()
    })
})
