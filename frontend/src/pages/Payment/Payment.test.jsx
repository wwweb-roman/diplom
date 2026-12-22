import { describe, it, expect, vi, beforeEach } from "vitest"
import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { Route, Routes } from "react-router"
import { Payment } from "./Payment"
import { createTestStore, renderWithProviders } from "../../test/utils"

vi.mock("../../api", async (importOriginal) => {
    const actual = await importOriginal()
    return {
        ...actual,
        getPayment: vi.fn(),
        payPayment: vi.fn(),
        createPayment: vi.fn(),
        postLogout: vi.fn()
    }
})

import { getPayment, payPayment, createPayment } from "../../api"

const demoUser = { _id: 2, name: "Демо", login: "demo", role: "2" }

const pendingPayment = {
    _id: 1,
    order: 5,
    amount: 2580,
    status: "pending",
    provider: "mock",
    provider_payment_id: "mock_abc",
    card_last4: null,
    failure_reason: "",
    createdAt: "2026-12-23T10:00:00.000Z",
    paidAt: null,
    order_status: "new",
    order_payment_status: "pending"
}

const renderPayment = (paymentId = "1", user = demoUser) => {
    const store = createTestStore({ user })
    return renderWithProviders(
        <Routes>
            <Route path="/pay/:paymentId" element={<Payment />} />
            <Route path="/login" element={<div>Авторизация</div>} />
            <Route path="/orders" element={<div>Мои заказы</div>} />
            <Route path="/" element={<div>Каталог магазина</div>} />
        </Routes>,
        { store, route: `/pay/${paymentId}` }
    )
}

describe("Payment page", () => {
    beforeEach(() => {
        getPayment.mockReset()
        payPayment.mockReset()
        createPayment.mockReset()
        getPayment.mockResolvedValue({ error: null, data: pendingPayment, status: 200 })
    })

    it("redirects guests to the login page", async () => {
        renderPayment("1", null)
        expect(await screen.findByText("Авторизация")).toBeInTheDocument()
        expect(getPayment).not.toHaveBeenCalled()
    })

    it("renders the pending payment form with order, amount and test cards", async () => {
        const { container } = renderPayment()

        expect(await screen.findByRole("heading", { name: "Оплата заказа №5" })).toBeInTheDocument()
        expect(getPayment).toHaveBeenCalledWith("1")
        expect(container.querySelector(".pay-amount")).toHaveTextContent("2 580 ₽")
        expect(screen.getByLabelText("Номер карты")).toBeInTheDocument()
        expect(screen.getByLabelText("Срок действия")).toBeInTheDocument()
        expect(screen.getByLabelText("CVC")).toBeInTheDocument()
        expect(screen.getByRole("button", { name: /Оплатить 2\s580\s₽/ })).toBeInTheDocument()
        expect(screen.getByRole("button", { name: /4242 4242 4242 4242/ })).toBeInTheDocument()
        expect(screen.getByRole("button", { name: /4000 0000 0000 0002/ })).toBeInTheDocument()
    })

    it("validates card fields on the client before sending", async () => {
        const user = userEvent.setup()
        renderPayment()
        await screen.findByRole("heading", { name: "Оплата заказа №5" })

        await user.click(screen.getByRole("button", { name: /Оплатить 2\s580\s₽/ }))
        expect(await screen.findByText("Введите номер карты")).toBeInTheDocument()
        expect(screen.getByText("Введите срок действия в формате ММ/ГГ")).toBeInTheDocument()
        expect(screen.getByText("Введите CVC")).toBeInTheDocument()
        expect(payPayment).not.toHaveBeenCalled()

        await user.type(screen.getByLabelText("Номер карты"), "4242 4242 4242 4241")
        await user.type(screen.getByLabelText("Срок действия"), "13/39")
        await user.type(screen.getByLabelText("CVC"), "12")
        await user.click(screen.getByRole("button", { name: /Оплатить 2\s580\s₽/ }))

        expect(await screen.findByText("Неверный номер карты")).toBeInTheDocument()
        expect(screen.getByText("CVC должен состоять из 3 цифр")).toBeInTheDocument()
        expect(payPayment).not.toHaveBeenCalled()
    })

    it("pays with the success test card and shows the success screen", async () => {
        const user = userEvent.setup()
        payPayment.mockResolvedValue({
            error: null,
            data: { ...pendingPayment, status: "succeeded", card_last4: "4242", paidAt: "2026-12-23T10:05:00.000Z" },
            status: 200
        })
        renderPayment()
        await screen.findByRole("heading", { name: "Оплата заказа №5" })

        await user.click(screen.getByRole("button", { name: /4242 4242 4242 4242/ }))
        expect(screen.getByLabelText("Номер карты")).toHaveValue("4242 4242 4242 4242")
        expect(screen.getByLabelText("Срок действия")).toHaveValue("12/39")
        expect(screen.getByLabelText("CVC")).toHaveValue("123")

        await user.click(screen.getByRole("button", { name: /Оплатить 2\s580\s₽/ }))

        await waitFor(() => expect(payPayment).toHaveBeenCalledWith("1", {
            card_number: "4242 4242 4242 4242",
            expiry: "12/39",
            cvc: "123"
        }))
        expect(await screen.findByRole("heading", { name: "Платёж прошёл" })).toBeInTheDocument()
        expect(screen.getByText(/Заказ №5 оплачен картой •••• 4242/)).toBeInTheDocument()
        expect(screen.getByText(/2\s580\s₽/)).toBeInTheDocument()
        expect(screen.queryByLabelText("Номер карты")).not.toBeInTheDocument()

        await user.click(screen.getByRole("button", { name: "Перейти к заказам" }))
        expect(await screen.findByText("Мои заказы")).toBeInTheDocument()
    })

    it("shows the decline reason and starts a new attempt on retry", async () => {
        const user = userEvent.setup()
        payPayment.mockResolvedValue({
            error: null,
            data: { ...pendingPayment, status: "failed", card_last4: "0002", failure_reason: "Банк отклонил операцию" },
            status: 200
        })
        createPayment.mockResolvedValue({ error: null, data: { ...pendingPayment, _id: 2, provider_payment_id: "mock_def" }, status: 200 })
        getPayment
            .mockResolvedValueOnce({ error: null, data: pendingPayment, status: 200 })
            .mockResolvedValue({ error: null, data: { ...pendingPayment, _id: 2, provider_payment_id: "mock_def" }, status: 200 })
        renderPayment()
        await screen.findByRole("heading", { name: "Оплата заказа №5" })

        await user.click(screen.getByRole("button", { name: /4000 0000 0000 0002/ }))
        await user.click(screen.getByRole("button", { name: /Оплатить 2\s580\s₽/ }))

        expect(await screen.findByRole("heading", { name: "Платёж не прошёл" })).toBeInTheDocument()
        expect(screen.getByRole("alert")).toHaveTextContent("Банк отклонил операцию")

        await user.click(screen.getByRole("button", { name: "Попробовать снова" }))

        await waitFor(() => expect(createPayment).toHaveBeenCalledWith(5))
        await waitFor(() => expect(getPayment).toHaveBeenLastCalledWith("2"))
        expect(await screen.findByRole("heading", { name: "Оплата заказа №5" })).toBeInTheDocument()
        expect(screen.getByLabelText("Номер карты")).toBeInTheDocument()
    })

    it("shows an error state when the payment is declined on load", async () => {
        const user = userEvent.setup()
        getPayment.mockResolvedValue({
            error: null,
            data: { ...pendingPayment, status: "failed", failure_reason: "Банк отклонил операцию", card_last4: "0002" },
            status: 200
        })
        renderPayment()

        expect(await screen.findByRole("heading", { name: "Платёж не прошёл" })).toBeInTheDocument()
        expect(screen.getByRole("button", { name: "Попробовать снова" })).toBeInTheDocument()
        await user.click(screen.getByRole("button", { name: "К заказам" }))
        expect(await screen.findByText("Мои заказы")).toBeInTheDocument()
    })

    it("does not offer retry for a payment whose order was cancelled", async () => {
        getPayment.mockResolvedValue({
            error: null,
            data: { ...pendingPayment, status: "failed", order_status: "cancelled", failure_reason: "Заказ отменён" },
            status: 200
        })
        renderPayment()

        expect(await screen.findByRole("heading", { name: "Платёж не прошёл" })).toBeInTheDocument()
        expect(screen.getByRole("alert")).toHaveTextContent("Заказ отменён — оплата недоступна.")
        expect(screen.queryByRole("button", { name: "Попробовать снова" })).not.toBeInTheDocument()
    })

    it("shows already succeeded and refunded payments without the form", async () => {
        getPayment.mockResolvedValue({
            error: null,
            data: { ...pendingPayment, status: "succeeded", card_last4: "4242", order_payment_status: "paid", paidAt: "2026-12-23T10:05:00.000Z" },
            status: 200
        })
        const first = renderPayment()
        expect(await screen.findByRole("heading", { name: "Платёж прошёл" })).toBeInTheDocument()
        expect(screen.queryByLabelText("Номер карты")).not.toBeInTheDocument()
        first.unmount()

        getPayment.mockResolvedValue({
            error: null,
            data: { ...pendingPayment, status: "refunded", card_last4: "4242", order_payment_status: "refunded", order_status: "cancelled" },
            status: 200
        })
        renderPayment()
        expect(await screen.findByRole("heading", { name: "Платёж возвращён" })).toBeInTheDocument()
        expect(screen.queryByLabelText("Номер карты")).not.toBeInTheDocument()
    })

    it("shows an unavailable state when the payment cannot be loaded", async () => {
        const user = userEvent.setup()
        getPayment.mockResolvedValue({ error: "Платёж не найден", data: null, status: 404 })
        renderPayment()

        expect(await screen.findByRole("heading", { name: "Платёж недоступен" })).toBeInTheDocument()
        expect(screen.getByText("Платёж не найден")).toBeInTheDocument()
        await user.click(screen.getByRole("button", { name: "Перейти к заказам" }))
        expect(await screen.findByText("Мои заказы")).toBeInTheDocument()
    })
})
