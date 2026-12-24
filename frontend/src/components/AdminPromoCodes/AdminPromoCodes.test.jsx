import { describe, it, expect, vi, beforeEach } from "vitest"
import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { AdminPromoCodes } from "./AdminPromoCodes"
import { createTestStore, renderWithProviders } from "../../test/utils"

vi.mock("../../api", async (importOriginal) => {
    const actual = await importOriginal()
    return {
        ...actual,
        postAdminData: vi.fn(),
        putAdminData: vi.fn(),
        deleteAdminData: vi.fn()
    }
})

import { postAdminData, putAdminData, deleteAdminData } from "../../api"

const promos = [
    { _id: 4, code: "OLD5", discount_percent: 5, min_order_total: 0, max_uses: null, used_count: 0, is_active: false, expires_at: null },
    { _id: 3, code: "SPRING15", discount_percent: 15, min_order_total: 0, max_uses: null, used_count: 0, is_active: true, expires_at: "2025-06-01" },
    { _id: 2, code: "HIT20", discount_percent: 20, min_order_total: 5000, max_uses: 3, used_count: 3, is_active: true, expires_at: null },
    { _id: 1, code: "SALE10", discount_percent: 10, min_order_total: 0, max_uses: null, used_count: 2, is_active: true, expires_at: null }
]

const normalize = (value) => value.replace(/\s/g, " ")

const renderPromoCodes = (adminData = promos) => {
    const store = createTestStore({ adminData })
    return { store, ...renderWithProviders(<AdminPromoCodes />, { store }) }
}

describe("AdminPromoCodes", () => {
    beforeEach(() => {
        postAdminData.mockReset()
        putAdminData.mockReset()
        deleteAdminData.mockReset()
    })

    it("renders promo codes with discounts, states and conditions", () => {
        const { container } = renderPromoCodes()

        expect(screen.getByText("Промокоды")).toBeInTheDocument()
        expect(screen.getByRole("button", { name: "Добавить промокод" })).toBeInTheDocument()

        const rows = Array.from(container.querySelectorAll(".promo-row"))
        expect(rows).toHaveLength(4)

        const text = (index) => normalize(rows[index].textContent)
        expect(text(0)).toContain("OLD5")
        expect(text(0)).toContain("−5%")
        expect(text(0)).toContain("Выключен")
        expect(text(0)).toContain("Без срока действия")

        expect(text(1)).toContain("SPRING15")
        expect(text(1)).toContain("Истёк")
        expect(text(1)).toContain("Действует до 01.06.2025")

        expect(text(2)).toContain("HIT20")
        expect(text(2)).toContain("−20%")
        expect(text(2)).toContain("Исчерпан")
        expect(text(2)).toContain("Мин. сумма: 5 000 ₽")
        expect(text(2)).toContain("Использований: 3 из 3")

        expect(text(3)).toContain("SALE10")
        expect(text(3)).toContain("Активен")
        expect(text(3)).toContain("Мин. сумма: нет")
        expect(text(3)).toContain("Использований: 2, без лимита")
    })

    it("shows an empty state when there are no promo codes", () => {
        renderPromoCodes([])
        expect(screen.getByText("Промокодов пока нет")).toBeInTheDocument()
    })

    it("validates the create form before sending", async () => {
        const user = userEvent.setup()
        renderPromoCodes()

        await user.click(screen.getByRole("button", { name: "Добавить промокод" }))
        expect(screen.getByRole("dialog", { name: "Новый промокод" })).toBeInTheDocument()

        await user.click(screen.getByRole("button", { name: "Сохранить" }))
        expect(await screen.findByText("Укажите код промокода")).toBeInTheDocument()

        await user.type(screen.getByLabelText("Код"), "ab")
        await user.clear(screen.getByLabelText("Скидка, %"))
        await user.type(screen.getByLabelText("Скидка, %"), "0")
        await user.type(screen.getByLabelText("Лимит использований"), "1.5")
        await user.click(screen.getByRole("button", { name: "Сохранить" }))

        expect(await screen.findByText(/Код: от 3 до 30 символов/)).toBeInTheDocument()
        expect(screen.getByText("Скидка должна быть от 1 до 100")).toBeInTheDocument()
        expect(screen.getByText("Лимит использований — целое число от 1 или оставьте поле пустым")).toBeInTheDocument()
        expect(postAdminData).not.toHaveBeenCalled()
    })

    it("creates a promo code and closes the modal", async () => {
        const user = userEvent.setup()
        const created = {
            _id: 5, code: "NEW15", discount_percent: 15, min_order_total: 5000,
            max_uses: 2, used_count: 0, is_active: true, expires_at: "2099-12-31"
        }
        postAdminData.mockResolvedValue({ error: null, data: [created, ...promos], status: 200 })
        const { store } = renderPromoCodes()

        await user.click(screen.getByRole("button", { name: "Добавить промокод" }))
        await user.type(screen.getByLabelText("Код"), "new15")
        await user.clear(screen.getByLabelText("Скидка, %"))
        await user.type(screen.getByLabelText("Скидка, %"), "15")
        await user.clear(screen.getByLabelText("Мин. сумма товаров, ₽"))
        await user.type(screen.getByLabelText("Мин. сумма товаров, ₽"), "5000")
        await user.type(screen.getByLabelText("Лимит использований"), "2")
        await user.type(screen.getByLabelText("Действует до"), "2099-12-31")
        await user.click(screen.getByRole("button", { name: "Сохранить" }))

        await waitFor(() => expect(postAdminData).toHaveBeenCalledWith("promo-codes", {
            code: "NEW15",
            discount_percent: 15,
            min_order_total: 5000,
            max_uses: 2,
            expires_at: "2099-12-31",
            is_active: true
        }))
        await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
        expect(screen.getByText("NEW15")).toBeInTheDocument()
        expect(store.getState().product.adminData[0].code).toBe("NEW15")
    })

    it("shows a server error inside the modal", async () => {
        const user = userEvent.setup()
        postAdminData.mockResolvedValue({ error: "Промокод с таким кодом уже существует", data: null, status: 409 })
        renderPromoCodes()

        await user.click(screen.getByRole("button", { name: "Добавить промокод" }))
        await user.type(screen.getByLabelText("Код"), "SALE10")
        await user.click(screen.getByRole("button", { name: "Сохранить" }))

        expect(await screen.findByRole("alert")).toHaveTextContent("Промокод с таким кодом уже существует")
        expect(screen.getByRole("dialog", { name: "Новый промокод" })).toBeInTheDocument()
    })

    it("edits an existing promo code", async () => {
        const user = userEvent.setup()
        const updated = promos.map((promo) =>
            promo._id === 1 ? { ...promo, discount_percent: 25, is_active: false } : promo
        )
        putAdminData.mockResolvedValue({ error: null, data: updated, status: 200 })
        renderPromoCodes()

        await user.click(screen.getByRole("button", { name: "Редактировать промокод: SALE10" }))
        expect(screen.getByRole("dialog", { name: "Редактирование промокода" })).toBeInTheDocument()
        expect(screen.getByLabelText("Код")).toHaveValue("SALE10")
        expect(screen.getByLabelText("Скидка, %")).toHaveValue("10")
        expect(screen.getByLabelText("Промокод активен")).toBeChecked()

        await user.clear(screen.getByLabelText("Скидка, %"))
        await user.type(screen.getByLabelText("Скидка, %"), "25")
        await user.click(screen.getByLabelText("Промокод активен"))
        await user.click(screen.getByRole("button", { name: "Сохранить" }))

        await waitFor(() => expect(putAdminData).toHaveBeenCalledWith("promo-codes", {
            _id: 1,
            code: "SALE10",
            discount_percent: 25,
            min_order_total: 0,
            max_uses: null,
            expires_at: null,
            is_active: false
        }))
        await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
        const saleRow = Array.from(document.querySelectorAll(".promo-row")).find((row) => row.textContent.includes("SALE10"))
        expect(saleRow.textContent).toContain("−25%")
        expect(saleRow.textContent).toContain("Выключен")
    })

    it("deletes a promo code", async () => {
        const user = userEvent.setup()
        deleteAdminData.mockResolvedValue({ error: null, data: promos.filter((promo) => promo._id !== 2), status: 200 })
        renderPromoCodes()

        await user.click(screen.getByRole("button", { name: "Удалить промокод: HIT20" }))

        await waitFor(() => expect(deleteAdminData).toHaveBeenCalledWith("promo-codes", 2))
        await waitFor(() => expect(screen.queryByText("HIT20")).not.toBeInTheDocument())
        expect(document.querySelectorAll(".promo-row")).toHaveLength(3)
    })

    it("suggests promo code templates while typing", async () => {
        const user = userEvent.setup()
        renderPromoCodes()

        await user.click(screen.getByRole("button", { name: "Добавить промокод" }))
        const codeInput = screen.getByRole("combobox", { name: "Код" })
        await user.type(codeInput, "sal")

        const listbox = screen.getByRole("listbox", { name: "Шаблоны промокодов" })
        expect(within(listbox).getAllByRole("option")).toHaveLength(3)
        await user.click(within(listbox).getByRole("option", { name: /SALE20/ }))

        expect(codeInput).toHaveValue("SALE20")
        expect(screen.queryByRole("listbox")).not.toBeInTheDocument()
    })

    it("closes the modal on Escape and traps focus inside it", async () => {
        const user = userEvent.setup()
        renderPromoCodes()

        const openButton = screen.getByRole("button", { name: "Добавить промокод" })
        await user.click(openButton)

        const dialog = screen.getByRole("dialog", { name: "Новый промокод" })
        const codeInput = within(dialog).getByLabelText("Код")
        expect(codeInput).toHaveFocus()

        await user.tab({ shift: true })
        expect(within(dialog).getByRole("button", { name: "Сохранить" })).toHaveFocus()

        await user.tab()
        expect(codeInput).toHaveFocus()

        await user.keyboard("{Escape}")
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
        expect(openButton).toHaveFocus()
    })
})
