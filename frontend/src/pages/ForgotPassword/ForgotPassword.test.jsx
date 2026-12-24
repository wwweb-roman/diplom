import { describe, it, expect, vi, beforeEach } from "vitest"
import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { Route, Routes } from "react-router"
import { ForgotPassword } from "./ForgotPassword"
import { createTestStore, renderWithProviders } from "../../test/utils"

vi.mock("../../api", async (importOriginal) => {
    const actual = await importOriginal()
    return { ...actual, requestPasswordReset: vi.fn() }
})

import { requestPasswordReset } from "../../api"

const renderForgot = () => {
    const store = createTestStore()
    return renderWithProviders(
        <Routes>
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/login" element={<div>Авторизация</div>} />
        </Routes>,
        { store, route: "/forgot-password" }
    )
}

describe("ForgotPassword page", () => {
    beforeEach(() => {
        requestPasswordReset.mockReset()
    })

    it("validates the email field before sending", async () => {
        const user = userEvent.setup()
        renderForgot()

        await user.click(screen.getByRole("button", { name: "Отправить ссылку" }))
        expect(await screen.findByText("Заполните e-mail")).toBeInTheDocument()
        expect(requestPasswordReset).not.toHaveBeenCalled()

        await user.type(screen.getByLabelText("E-mail"), "not-an-email")
        await user.click(screen.getByRole("button", { name: "Отправить ссылку" }))
        expect(await screen.findByText("Неверный e-mail")).toBeInTheDocument()
        expect(requestPasswordReset).not.toHaveBeenCalled()
    })

    it("sends the email and shows the generic message without a test link", async () => {
        const user = userEvent.setup()
        requestPasswordReset.mockResolvedValue({
            error: null,
            data: { message: "Если такой e-mail зарегистрирован, мы отправили инструкцию по сбросу пароля" },
            status: 200
        })
        renderForgot()

        await user.type(screen.getByLabelText("E-mail"), "unknown@shop.test")
        await user.click(screen.getByRole("button", { name: "Отправить ссылку" }))

        await waitFor(() => expect(requestPasswordReset).toHaveBeenCalledWith("unknown@shop.test"))
        expect(await screen.findByRole("status")).toHaveTextContent("Если такой e-mail зарегистрирован")
        expect(screen.queryByRole("link", { name: "Перейти к сбросу пароля" })).not.toBeInTheDocument()
        expect(screen.queryByText("Тестовый режим")).not.toBeInTheDocument()
        expect(screen.getByRole("button", { name: "Отправить ещё раз" })).toBeInTheDocument()

        await user.click(screen.getByRole("button", { name: "Вернуться ко входу" }))
        expect(await screen.findByText("Авторизация")).toBeInTheDocument()
    })

    it("shows the test-mode reset link when SMTP is not configured", async () => {
        const user = userEvent.setup()
        const resetUrl = "http://localhost:5173/reset-password?token=" + "a".repeat(64)
        requestPasswordReset.mockResolvedValue({
            error: null,
            data: { message: "Тестовый режим: письмо не отправляется. Ссылка для сброса пароля сформирована.", reset_url: resetUrl },
            status: 200
        })
        renderForgot()

        await user.type(screen.getByLabelText("E-mail"), "demo@shop.test")
        await user.click(screen.getByRole("button", { name: "Отправить ссылку" }))

        const link = await screen.findByRole("link", { name: "Перейти к сбросу пароля" })
        expect(link).toHaveAttribute("href", resetUrl)
        expect(screen.getByText("Тестовый режим")).toBeInTheDocument()

        await user.click(screen.getByRole("button", { name: "Отправить ещё раз" }))
        expect(screen.getByLabelText("E-mail")).toBeInTheDocument()
        expect(screen.queryByRole("link", { name: "Перейти к сбросу пароля" })).not.toBeInTheDocument()
    })

    it("shows server errors below the form", async () => {
        const user = userEvent.setup()
        requestPasswordReset.mockResolvedValue({ error: "Не удалось отправить письмо. Попробуйте позже", data: null, status: 502 })
        renderForgot()

        await user.type(screen.getByLabelText("E-mail"), "demo@shop.test")
        await user.click(screen.getByRole("button", { name: "Отправить ссылку" }))

        expect(await screen.findByRole("alert")).toHaveTextContent("Не удалось отправить письмо. Попробуйте позже")
        expect(screen.getByRole("button", { name: "Отправить ссылку" })).toBeEnabled()
    })

    it("shows a network error when the request fails", async () => {
        const user = userEvent.setup()
        requestPasswordReset.mockRejectedValue(new Error("network"))
        renderForgot()

        await user.type(screen.getByLabelText("E-mail"), "demo@shop.test")
        await user.click(screen.getByRole("button", { name: "Отправить ссылку" }))

        expect(await screen.findByRole("alert")).toHaveTextContent("Не удалось отправить запрос. Попробуйте позже")
    })

    it("suggests popular e-mail domains while typing", async () => {
        const user = userEvent.setup()
        requestPasswordReset.mockResolvedValue({
            error: null,
            data: { message: "Если такой e-mail зарегистрирован, мы отправили инструкцию" },
            status: 200
        })
        renderForgot()

        const emailInput = screen.getByRole("combobox", { name: "E-mail" })
        await user.type(emailInput, "demo")
        const listbox = screen.getByRole("listbox", { name: "Домены e-mail" })
        await user.click(within(listbox).getByRole("option", { name: /demo@mail\.ru/ }))

        expect(emailInput).toHaveValue("demo@mail.ru")
        expect(screen.queryByRole("listbox")).not.toBeInTheDocument()

        await user.click(screen.getByRole("button", { name: "Отправить ссылку" }))
        await waitFor(() => expect(requestPasswordReset).toHaveBeenCalledWith("demo@mail.ru"))
    })
})
