import { describe, it, expect, vi, beforeEach } from "vitest"
import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { Route, Routes } from "react-router"
import { Orders } from "./Orders"
import { createTestStore, renderWithProviders } from "../../test/utils"

vi.mock("../../api", async (importOriginal) => {
    const actual = await importOriginal()
    return {
        ...actual,
        getOrders: vi.fn(),
        repeatOrder: vi.fn(),
        createPayment: vi.fn(),
        postLogout: vi.fn()
    }
})

import { getOrders, createPayment } from "../../api"

const demoUser = { _id: 2, name: "Демо", login: "demo", role: "2" }

const makeOrder = (overrides = {}) => ({
    _id: 6,
    status: "new",
    total: 2580,
    items_total: 2580,
    delivery_cost: 0,
    delivery_method: "pickup",
    city: "",
    address: "",
    payment_method: "online",
    payment_status: "pending",
    paid_at: null,
    customer_name: "Демо",
    phone: "+7 900 123-45-67",
    comment: "",
    promo_code: "",
    promo_discount: 0,
    createdAt: "2026-12-23T10:00:00.000Z",
    items: [{ _id: 1, title: "Бутылка для воды Aqua 750 мл", price: 1290, discount: 0, quantity: 2, total: 2580 }],
    ...overrides
})

const renderOrders = () => {
    const store = createTestStore({ user: demoUser })
    return renderWithProviders(
        <Routes>
            <Route path="/orders" element={<Orders />} />
            <Route path="/pay/:paymentId" element={<div>Страница оплаты</div>} />
            <Route path="/basket" element={<div>Корзина товаров</div>} />
            <Route path="/login" element={<div>Авторизация</div>} />
            <Route path="/" element={<div>Каталог магазина</div>} />
        </Routes>,
        { store, route: "/orders" }
    )
}

describe("Orders page: payment statuses", () => {
    beforeEach(() => {
        getOrders.mockReset()
        createPayment.mockReset()
    })

    it("shows the pending payment badge and navigates to payment by button", async () => {
        const user = userEvent.setup()
        getOrders.mockResolvedValue({ error: null, data: [makeOrder()], status: 200 })
        createPayment.mockResolvedValue({ error: null, data: { _id: 11, order: 6, status: "pending" }, status: 200 })
        renderOrders()

        expect(await screen.findByRole("button", { name: "Оплатить заказ" })).toBeInTheDocument()
        expect(screen.getByText("Ожидает оплаты")).toBeInTheDocument()
        expect(screen.getByText("Онлайн-оплата картой")).toBeInTheDocument()
        expect(screen.queryByText("Оплачено")).not.toBeInTheDocument()

        await user.click(screen.getByRole("button", { name: "Оплатить заказ" }))

        await waitFor(() => expect(createPayment).toHaveBeenCalledWith(6))
        expect(await screen.findByText("Страница оплаты")).toBeInTheDocument()
    })

    it("shows pay error under the order card", async () => {
        const user = userEvent.setup()
        getOrders.mockResolvedValue({ error: null, data: [makeOrder()], status: 200 })
        createPayment.mockResolvedValue({ error: "Заказ отменён", data: null, status: 409 })
        renderOrders()

        await user.click(await screen.findByRole("button", { name: "Оплатить заказ" }))

        expect(await screen.findByRole("alert")).toHaveTextContent("Заказ отменён")
        expect(screen.getByRole("button", { name: "Оплатить заказ" })).toBeEnabled()
    })

    it("shows paid badge and payment date without the pay button", async () => {
        getOrders.mockResolvedValue({
            error: null,
            data: [makeOrder({ payment_status: "paid", paid_at: "2026-12-23T10:05:00.000Z" })],
            status: 200
        })
        const { container } = renderOrders()

        expect(await screen.findByText("Оплачен")).toBeInTheDocument()
        expect(screen.queryByRole("button", { name: "Оплатить заказ" })).not.toBeInTheDocument()
        expect(screen.getByText("Оплачено")).toBeInTheDocument()
        expect(container.querySelector(".order-meta").textContent).toMatch(/\d{2}\.\d{2}\.\d{4}/)
        expect(screen.getByRole("button", { name: "Повторить заказ" })).toBeInTheDocument()
    })

    it("does not show a pay button for cancelled or offline orders", async () => {
        getOrders.mockResolvedValue({
            error: null,
            data: [
                makeOrder({ _id: 7, status: "cancelled", payment_status: "unpaid", payment_method: "online" }),
                makeOrder({ _id: 8, payment_method: "cash", payment_status: "unpaid" })
            ],
            status: 200
        })
        renderOrders()

        expect(await screen.findByText(/Заказ №7/)).toBeInTheDocument()
        expect(screen.queryByRole("button", { name: "Оплатить заказ" })).not.toBeInTheDocument()
        expect(screen.queryByText("Ожидает оплаты")).not.toBeInTheDocument()
    })
})
