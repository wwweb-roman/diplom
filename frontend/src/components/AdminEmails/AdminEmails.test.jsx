import { describe, it, expect, vi, beforeEach } from "vitest"
import { screen, waitFor, fireEvent, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { AdminEmails } from "./AdminEmails"
import { createTestStore, renderWithProviders } from "../../test/utils"

vi.mock("../../api", () => ({
    getAdminData: vi.fn(),
    putAdminData: vi.fn()
}))

import { getAdminData, putAdminData } from "../../api"

const makeTemplates = () => [
    {
        key: "order_created",
        name: "Заказ оформлен",
        subject: "Заказ №{{order_id}} оформлен",
        body: "Здравствуйте, {{name}}!\nВаш заказ на {{order_total}}.",
        updatedAt: null
    },
    {
        key: "order_cancelled",
        name: "Заказ отменён",
        subject: "Заказ №{{order_id}} отменён",
        body: "Здравствуйте, {{name}}!\nЗаказ отменён.",
        updatedAt: null
    }
]

const logEntries = [
    {
        _id: 2,
        template_key: "order_created",
        recipient: "demo@shop.test",
        subject: "Заказ №3 оформлен",
        body: "Здравствуйте, Демо!\nСпасибо за заказ.",
        status: "test",
        error: "",
        order_id: 3,
        createdAt: "2026-12-23T10:00:00.000Z"
    },
    {
        _id: 1,
        template_key: "order_cancelled",
        recipient: "anna@shop.test",
        subject: "Заказ №2 отменён",
        body: "Здравствуйте, Анна!\nЗаказ отменён.",
        status: "failed",
        error: "SMTP timeout",
        order_id: 2,
        createdAt: "2026-12-22T09:00:00.000Z"
    }
]

const renderEmails = (log = logEntries) => {
    const store = createTestStore({ adminData: log })
    return { store, ...renderWithProviders(<AdminEmails />, { store }) }
}

describe("AdminEmails", () => {
    beforeEach(() => {
        getAdminData.mockReset()
        putAdminData.mockReset()
        getAdminData.mockImplementation(async (section) => ({
            error: null,
            data: section === "email-templates" ? makeTemplates() : logEntries,
            status: 200
        }))
    })

    it("loads templates, switches between them and saves changes", async () => {
        const user = userEvent.setup()
        let serverTemplates = makeTemplates()
        putAdminData.mockImplementation(async (_section, payload) => {
            serverTemplates = serverTemplates.map((template) => (
                template.key === payload.key
                    ? { ...template, subject: payload.subject, body: payload.body, updatedAt: "2026-12-23T12:00:00.000Z" }
                    : template
            ))
            return { error: null, data: serverTemplates, status: 200 }
        })
        renderEmails()

        expect(await screen.findByDisplayValue("Заказ №{{order_id}} оформлен")).toBeInTheDocument()
        expect(getAdminData).toHaveBeenCalledWith("email-templates")
        expect(screen.getByText(/Без настроенного SMTP/)).toBeInTheDocument()
        expect(screen.getByRole("button", { name: "Заказ оформлен" })).toHaveAttribute("aria-pressed", "true")

        const subjectInput = screen.getByLabelText("Тема письма")
        const bodyInput = screen.getByLabelText("Текст письма")
        fireEvent.change(subjectInput, { target: { value: "Спасибо за заказ №{{order_id}}!" } })
        fireEvent.change(bodyInput, { target: { value: "{{name}}, спасибо! Сумма: {{order_total}}" } })
        await user.click(screen.getByRole("button", { name: "Сохранить шаблон" }))

        await waitFor(() => expect(putAdminData).toHaveBeenCalledWith("email-templates", {
            key: "order_created",
            subject: "Спасибо за заказ №{{order_id}}!",
            body: "{{name}}, спасибо! Сумма: {{order_total}}"
        }))
        expect(await screen.findByRole("status")).toHaveTextContent("Шаблон сохранён")

        await user.click(screen.getByRole("button", { name: "Заказ отменён" }))
        expect(screen.getByLabelText("Тема письма")).toHaveValue("Заказ №{{order_id}} отменён")
        expect(screen.getByLabelText("Текст письма")).toHaveValue("Здравствуйте, {{name}}!\nЗаказ отменён.")
        expect(screen.queryByRole("status")).not.toBeInTheDocument()
    })

    it("shows the email journal with statuses, errors and message bodies", () => {
        const { container } = renderEmails()

        expect(screen.getByRole("heading", { name: "Журнал писем" })).toBeInTheDocument()
        const rows = container.querySelectorAll(".log-row")
        expect(rows).toHaveLength(2)

        expect(rows[0].querySelector(".log-status").textContent).toBe("Тестовый режим")
        expect(rows[0].querySelector(".log-subject").textContent).toBe("Заказ №3 оформлен")
        expect(rows[0].querySelector(".log-recipient").textContent).toBe("demo@shop.test")
        expect(rows[0].querySelector("pre").textContent).toContain("Здравствуйте, Демо!")

        expect(rows[1].querySelector(".log-status").textContent).toBe("Ошибка")
        expect(rows[1].querySelector(".log-error").textContent).toBe("Ошибка отправки: SMTP timeout")
        expect(screen.getAllByText("Текст письма", { selector: "summary" })).toHaveLength(2)
    })

    it("shows an empty journal and refreshes it on demand", async () => {
        const user = userEvent.setup()
        const store = createTestStore({ adminData: [] })
        getAdminData.mockImplementation(async (section) => ({
            error: null,
            data: section === "email-templates" ? makeTemplates() : logEntries,
            status: 200
        }))
        renderWithProviders(<AdminEmails />, { store })

        expect(screen.getByText(/Писем пока нет/)).toBeInTheDocument()

        await user.click(screen.getByRole("button", { name: "Обновить" }))

        await waitFor(() => expect(getAdminData).toHaveBeenCalledWith("emails"))
        expect(store.getState().product.adminData).toHaveLength(2)
        expect(screen.getByText("Заказ №3 оформлен")).toBeInTheDocument()
        expect(screen.queryByText(/Писем пока нет/)).not.toBeInTheDocument()
    })

    it("shows a server error when template saving fails", async () => {
        const user = userEvent.setup()
        putAdminData.mockResolvedValue({ error: "Укажите тему письма", data: null, status: 400 })
        renderEmails()

        await screen.findByDisplayValue("Заказ №{{order_id}} оформлен")
        await user.click(screen.getByRole("button", { name: "Сохранить шаблон" }))

        expect(await screen.findByRole("alert")).toHaveTextContent("Укажите тему письма")
        expect(screen.queryByRole("status")).not.toBeInTheDocument()
    })

    it("suggests order e-mail subjects while typing", async () => {
        const user = userEvent.setup()
        renderEmails()

        const subjectInput = await screen.findByRole("combobox", { name: "Тема письма" })
        await user.clear(subjectInput)
        await user.type(subjectInput, "передан")

        const listbox = screen.getByRole("listbox", { name: "Темы писем" })
        await user.click(within(listbox).getByRole("option", { name: /передан в доставку/ }))

        expect(subjectInput).toHaveValue("Заказ №{{order_id}} передан в доставку")
        expect(screen.queryByRole("listbox")).not.toBeInTheDocument()
    })
})
