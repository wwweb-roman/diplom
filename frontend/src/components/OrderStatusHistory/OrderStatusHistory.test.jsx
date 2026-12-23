import { describe, it, expect } from "vitest"
import { render, screen } from "@testing-library/react"
import { OrderStatusHistory } from "./OrderStatusHistory"

const history = [
    { _id: 1, status: "new", comment: "Заказ оформлен", changed_by_name: "Демо", createdAt: "2026-12-23T10:00:00.000Z" },
    { _id: 2, status: "processing", comment: "Заказ взят в обработку", changed_by_name: "Admin", createdAt: "2026-12-23T10:05:00.000Z" },
    { _id: 3, status: "done", comment: "Заказ выполнен", changed_by_name: "Admin", createdAt: "2026-12-23T10:08:00.000Z" },
    { _id: 4, status: "cancelled", comment: "Отменён покупателем: Передумал", changed_by_name: "Демо", createdAt: "2026-12-23T10:10:00.000Z" }
]

describe("OrderStatusHistory", () => {
    it("renders nothing for empty or missing history", () => {
        const { container, rerender } = render(<OrderStatusHistory history={[]} />)
        expect(container).toBeEmptyDOMElement()

        rerender(<OrderStatusHistory />)
        expect(container).toBeEmptyDOMElement()
    })

    it("renders timeline entries with labels, comments, date and author", () => {
        const { container } = render(<OrderStatusHistory history={history} />)

        expect(screen.getByText("История заказа")).toBeInTheDocument()
        expect(container.querySelectorAll(".history-item")).toHaveLength(4)

        const statuses = Array.from(container.querySelectorAll(".history-status")).map((node) => node.textContent)
        expect(statuses).toEqual(["Новый", "В обработке", "Выполнен", "Отменён"])

        expect(screen.getByText("Заказ оформлен")).toBeInTheDocument()
        expect(screen.getByText("Заказ взят в обработку")).toBeInTheDocument()
        expect(screen.getByText("Отменён покупателем: Передумал")).toBeInTheDocument()

        const meta = Array.from(container.querySelectorAll(".history-meta")).map((node) => node.textContent)
        expect(meta[0]).toMatch(/\d{2}\.\d{2}\.\d{4}/)
        expect(meta[0]).toContain("· Демо")
        expect(meta[1]).toContain("· Admin")

        expect(container.querySelectorAll(".history-new")).toHaveLength(1)
        expect(container.querySelectorAll(".history-processing")).toHaveLength(1)
        expect(container.querySelectorAll(".history-done")).toHaveLength(1)
        expect(container.querySelectorAll(".history-cancelled")).toHaveLength(1)
    })

    it("omits empty comments and missing author names", () => {
        const { container } = render(
            <OrderStatusHistory history={[{ _id: 5, status: "processing", comment: "", changed_by_name: "", createdAt: "2026-12-23T10:05:00.000Z" }]} />
        )

        expect(container.querySelectorAll(".history-item")).toHaveLength(1)
        expect(container.querySelector(".history-status").textContent).toBe("В обработке")
        expect(container.querySelector(".history-comment")).toBeNull()
        expect(container.querySelector(".history-meta").textContent).not.toContain("·")
    })
})
