import { describe, it, expect, vi } from "vitest"
import { screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { AdminDashboard } from "./AdminDashboard"
import { createTestStore, renderWithProviders } from "../../test/utils"

const makeSalesByDay = (revenue = 0, orders = 0) => Array.from({ length: 14 }, (_, index) => ({
    date: `2026-12-${String(10 + index).padStart(2, "0")}`,
    revenue: index === 13 ? revenue : 0,
    orders: index === 13 ? orders : 0
}))

const makeDashboard = (overrides = {}) => ({
    revenue: 15957,
    average_order: 7979,
    active_orders_count: 2,
    orders_total: 3,
    orders_by_status: { new: 0, processing: 1, done: 1, cancelled: 1 },
    status_funnel: { created: 3, processing: 2, done: 1, cancelled: 1 },
    sales_by_day: makeSalesByDay(15957, 2),
    sales_by_category: [
        { name: "Спорт и отдых", title: "sport", quantity: 5, revenue: 6450 },
        { name: "Одежда и обувь", title: "clothes", quantity: 1, revenue: 6366 },
        { name: "Дом и кухня", title: "home", quantity: 1, revenue: 3141 }
    ],
    users_count: 3,
    products_count: 48,
    out_of_stock_count: 0,
    low_stock_count: 0,
    low_stock: [],
    reviews_count: 9,
    rating_average: 4.6,
    top_products: [],
    recent_orders: [],
    ...overrides
})

const renderDashboard = (dashboard, onOpenSection = vi.fn()) => {
    const store = createTestStore({ adminData: dashboard })
    return { store, onOpenSection, ...renderWithProviders(<AdminDashboard onOpenSection={onOpenSection} />, { store }) }
}

describe("AdminDashboard: sales, categories and status funnel", () => {
    it("renders the daily sales SVG chart with 14 points and period revenue", () => {
        const { container } = renderDashboard(makeDashboard())

        const chart = screen.getByRole("img", { name: "График продаж по дням" })
        expect(chart).toBeInTheDocument()
        expect(container.querySelectorAll(".chart-dot")).toHaveLength(14)
        expect(container.querySelector(".chart-line").getAttribute("d")).toMatch(/^M /)
        expect(container.querySelector(".chart-line").getAttribute("d").includes(" L ")).toBe(true)
        expect(container.querySelector(".chart-area").getAttribute("fill")).toBe("url(#sales-area-gradient)")

        // Подписи оси X: начало периода, промежуточные даты и последний день
        expect(within(chart).getByText("10.12")).toBeInTheDocument()
        expect(within(chart).getByText("23.12")).toBeInTheDocument()

        // Всплывающая подсказка точки содержит дату, выручку и число заказов
        expect(within(chart).getByText(/23 декабря: 15\s957\s₽ · 2 заказа/)).toBeInTheDocument()
        expect(screen.getByText(/14 дней · 15\s957\s₽/)).toBeInTheDocument()
    })

    it("shows category distribution with revenue shares and quantities", () => {
        const { container } = renderDashboard(makeDashboard())

        const sport = container.querySelector('[data-category="sport"]')
        expect(sport).toBeInTheDocument()
        expect(within(sport).getByText("Спорт и отдых")).toBeInTheDocument()
        expect(within(sport).getByText(/6\s450\s₽/)).toBeInTheDocument()
        expect(within(sport).getByText("5 шт. · 40% выручки")).toBeInTheDocument()
        expect(sport.querySelector(".category-bar").style.width).toBe("40%")

        const clothes = container.querySelector('[data-category="clothes"]')
        expect(within(clothes).getByText("1 шт. · 40% выручки")).toBeInTheDocument()

        const home = container.querySelector('[data-category="home"]')
        expect(within(home).getByText("1 шт. · 20% выручки")).toBeInTheDocument()
        expect(screen.getAllByText(/15\s957\s₽/, { selector: ".analytics-total" })).toHaveLength(2)
    })

    it("renders the order status funnel with counts and shares", () => {
        const { container } = renderDashboard(makeDashboard())

        const funnel = screen.getByRole("list", { name: "Воронка статусов заказов" })
        expect(funnel).toBeInTheDocument()

        const expectStage = (stage, label, value, percent) => {
            const row = container.querySelector(`[data-stage="${stage}"]`)
            expect(row).toBeInTheDocument()
            expect(within(row).getByText(label)).toBeInTheDocument()
            expect(row.querySelector(".funnel-value").textContent).toBe(String(value))
            expect(within(row).getByText(`${percent}% от всех заказов`)).toBeInTheDocument()
        }

        expectStage("created", "Оформлено", 3, 100)
        expectStage("processing", "В обработке", 2, 67)
        expectStage("done", "Выполнено", 1, 33)
        expectStage("cancelled", "Отменено", 1, 33)

        const processingBar = container.querySelector('[data-stage="processing"] .funnel-bar')
        expect(processingBar.style.width).toBe("67%")
    })

    it("shows empty states when there are no orders yet", () => {
        const { container } = renderDashboard(makeDashboard({
            revenue: 0,
            average_order: 0,
            active_orders_count: 0,
            orders_total: 0,
            orders_by_status: { new: 0, processing: 0, done: 0, cancelled: 0 },
            status_funnel: { created: 0, processing: 0, done: 0, cancelled: 0 },
            sales_by_day: makeSalesByDay(0, 0),
            sales_by_category: []
        }))

        expect(screen.queryByRole("img", { name: "График продаж по дням" })).not.toBeInTheDocument()
        expect(screen.getByText("Продаж пока нет — график появится после первых заказов.")).toBeInTheDocument()
        expect(screen.getByText("Распределение появится после первых заказов.")).toBeInTheDocument()
        expect(screen.getByText("Заказов пока нет — воронка появится после первых заказов.")).toBeInTheDocument()
        expect(container.querySelectorAll(".chart-dot")).toHaveLength(0)
    })

    it("opens orders and products sections from quick links", async () => {
        const user = userEvent.setup()
        const { onOpenSection } = renderDashboard(makeDashboard())

        await user.click(screen.getByRole("button", { name: "Все заказы" }))
        expect(onOpenSection).toHaveBeenCalledWith("orders")

        await user.click(screen.getByRole("button", { name: "Все товары" }))
        expect(onOpenSection).toHaveBeenCalledWith("products")
    })
})
