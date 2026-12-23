import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { Promo } from "./Promo"
import { createTestStore, renderWithProviders } from "../../test/utils"

vi.mock("../../api", () => ({
    getPublicPromoCodes: vi.fn()
}))

import { getPublicPromoCodes } from "../../api"

const promos = [
    {
        code: "HIT20",
        discount_percent: 20,
        min_order_total: 5000,
        expires_at: null,
        remaining_uses: 3
    },
    {
        code: "SALE10",
        discount_percent: 10,
        min_order_total: 0,
        expires_at: "2099-12-31",
        remaining_uses: null
    }
]

const renderPromo = () => {
    const store = createTestStore()
    return { store, ...renderWithProviders(<Promo />, { store }) }
}

describe("Promo page", () => {
    beforeEach(() => {
        getPublicPromoCodes.mockReset()
        getPublicPromoCodes.mockResolvedValue({ error: null, data: promos, status: 200 })
    })

    afterEach(() => {
        vi.unstubAllGlobals()
    })

    it("renders active promo cards with discounts, conditions and codes", async () => {
        renderPromo()

        expect(await screen.findByRole("heading", { name: "Акции и промокоды" })).toBeInTheDocument()
        expect(getPublicPromoCodes).toHaveBeenCalledTimes(1)

        expect(screen.getByText("−20%")).toBeInTheDocument()
        expect(screen.getByText("−10%")).toBeInTheDocument()
        expect(screen.getByRole("heading", { name: "Скидка 20% на заказ" })).toBeInTheDocument()
        expect(screen.getByRole("heading", { name: "Скидка 10% на заказ" })).toBeInTheDocument()
        expect(screen.getByText(/При заказе от 5\s000\s₽/)).toBeInTheDocument()
        expect(screen.getByText(/Без минимальной суммы/)).toBeInTheDocument()
        expect(screen.getByText("HIT20")).toBeInTheDocument()
        expect(screen.getByText("SALE10")).toBeInTheDocument()
        expect(screen.getByText("Осталось использований")).toBeInTheDocument()
        expect(screen.getByText("3")).toBeInTheDocument()
        expect(screen.getByText("до 31.12.2099")).toBeInTheDocument()
        expect(screen.getByRole("heading", { name: "Как применить промокод" })).toBeInTheDocument()
    })

    it("copies a promo code to the clipboard and shows confirmation + toast", async () => {
        const user = userEvent.setup()
        const writeText = vi.fn().mockResolvedValue(undefined)
        Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true })
        const { store } = renderPromo()

        await user.click(await screen.findByRole("button", { name: "Скопировать промокод HIT20" }))

        await waitFor(() => expect(writeText).toHaveBeenCalledWith("HIT20"))
        const copiedButton = screen.getByRole("button", { name: "Промокод HIT20 скопирован" })
        expect(copiedButton).toHaveTextContent("Скопировано ✓")
        expect(store.getState().product.toasts[0]).toMatchObject({
            message: "Промокод HIT20 скопирован",
            type: "success"
        })

        // Вторая кнопка остаётся в исходном состоянии
        expect(screen.getByRole("button", { name: "Скопировать промокод SALE10" })).toHaveTextContent("Скопировать")
    })

    it("shows an empty state when there are no active promos", async () => {
        getPublicPromoCodes.mockResolvedValueOnce({ error: null, data: [], status: 200 })
        renderPromo()

        expect(await screen.findByRole("heading", { name: "Сейчас активных акций нет" })).toBeInTheDocument()
        expect(screen.queryByRole("button", { name: /Скопировать промокод/ })).not.toBeInTheDocument()
    })

    it("shows an error message when promos fail to load", async () => {
        getPublicPromoCodes.mockResolvedValueOnce({ error: "Сервер недоступен", data: null, status: 500 })
        renderPromo()

        expect(await screen.findByRole("alert")).toHaveTextContent("Сервер недоступен")
        expect(screen.queryByRole("heading", { name: /Скидка/ })).not.toBeInTheDocument()
    })
})
