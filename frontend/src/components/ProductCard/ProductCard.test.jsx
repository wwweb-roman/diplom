import { describe, it, expect } from "vitest"
import { screen } from "@testing-library/react"
import { ProductCard } from "./ProductCard"
import { createTestStore, renderWithProviders } from "../../test/utils"

const product = {
    _id: 1,
    title: "Смартфон Nova",
    price: 54990,
    image_url: "/products/smartphone-nova.svg",
    discount: 10,
    rating_average: 4.5,
    rating_count: 2,
    count: 24,
    badges: ["hit", "new"]
}

describe("ProductCard", () => {
    it("shows product badges, discount and price", () => {
        const { container } = renderWithProviders(<ProductCard product={product} />, { store: createTestStore() })

        expect(screen.getByRole("heading", { name: "Смартфон Nova" })).toBeInTheDocument()
        expect(screen.getByText("Хит продаж")).toBeInTheDocument()
        expect(screen.getByText("Новинка")).toBeInTheDocument()
        expect(screen.getByText("−10%")).toBeInTheDocument()
        expect(container.querySelector(".price").textContent).toMatch(/49\s491\s₽/)
        expect(screen.getByRole("button", { name: "Подробнее" })).toBeInTheDocument()
        expect(screen.getByRole("button", { name: "Добавить «Смартфон Nova» в избранное" })).toBeInTheDocument()
        expect(container.querySelectorAll(".media-badges .badge")).toHaveLength(2)
    })

    it("shows only the discount tag when there are no badges", () => {
        renderWithProviders(<ProductCard product={{ ...product, badges: [] }} />, { store: createTestStore() })

        expect(screen.queryByText("Хит продаж")).not.toBeInTheDocument()
        expect(screen.queryByText("Новинка")).not.toBeInTheDocument()
        expect(screen.getByText("−10%")).toBeInTheDocument()
    })

    it("handles products without a badges field (e.g. favorites)", () => {
        const withoutBadges = { ...product, discount: 0 }
        delete withoutBadges.badges
        const { container } = renderWithProviders(
            <ProductCard product={withoutBadges} />,
            { store: createTestStore() }
        )

        expect(screen.getByRole("heading", { name: "Смартфон Nova" })).toBeInTheDocument()
        expect(container.querySelectorAll(".badge")).toHaveLength(0)
        expect(screen.queryByText(/−\d+%/)).not.toBeInTheDocument()
    })
})
