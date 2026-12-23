import { describe, it, expect } from "vitest"
import { render, screen, within, fireEvent } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { ReviewPhotos } from "./ReviewPhotos"

const photos = ["/uploads/reviews/one.jpg", "/uploads/reviews/two.jpg"]

describe("ReviewPhotos", () => {
    it("renders nothing when there are no photos", () => {
        const { container, rerender } = render(<ReviewPhotos photos={[]} />)
        expect(container).toBeEmptyDOMElement()

        rerender(<ReviewPhotos photos={null} />)
        expect(container).toBeEmptyDOMElement()
    })

    it("renders photo thumbnails with accessible labels", () => {
        render(<ReviewPhotos photos={photos} author="Анна" />)

        expect(screen.getByRole("group", { name: "Фото из отзыва" })).toBeInTheDocument()
        expect(screen.getByRole("button", { name: "Открыть фото 1 из отзыва — Анна" })).toBeInTheDocument()
        expect(screen.getByRole("button", { name: "Открыть фото 2 из отзыва — Анна" })).toBeInTheDocument()
        expect(screen.getByAltText("Фото 1 из отзыва — Анна")).toHaveAttribute("src", photos[0])
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    })

    it("opens a lightbox, flips photos with buttons and arrow keys, and closes on Escape", async () => {
        const user = userEvent.setup()
        render(<ReviewPhotos photos={photos} author="Анна" />)

        await user.click(screen.getByRole("button", { name: "Открыть фото 1 из отзыва — Анна" }))

        let dialog = screen.getByRole("dialog", { name: "Просмотр фото из отзыва" })
        expect(within(dialog).getByAltText("Фото 1 из отзыва — Анна")).toHaveAttribute("src", photos[0])
        expect(within(dialog).getByText("1 / 2")).toBeInTheDocument()

        await user.click(within(dialog).getByRole("button", { name: "Следующее фото" }))
        expect(within(dialog).getByAltText("Фото 2 из отзыва — Анна")).toHaveAttribute("src", photos[1])
        expect(within(dialog).getByText("2 / 2")).toBeInTheDocument()

        // Переход по кругу вперёд и назад
        await user.click(within(dialog).getByRole("button", { name: "Следующее фото" }))
        expect(within(dialog).getByText("1 / 2")).toBeInTheDocument()
        await user.click(within(dialog).getByRole("button", { name: "Предыдущее фото" }))
        expect(within(dialog).getByText("2 / 2")).toBeInTheDocument()

        fireEvent.keyDown(window, { key: "ArrowLeft" })
        expect(within(dialog).getByText("1 / 2")).toBeInTheDocument()
        fireEvent.keyDown(window, { key: "ArrowRight" })
        expect(within(dialog).getByText("2 / 2")).toBeInTheDocument()

        // Клик по самому изображению не закрывает просмотр
        await user.click(within(dialog).getByAltText("Фото 2 из отзыва — Анна"))
        expect(screen.getByRole("dialog")).toBeInTheDocument()

        fireEvent.keyDown(window, { key: "Escape" })
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    })

    it("closes the lightbox with the close button and by clicking the backdrop", async () => {
        const user = userEvent.setup()
        render(<ReviewPhotos photos={[photos[0]]} />)

        await user.click(screen.getByRole("button", { name: "Открыть фото 1 из отзыва" }))
        const singleDialog = screen.getByRole("dialog")
        expect(within(singleDialog).queryByRole("button", { name: "Следующее фото" })).not.toBeInTheDocument()
        expect(within(singleDialog).queryByText(/1 \/ 1/)).not.toBeInTheDocument()
        await user.click(within(singleDialog).getByRole("button", { name: "Закрыть фото" }))
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument()

        await user.click(screen.getByRole("button", { name: "Открыть фото 1 из отзыва" }))
        await user.click(screen.getByRole("dialog"))
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    })

    it("closes the lightbox when the photo list changes", async () => {
        const user = userEvent.setup()
        const { rerender } = render(<ReviewPhotos photos={photos} />)

        await user.click(screen.getByRole("button", { name: "Открыть фото 2 из отзыва" }))
        expect(screen.getByRole("dialog")).toBeInTheDocument()

        rerender(<ReviewPhotos photos={[photos[0]]} />)
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    })
})
