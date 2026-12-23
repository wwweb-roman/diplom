import { describe, it, expect } from "vitest"
import { render, screen } from "@testing-library/react"
import { ProductBadges } from "./ProductBadges"

describe("ProductBadges", () => {
    it("renders nothing for empty, missing or unknown badges", () => {
        const { container, rerender } = render(<ProductBadges badges={[]} />)
        expect(container).toBeEmptyDOMElement()

        rerender(<ProductBadges badges={["unknown"]} />)
        expect(container).toBeEmptyDOMElement()

        rerender(<ProductBadges />)
        expect(container).toBeEmptyDOMElement()
    })

    it("renders a single hit badge", () => {
        render(<ProductBadges badges={["hit"]} />)
        expect(screen.getByText("Хит продаж")).toBeInTheDocument()
        expect(screen.queryByText("Новинка")).not.toBeInTheDocument()
    })

    it("renders both badges and ignores unknown values", () => {
        const { container } = render(<ProductBadges badges={["hit", "new", "unknown"]} />)

        expect(screen.getByText("Хит продаж")).toBeInTheDocument()
        expect(screen.getByText("Новинка")).toBeInTheDocument()
        expect(container.querySelectorAll(".badge")).toHaveLength(2)
        expect(container.querySelector(".badge-hit")).toHaveTextContent("Хит продаж")
        expect(container.querySelector(".badge-new")).toHaveTextContent("Новинка")
    })
})
