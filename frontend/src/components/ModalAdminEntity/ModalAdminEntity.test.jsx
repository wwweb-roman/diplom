import { describe, it, expect } from "vitest"
import { screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { ModalAdminEntity } from "./ModalAdminEntity"
import { createTestStore, renderWithProviders } from "../../test/utils"

const renderModal = ({ type = "users", active = {}, categories = [], adminData = [] } = {}) => {
    const store = createTestStore({
        activeEditableContent: active,
        listCategories: categories,
        adminData
    })
    return { store, ...renderWithProviders(<ModalAdminEntity type={type} />, { store }) }
}

describe("ModalAdminEntity: field autocomplete", () => {
    it("suggests names and e-mail domains when creating a user", async () => {
        const user = userEvent.setup()
        renderModal({
            type: "users",
            active: { name: "", login: "", email: "", password: "", role: "" }
        })

        const dialog = screen.getByRole("dialog", { name: "Пользователь" })

        const nameInput = within(dialog).getByRole("combobox", { name: "Имя" })
        await user.type(nameInput, "Ал")
        const namesList = within(dialog).getByRole("listbox", { name: "Имена" })
        await user.click(within(namesList).getByRole("option", { name: "Александр" }))
        expect(nameInput).toHaveValue("Александр")

        const emailInput = within(dialog).getByRole("combobox", { name: "E-mail" })
        await user.type(emailInput, "admin")
        const domainsList = within(dialog).getByRole("listbox", { name: "Домены e-mail" })
        await user.click(within(domainsList).getByRole("option", { name: /admin@gmail\.com/ }))
        expect(emailInput).toHaveValue("admin@gmail.com")

        // Пароль и логин остаются обычными полями без подсказок
        expect(within(dialog).getByLabelText("Пароль")).toHaveAttribute("type", "password")
        expect(within(dialog).getByLabelText("Логин")).not.toHaveAttribute("role", "combobox")
    })

    it("suggests existing product images in the product form", async () => {
        const user = userEvent.setup()
        renderModal({
            type: "products",
            active: { title: "", price: "", image_url: "", count: "", category: "", discount: "", description: "", specs: "" },
            categories: [{ _id: 1, name: "Электроника", title: "electronics" }],
            adminData: [
                { _id: 1, title: "Смартфон Nova", image_url: "/products/smartphone-nova.svg" },
                { _id: 2, title: "Наушники Bass", image_url: "/products/headphones-bass.svg" }
            ]
        })

        const dialog = screen.getByRole("dialog", { name: "Товар" })
        const imageInput = within(dialog).getByRole("combobox", { name: "Ссылка на изображение" })

        await user.type(imageInput, "науш")
        const listbox = within(dialog).getByRole("listbox", { name: "Изображения товаров" })
        await user.click(within(listbox).getByRole("option", { name: /headphones-bass\.svg/ }))

        expect(imageInput).toHaveValue("/products/headphones-bass.svg")
        expect(screen.queryByRole("listbox")).not.toBeInTheDocument()
    })
})
