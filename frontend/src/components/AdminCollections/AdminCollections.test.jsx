import { describe, it, expect, vi, beforeEach } from "vitest"
import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { AdminCollections } from "./AdminCollections"
import { createTestStore, renderWithProviders } from "../../test/utils"

vi.mock("../../api", () => ({
    postAdminData: vi.fn(),
    putAdminData: vi.fn(),
    deleteAdminData: vi.fn()
}))

import { postAdminData, putAdminData, deleteAdminData } from "../../api"

const makeCollections = () => [
    {
        _id: 1,
        title: "Хиты продаж",
        subtitle: "То, что покупают чаще всего",
        badge_text: "Выбор покупателей",
        rule: "hit",
        filter_value: null,
        is_active: true,
        sort_order: 1,
        products_count: 48
    },
    {
        _id: 2,
        title: "Новинки",
        subtitle: "Свежие поступления",
        badge_text: "Только что привезли",
        rule: "new",
        filter_value: null,
        is_active: false,
        sort_order: 2,
        products_count: 48
    },
    {
        _id: 4,
        title: "Товары до 2 000 ₽",
        subtitle: "Приятные покупки",
        badge_text: "Бюджетно",
        rule: "price_max",
        filter_value: 2000,
        is_active: true,
        sort_order: 4,
        products_count: 7
    }
]

const renderAdminCollections = (list = makeCollections()) => {
    const store = createTestStore({ adminData: list })
    return { store, ...renderWithProviders(<AdminCollections />, { store }) }
}

describe("AdminCollections", () => {
    beforeEach(() => {
        postAdminData.mockReset()
        putAdminData.mockReset()
        deleteAdminData.mockReset()
    })

    it("renders collections with status, rule details and actions", () => {
        renderAdminCollections()

        expect(screen.getByRole("heading", { name: "Подборки" })).toBeInTheDocument()
        expect(screen.getByRole("button", { name: "Добавить подборку" })).toBeInTheDocument()

        const hits = screen.getByText("Хиты продаж").closest("article")
        expect(within(hits).getByText("Активна")).toBeInTheDocument()
        expect(within(hits).getByText(/Хиты продаж · 48 товаров · порядок 1 · бейдж «Выбор покупателей»/)).toBeInTheDocument()

        const fresh = screen.getByText("Новинки").closest("article")
        expect(within(fresh).getByText("Выключена")).toBeInTheDocument()

        const budget = screen.getByText("Товары до 2 000 ₽").closest("article")
        expect(within(budget).getByText(/· до 2\s000\s₽/, { selector: ".row-meta" })).toBeInTheDocument()
        expect(within(budget).getByRole("button", { name: "Редактировать подборку: Товары до 2 000 ₽" })).toBeInTheDocument()
        expect(within(budget).getByRole("button", { name: "Удалить подборку: Товары до 2 000 ₽" })).toBeInTheDocument()
    })

    it("creates a collection with a price limit after client validation", async () => {
        const user = userEvent.setup()
        const created = {
            _id: 5,
            title: "До 3 000 ₽",
            subtitle: "Новая подборка",
            badge_text: "Новинка",
            rule: "price_max",
            filter_value: 3000,
            is_active: true,
            sort_order: 5,
            products_count: 15
        }
        postAdminData.mockResolvedValue({ error: null, data: [...makeCollections(), created], status: 200 })
        const { store } = renderAdminCollections()

        await user.click(screen.getByRole("button", { name: "Добавить подборку" }))
        const dialog = screen.getByRole("dialog", { name: "Новая подборка" })

        // Пустое название не отправляется
        await user.click(within(dialog).getByRole("button", { name: "Создать" }))
        expect(within(dialog).getByRole("alert")).toHaveTextContent("Название подборки должно быть от 2 до 100 символов")
        expect(postAdminData).not.toHaveBeenCalled()

        await user.type(within(dialog).getByLabelText("Название"), "До 3 000 ₽")
        await user.type(within(dialog).getByLabelText("Подзаголовок"), "Новая подборка")
        await user.type(within(dialog).getByLabelText("Текст бейджа"), "Новинка")
        await user.selectOptions(within(dialog).getByLabelText("Правило отбора товаров"), "price_max")

        const priceInput = within(dialog).getByLabelText("Максимальная цена, ₽")
        await user.type(priceInput, "3000")
        const sortInput = within(dialog).getByLabelText("Порядок")
        await user.clear(sortInput)
        await user.type(sortInput, "5")
        await user.click(within(dialog).getByRole("button", { name: "Создать" }))

        await waitFor(() => expect(postAdminData).toHaveBeenCalledWith("collections", {
            title: "До 3 000 ₽",
            subtitle: "Новая подборка",
            badge_text: "Новинка",
            rule: "price_max",
            filter_value: 3000,
            sort_order: 5,
            is_active: true
        }))
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
        expect(store.getState().product.adminData).toHaveLength(4)
        expect(screen.getByText("До 3 000 ₽")).toBeInTheDocument()
    })

    it("validates the price limit and allows hiding a collection", async () => {
        const user = userEvent.setup()
        renderAdminCollections()

        await user.click(screen.getByRole("button", { name: "Добавить подборку" }))
        const dialog = screen.getByRole("dialog", { name: "Новая подборка" })

        await user.type(within(dialog).getByLabelText("Название"), "Дешёвые товары")
        await user.selectOptions(within(dialog).getByLabelText("Правило отбора товаров"), "price_max")
        await user.click(within(dialog).getByRole("button", { name: "Создать" }))
        expect(within(dialog).getByRole("alert")).toHaveTextContent("Укажите максимальную цену целым числом больше нуля")
        expect(postAdminData).not.toHaveBeenCalled()

        await user.click(within(dialog).getByRole("button", { name: "Отмена" }))
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    })

    it("edits an existing collection and sends the full payload", async () => {
        const user = userEvent.setup()
        const current = makeCollections()
        putAdminData.mockResolvedValue({
            error: null,
            data: current.map((item) => (item._id === 2 ? { ...item, title: "Свежие новинки", is_active: true } : item)),
            status: 200
        })
        const { store } = renderAdminCollections(current)

        await user.click(screen.getByRole("button", { name: "Редактировать подборку: Новинки" }))
        const dialog = screen.getByRole("dialog", { name: "Редактирование подборки" })

        expect(within(dialog).getByLabelText("Название")).toHaveValue("Новинки")
        expect(within(dialog).getByLabelText("Правило отбора товаров")).toHaveValue("new")
        expect(within(dialog).queryByLabelText("Максимальная цена, ₽")).not.toBeInTheDocument()

        await user.clear(within(dialog).getByLabelText("Название"))
        await user.type(within(dialog).getByLabelText("Название"), "Свежие новинки")
        await user.click(within(dialog).getByLabelText("Показывать на главной странице"))
        await user.click(within(dialog).getByRole("button", { name: "Сохранить" }))

        await waitFor(() => expect(putAdminData).toHaveBeenCalledWith("collections", {
            _id: 2,
            title: "Свежие новинки",
            subtitle: "Свежие поступления",
            badge_text: "Только что привезли",
            rule: "new",
            filter_value: null,
            sort_order: 2,
            is_active: true
        }))
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
        expect(store.getState().product.adminData.find((item) => item._id === 2).title).toBe("Свежие новинки")
    })

    it("shows a server error inside the form and keeps it open", async () => {
        const user = userEvent.setup()
        postAdminData.mockResolvedValue({ error: "Недопустимое правило подборки", data: null, status: 400 })
        renderAdminCollections()

        await user.click(screen.getByRole("button", { name: "Добавить подборку" }))
        const dialog = screen.getByRole("dialog", { name: "Новая подборка" })
        await user.type(within(dialog).getByLabelText("Название"), "Новая")
        await user.click(within(dialog).getByRole("button", { name: "Создать" }))

        expect(await within(dialog).findByRole("alert")).toHaveTextContent("Недопустимое правило подборки")
        expect(screen.getByRole("dialog")).toBeInTheDocument()
    })

    it("deletes a collection", async () => {
        const user = userEvent.setup()
        deleteAdminData.mockResolvedValue({ error: null, data: makeCollections().filter((item) => item._id !== 4), status: 200 })
        const { store } = renderAdminCollections()

        await user.click(screen.getByRole("button", { name: "Удалить подборку: Товары до 2 000 ₽" }))

        await waitFor(() => expect(deleteAdminData).toHaveBeenCalledWith("collections", 4))
        expect(store.getState().product.adminData).toHaveLength(2)
        expect(screen.queryByText("Товары до 2 000 ₽")).not.toBeInTheDocument()
    })

    it("suggests only unused collection title, subtitle and badge templates", async () => {
        const user = userEvent.setup()
        renderAdminCollections()

        await user.click(screen.getByRole("button", { name: "Добавить подборку" }))
        const dialog = screen.getByRole("dialog", { name: "Новая подборка" })

        const titleInput = within(dialog).getByRole("combobox", { name: "Название" })
        await user.type(titleInput, "Хит")
        // «Хиты продаж» уже есть в списке подборок — такая подсказка не предлагается
        expect(within(dialog).queryByRole("listbox", { name: "Названия подборок" })).not.toBeInTheDocument()

        await user.clear(titleInput)
        await user.type(titleInput, "Выбор")
        const titlesList = within(dialog).getByRole("listbox", { name: "Названия подборок" })
        expect(within(titlesList).queryByRole("option", { name: /Хиты продаж/ })).not.toBeInTheDocument()
        await user.click(within(titlesList).getByRole("option", { name: /Выбор покупателей/ }))
        expect(titleInput).toHaveValue("Выбор покупателей")

        const subtitleInput = within(dialog).getByRole("combobox", { name: "Подзаголовок" })
        await user.type(subtitleInput, "Свеж")
        const subtitlesList = within(dialog).getByRole("listbox", { name: "Подзаголовки подборок" })
        await user.click(within(subtitlesList).getByRole("option", { name: "Свежие поступления в каталоге" }))
        expect(subtitleInput).toHaveValue("Свежие поступления в каталоге")

        const badgeInput = within(dialog).getByRole("combobox", { name: "Текст бейджа" })
        await user.type(badgeInput, "Нов")
        const badgesList = within(dialog).getByRole("listbox", { name: "Тексты бейджей" })
        await user.click(within(badgesList).getByRole("option", { name: "Новинка" }))
        expect(badgeInput).toHaveValue("Новинка")
    })

    it("traps focus inside the modal, closes on Escape and returns focus to the opener", async () => {
        const user = userEvent.setup()
        renderAdminCollections()

        const openButton = screen.getByRole("button", { name: "Добавить подборку" })
        await user.click(openButton)
        const dialog = screen.getByRole("dialog", { name: "Новая подборка" })
        const titleInput = within(dialog).getByLabelText("Название")
        expect(titleInput).toHaveFocus()

        await user.tab({ shift: true })
        expect(within(dialog).getByRole("button", { name: "Создать" })).toHaveFocus()

        await user.tab()
        expect(titleInput).toHaveFocus()

        await user.keyboard("{Escape}")
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
        expect(openButton).toHaveFocus()
    })
})
