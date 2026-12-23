import { describe, it, expect } from "vitest"
import { act, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { Toasts } from "./Toasts"
import { actionToast } from "../../actions"
import { createTestStore, renderWithProviders } from "../../test/utils"

const renderToasts = () => {
    const store = createTestStore()
    return { store, ...renderWithProviders(<Toasts />, { store }) }
}

describe("Toasts", () => {
    it("renders nothing without notifications", () => {
        const { container } = renderToasts()
        expect(container).toBeEmptyDOMElement()
    })

    it("shows stacked toasts of different types and closes them by click", async () => {
        const user = userEvent.setup()
        const { store } = renderToasts()

        act(() => {
            store.dispatch(actionToast({ message: "«Смартфон Nova» добавлен в корзину", type: "success", duration: 0 }))
            store.dispatch(actionToast({ message: "Фото удалено", type: "info", duration: 0 }))
            store.dispatch(actionToast({ message: "Не удалось сохранить", type: "error", duration: 0 }))
        })

        expect(screen.getByLabelText("Уведомления")).toBeInTheDocument()
        expect(screen.getByText("«Смартфон Nova» добавлен в корзину")).toBeInTheDocument()
        expect(screen.getByText("Фото удалено")).toBeInTheDocument()

        const errorToast = screen.getByRole("alert")
        expect(errorToast).toHaveTextContent("Не удалось сохранить")
        expect(errorToast.querySelector(".toast-icon").textContent).toBe("!")
        expect(screen.getAllByRole("status")).toHaveLength(2)

        await user.click(screen.getAllByRole("button", { name: "Закрыть уведомление" })[0])

        expect(screen.queryByText("«Смартфон Nova» добавлен в корзину")).not.toBeInTheDocument()
        expect(screen.getByText("Фото удалено")).toBeInTheDocument()
        expect(store.getState().product.toasts).toHaveLength(2)
    })

    it("auto-dismisses a toast after its duration", async () => {
        const { store } = renderToasts()

        act(() => {
            store.dispatch(actionToast({ message: "Сейчас исчезнет", type: "success", duration: 40 }))
        })
        expect(screen.getByText("Сейчас исчезнет")).toBeInTheDocument()

        await waitFor(() => expect(screen.queryByText("Сейчас исчезнет")).not.toBeInTheDocument(), { timeout: 1000 })
        expect(store.getState().product.toasts).toEqual([])
    })

    it("keeps at most four newest toasts", () => {
        const { store } = renderToasts()

        act(() => {
            for (let index = 1; index <= 5; index += 1) {
                store.dispatch(actionToast({ message: `Уведомление ${index}`, type: "info", duration: 0 }))
            }
        })

        expect(store.getState().product.toasts).toHaveLength(4)
        expect(screen.queryByText("Уведомление 1")).not.toBeInTheDocument()
        expect(screen.getByText("Уведомление 5")).toBeInTheDocument()
        expect(screen.getAllByRole("status")).toHaveLength(4)
    })
})
