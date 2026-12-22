import { describe, it, expect } from "vitest"
import { render, screen } from "@testing-library/react"
import { RatingStars } from "./RatingStars"

describe("RatingStars", () => {
    it("renders an accessible rating with fill width proportional to rating", () => {
        render(<RatingStars rating={4.5} />)
        const stars = screen.getByRole("img", { name: "Рейтинг 4.5 из 5" })
        expect(stars).toBeInTheDocument()
        expect(stars.style.getPropertyValue("--fill")).toBe("90%")
        expect(stars.style.getPropertyValue("--size")).toBe("16px")
    })

    it("supports a custom size", () => {
        render(<RatingStars rating={5} size={13} />)
        const stars = screen.getByRole("img", { name: "Рейтинг 5 из 5" })
        expect(stars.style.getPropertyValue("--fill")).toBe("100%")
        expect(stars.style.getPropertyValue("--size")).toBe("13px")
    })

    it("renders zero stars by default", () => {
        render(<RatingStars />)
        const stars = screen.getByRole("img", { name: "Рейтинг 0 из 5" })
        expect(stars.style.getPropertyValue("--fill")).toBe("0%")
    })

    it("clamps values outside the 0..5 range", () => {
        const { rerender } = render(<RatingStars rating={9} />)
        expect(screen.getByRole("img").style.getPropertyValue("--fill")).toBe("100%")

        rerender(<RatingStars rating={-2} />)
        expect(screen.getByRole("img").style.getPropertyValue("--fill")).toBe("0%")
    })
})
