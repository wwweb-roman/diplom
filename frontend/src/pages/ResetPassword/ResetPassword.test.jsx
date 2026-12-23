import { describe, it, expect, vi, beforeEach } from "vitest"
import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { Route, Routes } from "react-router"
import { ResetPassword } from "./ResetPassword"
import { createTestStore, renderWithProviders } from "../../test/utils"

vi.mock("../../api", async (importOriginal) => {
    const actual = await importOriginal()
    return { ...actual, getPasswordResetInfo: vi.fn(), resetPassword: vi.fn() }
})

import { getPasswordResetInfo, resetPassword } from "../../api"

const TOKEN = "a".repeat(64)

const renderReset = (query = `?token=${TOKEN}`) => {
    const store = createTestStore()
    return renderWithProviders(
        <Routes>
            <Route path="/reset-password" element={<ResetPassword />} />
            <Route path="/forgot-password" element={<div>Восстановление пароля</div>} />
            <Route path="/login" element={<div>Авторизация</div>} />
        </Routes>,
        { store, route: `/reset-password${query}` }
    )
}

describe("ResetPassword page", () => {
    beforeEach(() => {
        getPasswordResetInfo.mockReset()
        resetPassword.mockReset()
        getPasswordResetInfo.mockResolvedValue({ error: null, data: { login: "demo", name: "Демо" }, status: 200 })
        resetPassword.mockResolvedValue({ error: null, data: null, status: 200 })
    })

    it("shows an invalid state when the token is missing", async () => {
        const user = userEvent.setup()
        renderReset("")

        expect(await screen.findByRole("heading", { name: "Ссылка недействительна" })).toBeInTheDocument()
        expect(getPasswordResetInfo).not.toHaveBeenCalled()

        await user.click(screen.getByRole("button", { name: "Запросить новую ссылку" }))
        expect(await screen.findByText("Восстановление пароля")).toBeInTheDocument()
    })

    it("shows an invalid state when the link is expired or used", async () => {
        const user = userEvent.setup()
        getPasswordResetInfo.mockResolvedValue({ error: "Ссылка недействительна или устарела", data: null, status: 404 })
        renderReset()

        expect(await screen.findByRole("heading", { name: "Ссылка недействительна" })).toBeInTheDocument()
        expect(screen.getByText(/Ссылка недействительна или устарела/)).toBeInTheDocument()
        expect(getPasswordResetInfo).toHaveBeenCalledWith(TOKEN)

        await user.click(screen.getByRole("button", { name: "Вернуться ко входу" }))
        expect(await screen.findByText("Авторизация")).toBeInTheDocument()
    })

    it("validates the new password and confirmation before sending", async () => {
        const user = userEvent.setup()
        renderReset()

        expect(await screen.findByRole("heading", { name: "Новый пароль" })).toBeInTheDocument()
        expect(screen.getByText(/Здравствуйте, Демо \(@demo\)/)).toBeInTheDocument()

        await user.click(screen.getByRole("button", { name: "Сохранить пароль" }))
        expect(await screen.findByText("Введите новый пароль")).toBeInTheDocument()
        expect(screen.getByText("Повторите новый пароль")).toBeInTheDocument()
        expect(resetPassword).not.toHaveBeenCalled()

        await user.type(screen.getByLabelText("Новый пароль"), "123")
        await user.type(screen.getByLabelText("Повторите пароль"), "123")
        await user.click(screen.getByRole("button", { name: "Сохранить пароль" }))
        expect(await screen.findByText("Пароль должен быть от 6 до 60 символов")).toBeInTheDocument()

        await user.clear(screen.getByLabelText("Новый пароль"))
        await user.type(screen.getByLabelText("Новый пароль"), "newpass123")
        await user.clear(screen.getByLabelText("Повторите пароль"))
        await user.type(screen.getByLabelText("Повторите пароль"), "different1")
        await user.click(screen.getByRole("button", { name: "Сохранить пароль" }))
        expect(await screen.findByText("Пароли не совпадают")).toBeInTheDocument()
        expect(resetPassword).not.toHaveBeenCalled()
    })

    it("saves the new password and shows the success screen", async () => {
        const user = userEvent.setup()
        renderReset()

        await screen.findByRole("heading", { name: "Новый пароль" })
        await user.type(screen.getByLabelText("Новый пароль"), "newpass123")
        await user.type(screen.getByLabelText("Повторите пароль"), "newpass123")
        await user.click(screen.getByRole("button", { name: "Сохранить пароль" }))

        await waitFor(() => expect(resetPassword).toHaveBeenCalledWith(TOKEN, { new_password: "newpass123" }))
        expect(await screen.findByRole("heading", { name: "Пароль изменён" })).toBeInTheDocument()

        await user.click(screen.getByRole("button", { name: "Войти" }))
        expect(await screen.findByText("Авторизация")).toBeInTheDocument()
    })

    it("shows a server error if the link becomes invalid on submit", async () => {
        const user = userEvent.setup()
        resetPassword.mockResolvedValue({ error: "Ссылка недействительна или устарела", data: null, status: 400 })
        renderReset()

        await screen.findByRole("heading", { name: "Новый пароль" })
        await user.type(screen.getByLabelText("Новый пароль"), "newpass123")
        await user.type(screen.getByLabelText("Повторите пароль"), "newpass123")
        await user.click(screen.getByRole("button", { name: "Сохранить пароль" }))

        expect(await screen.findByRole("alert")).toHaveTextContent("Ссылка недействительна или устарела")
        expect(screen.getByRole("heading", { name: "Новый пароль" })).toBeInTheDocument()
        expect(screen.getByRole("button", { name: "Запросить новую ссылку" })).toBeInTheDocument()
    })
})
