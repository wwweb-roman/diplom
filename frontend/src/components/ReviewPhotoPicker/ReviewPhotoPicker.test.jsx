import { describe, it, expect, vi } from "vitest"
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { ReviewPhotoPicker } from "./ReviewPhotoPicker"

const makeFile = (name, type, size = 4) => {
    const bytes = size > 4 ? new Uint8Array(size) : new Uint8Array([1, 2, 3, 4])
    return new File([bytes], name, { type })
}

describe("ReviewPhotoPicker", () => {
    it("shows existing and new photo previews with a counter and removes them on click", async () => {
        const user = userEvent.setup()
        const onRemoveExisting = vi.fn()
        const onRemoveNew = vi.fn()
        const { container } = render(
            <ReviewPhotoPicker
                existingPhotos={["/uploads/reviews/old.jpg"]}
                newPhotos={[{ file: makeFile("new.png", "image/png"), preview: "blob:new-1" }]}
                onRemoveExisting={onRemoveExisting}
                onRemoveNew={onRemoveNew}
            />
        )

        expect(container.querySelector(".photo-count").textContent).toBe("2/4")
        expect(screen.getByAltText("Сохранённое фото отзыва")).toHaveAttribute("src", "/uploads/reviews/old.jpg")
        expect(screen.getByAltText("Новое фото 1")).toHaveAttribute("src", "blob:new-1")
        expect(screen.getByText(/JPG, PNG или WebP, до 5 МБ каждое, не больше 4 фото/)).toBeInTheDocument()

        await user.click(screen.getByRole("button", { name: "Убрать сохранённое фото" }))
        expect(onRemoveExisting).toHaveBeenCalledWith("/uploads/reviews/old.jpg")

        await user.click(screen.getByRole("button", { name: "Убрать новое фото 1" }))
        expect(onRemoveNew).toHaveBeenCalledWith(0)
    })

    it("passes valid JPG, PNG and WebP files to onAddFiles", async () => {
        const user = userEvent.setup()
        const onAddFiles = vi.fn()
        const { container } = render(<ReviewPhotoPicker onAddFiles={onAddFiles} />)

        const jpg = makeFile("photo.jpg", "image/jpeg")
        const png = makeFile("photo.png", "image/png")
        const webp = makeFile("photo.webp", "image/webp")
        await user.upload(screen.getByLabelText("Прикрепить фото к отзыву"), [jpg, png, webp])

        expect(onAddFiles).toHaveBeenCalledTimes(1)
        expect(onAddFiles).toHaveBeenCalledWith([jpg, png, webp])
        expect(screen.queryByRole("alert")).not.toBeInTheDocument()
        expect(container.querySelector(".photo-count").textContent).toBe("0/4")
    })

    it("rejects unsupported file types", async () => {
        // applyAccept: false — проверяем собственную валидацию, а не фильтр браузера по accept
        const user = userEvent.setup({ applyAccept: false })
        const onAddFiles = vi.fn()
        render(<ReviewPhotoPicker onAddFiles={onAddFiles} />)

        await user.upload(
            screen.getByLabelText("Прикрепить фото к отзыву"),
            makeFile("animation.gif", "image/gif")
        )

        expect(screen.getByRole("alert")).toHaveTextContent("Можно загрузить только JPG, PNG или WebP")
        expect(onAddFiles).not.toHaveBeenCalled()
    })

    it("rejects files larger than 5 MB", async () => {
        const user = userEvent.setup()
        const onAddFiles = vi.fn()
        render(<ReviewPhotoPicker onAddFiles={onAddFiles} />)

        await user.upload(
            screen.getByLabelText("Прикрепить фото к отзыву"),
            makeFile("huge.jpg", "image/jpeg", 5 * 1024 * 1024 + 1)
        )

        expect(screen.getByRole("alert")).toHaveTextContent("Каждое фото должно быть не больше 5 МБ")
        expect(onAddFiles).not.toHaveBeenCalled()
    })

    it("does not exceed the photo limit and accepts only the remaining slots", async () => {
        const user = userEvent.setup()
        const onAddFiles = vi.fn()
        render(
            <ReviewPhotoPicker
                existingPhotos={["/uploads/reviews/a.jpg", "/uploads/reviews/b.jpg"]}
                newPhotos={[{ file: makeFile("c.png", "image/png"), preview: "blob:c" }]}
                onAddFiles={onAddFiles}
            />
        )

        const fourth = makeFile("d.png", "image/png")
        const fifth = makeFile("e.png", "image/png")
        await user.upload(screen.getByLabelText("Прикрепить фото к отзыву"), [fourth, fifth])

        expect(onAddFiles).toHaveBeenCalledWith([fourth])
        expect(screen.getByRole("alert")).toHaveTextContent("К отзыву можно прикрепить не больше 4 фото")

        // Сбрасываем ошибку после достижения лимита: поле ввода блокируется
        expect(onAddFiles).toHaveBeenCalledTimes(1)
    })

    it("disables the file input when four photos are already attached", () => {
        const { container } = render(
            <ReviewPhotoPicker
                existingPhotos={["/uploads/1.jpg", "/uploads/2.jpg"]}
                newPhotos={[
                    { file: makeFile("3.png", "image/png"), preview: "blob:3" },
                    { file: makeFile("4.png", "image/png"), preview: "blob:4" }
                ]}
            />
        )

        expect(screen.getByLabelText("Прикрепить фото к отзыву")).toBeDisabled()
        expect(container.querySelector(".photo-count").textContent).toBe("4/4")
        expect(container.querySelector(".photo-add")).toHaveClass("disabled")
    })
})
