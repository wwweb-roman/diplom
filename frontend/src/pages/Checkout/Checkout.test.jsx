import { describe, it, expect, vi, beforeEach } from "vitest"
import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { Route, Routes } from "react-router"
import { Checkout } from "./Checkout"
import { createTestStore, renderWithProviders } from "../../test/utils"

vi.mock("../../api", async (importOriginal) => {
    const actual = await importOriginal()
    return {
        ...actual,
        getBasket: vi.fn(),
        getPublicPromoCodes: vi.fn(),
        postOrder: vi.fn(),
        postValidatePromo: vi.fn(),
        postLogout: vi.fn()
    }
})

import { getBasket, getPublicPromoCodes, postOrder, postValidatePromo } from "../../api"

const demoUser = { _id: 2, name: "Демо", login: "demo", role: "2" }
const basket = {
    _id: 1,
    user: 2,
    products: [
        {
            _id: 10,
            selected_count: 1,
            product: {
                _id: 12,
                title: "Бутылка для воды Aqua 750 мл",
                price: 1290,
                discount: 0,
                count: 80
            }
        }
    ]
}

const renderCheckout = () => {
    const store = createTestStore({ user: demoUser, basket })
    const utils = renderWithProviders(
        <Routes>
            <Route path="/checkout" element={<Checkout />} />
            <Route path="/basket" element={<div>Корзина товаров</div>} />
            <Route path="/orders" element={<div>Мои заказы</div>} />
            <Route path="/pay/:paymentId" element={<div>Страница оплаты</div>} />
            <Route path="/" element={<div>Каталог магазина</div>} />
            <Route path="/login" element={<div>Авторизация</div>} />
        </Routes>,
        { store, route: "/checkout" }
    )
    return { store, ...utils }
}

const normalize = (value) => value.replace(/\s/g, " ")

const promoResult = {
    code: "SALE10",
    discount_percent: 10,
    min_order_total: 0,
    discount_amount: 129,
    items_total: 1290,
    total: 1161
}

const placedOrder = (overrides = {}) => ({
    _id: 5,
    total: 1161,
    phone: "+7 900 123-45-67",
    delivery_method: "pickup",
    city: "",
    address: "",
    payment_method: "card",
    promo_code: "SALE10",
    promo_discount: 129,
    ...overrides
})

const fillPhone = async (user) => {
    await user.type(screen.getByLabelText("Телефон"), "+7 900 123-45-67")
}

const chooseOfflinePayment = async (user) => {
    await user.click(screen.getByRole("radio", { name: /Картой при получении/ }))
}

describe("Checkout page: promo codes", () => {
    beforeEach(() => {
        getBasket.mockReset()
        getPublicPromoCodes.mockReset()
        getPublicPromoCodes.mockResolvedValue({ error: null, data: [], status: 200 })
        postOrder.mockReset()
        postValidatePromo.mockReset()
        postValidatePromo.mockResolvedValue({ error: null, data: promoResult, status: 200 })
    })

    it("applies a promo code, recalculates the total and allows removing it", async () => {
        const user = userEvent.setup()
        const { container } = renderCheckout()

        expect(normalize(container.querySelector(".total-row").textContent)).toContain("1 290 ₽")

        await user.type(screen.getByLabelText("Промокод"), "sale10")
        await user.click(screen.getByRole("button", { name: "Применить" }))

        await waitFor(() => expect(postValidatePromo).toHaveBeenCalledWith({ code: "sale10", items_total: 1290 }))
        expect(await screen.findByText("Промокод SALE10 (−10%)")).toBeInTheDocument()
        expect(normalize(container.querySelector(".promo-row").textContent)).toContain("−129 ₽")
        expect(normalize(container.querySelector(".total-row").textContent)).toContain("1 161 ₽")
        expect(screen.getByText("Промокод SALE10 применён")).toBeInTheDocument()
        expect(screen.queryByLabelText("Промокод")).not.toBeInTheDocument()

        await user.click(screen.getByRole("button", { name: "Убрать" }))

        expect(screen.queryByText("Промокод SALE10 применён")).not.toBeInTheDocument()
        expect(screen.getByLabelText("Промокод")).toHaveValue("")
        expect(normalize(container.querySelector(".total-row").textContent)).toContain("1 290 ₽")
    })

    it("shows validation and server errors without changing the total", async () => {
        const user = userEvent.setup()
        const { container } = renderCheckout()

        await user.click(screen.getByRole("button", { name: "Применить" }))
        expect(await screen.findByRole("alert")).toHaveTextContent("Введите промокод")
        expect(postValidatePromo).not.toHaveBeenCalled()

        postValidatePromo.mockResolvedValue({ error: "Промокод не найден", data: null, status: 404 })
        await user.type(screen.getByLabelText("Промокод"), "NOPE")
        await user.click(screen.getByRole("button", { name: "Применить" }))

        expect(await screen.findByRole("alert")).toHaveTextContent("Промокод не найден")
        expect(container.querySelector(".promo-row")).toBeNull()
        expect(normalize(container.querySelector(".total-row").textContent)).toContain("1 290 ₽")
    })

    it("submits the order with the applied promo code and shows the discount on success", async () => {
        const user = userEvent.setup()
        postOrder.mockResolvedValue({ error: null, data: placedOrder(), status: 201 })
        renderCheckout()

        await user.type(screen.getByLabelText("Промокод"), "SALE10")
        await user.click(screen.getByRole("button", { name: "Применить" }))
        await screen.findByText("Промокод SALE10 применён")
        await chooseOfflinePayment(user)
        await fillPhone(user)
        await user.click(screen.getByRole("button", { name: "Подтвердить заказ" }))

        await waitFor(() => expect(postOrder).toHaveBeenCalledWith(expect.objectContaining({
            customer_name: "Демо",
            phone: "+7 900 123-45-67",
            delivery_method: "pickup",
            payment_method: "card",
            promo_code: "SALE10"
        })))

        expect(await screen.findByText("Заказ оформлен")).toBeInTheDocument()
        expect(screen.getByText("Промокод SALE10")).toBeInTheDocument()
        expect(screen.getAllByText("−129 ₽").length).toBeGreaterThan(0)
        expect(screen.getAllByText("1 161 ₽").length).toBeGreaterThan(0)
    })

    it("submits an empty promo code when no promo is applied", async () => {
        const user = userEvent.setup()
        postOrder.mockResolvedValue({ error: null, data: placedOrder({ promo_code: "", promo_discount: 0, total: 1290 }), status: 201 })
        renderCheckout()

        await chooseOfflinePayment(user)
        await fillPhone(user)
        await user.click(screen.getByRole("button", { name: "Подтвердить заказ" }))

        await waitFor(() => expect(postOrder).toHaveBeenCalledWith(expect.objectContaining({ promo_code: "", payment_method: "card" })))
        expect(await screen.findByText("Заказ оформлен")).toBeInTheDocument()
        expect(screen.queryByText(/Промокод/)).not.toBeInTheDocument()
    })

    it("redirects online orders to the payment page after checkout", async () => {
        const user = userEvent.setup()
        postOrder.mockResolvedValue({
            error: null,
            data: placedOrder({
                payment_method: "online",
                payment_status: "pending",
                paid_at: null,
                promo_code: "",
                promo_discount: 0,
                total: 1290,
                payment: { _id: 7, order: 5, amount: 1290, status: "pending" }
            }),
            status: 201
        })
        const { store } = renderCheckout()

        expect(screen.getByRole("radio", { name: /Онлайн-оплата картой/ })).toBeChecked()
        expect(screen.getByRole("radio", { name: /Картой при получении/ })).not.toBeChecked()
        expect(screen.getByRole("radio", { name: /Наличными при получении/ })).not.toBeChecked()

        await fillPhone(user)
        await user.click(screen.getByRole("button", { name: "Подтвердить заказ" }))

        await waitFor(() => expect(postOrder).toHaveBeenCalledWith(expect.objectContaining({ payment_method: "online", promo_code: "" })))
        expect(await screen.findByText("Страница оплаты")).toBeInTheDocument()
        expect(screen.queryByText("Заказ оформлен")).not.toBeInTheDocument()
        expect(store.getState().product.basket.products).toEqual([])
    })

    it("drops the discount when the server rejects the promo code on submit", async () => {
        const user = userEvent.setup()
        postOrder
            .mockResolvedValueOnce({ error: "Промокод больше не действует: лимит использований исчерпан", data: null, status: 400 })
            .mockResolvedValueOnce({ error: null, data: placedOrder({ promo_code: "", promo_discount: 0, total: 1290 }), status: 201 })
        const { container } = renderCheckout()

        await user.type(screen.getByLabelText("Промокод"), "SALE10")
        await user.click(screen.getByRole("button", { name: "Применить" }))
        await screen.findByText("Промокод SALE10 применён")
        await chooseOfflinePayment(user)
        await fillPhone(user)
        await user.click(screen.getByRole("button", { name: "Подтвердить заказ" }))

        expect(await screen.findByRole("alert")).toHaveTextContent("Промокод больше не действует: лимит использований исчерпан")
        expect(screen.queryByText("Промокод SALE10 применён")).not.toBeInTheDocument()
        expect(screen.getByLabelText("Промокод")).toHaveValue("")
        expect(normalize(container.querySelector(".total-row").textContent)).toContain("1 290 ₽")

        await user.click(screen.getByRole("button", { name: "Подтвердить заказ" }))
        await waitFor(() => expect(postOrder).toHaveBeenLastCalledWith(expect.objectContaining({ promo_code: "" })))
        expect(await screen.findByText("Заказ оформлен")).toBeInTheDocument()
    })
})

describe("Checkout page: city autocomplete", () => {
    beforeEach(() => {
        getBasket.mockReset()
        getPublicPromoCodes.mockReset()
        getPublicPromoCodes.mockResolvedValue({ error: null, data: [], status: 200 })
        postOrder.mockReset()
        postValidatePromo.mockReset()
    })

    it("suggests cities while typing and submits the selected city for courier delivery", async () => {
        const user = userEvent.setup()
        postOrder.mockResolvedValue({
            error: null,
            data: placedOrder({
                delivery_method: "courier",
                city: "Москва",
                address: "ул. Тверская, 1",
                payment_method: "card",
                promo_code: "",
                promo_discount: 0,
                total: 1789
            }),
            status: 201
        })
        renderCheckout()

        await user.click(screen.getByRole("radio", { name: /Курьер/ }))
        const cityInput = screen.getByRole("combobox", { name: "Город" })

        await user.type(cityInput, "мос")
        const listbox = screen.getByRole("listbox", { name: "Города" })
        await user.click(within(listbox).getByRole("option", { name: "Москва" }))

        expect(cityInput).toHaveValue("Москва")
        expect(screen.queryByRole("listbox")).not.toBeInTheDocument()

        await user.type(screen.getByLabelText("Улица, дом, квартира"), "ул. Тверская, 1")
        await fillPhone(user)
        await chooseOfflinePayment(user)
        await user.click(screen.getByRole("button", { name: "Подтвердить заказ" }))

        await waitFor(() => expect(postOrder).toHaveBeenCalledWith(expect.objectContaining({
            delivery_method: "courier",
            city: "Москва",
            address: "ул. Тверская, 1",
            payment_method: "card"
        })))
        expect(await screen.findByText("Заказ оформлен")).toBeInTheDocument()
        expect(screen.getByText("Курьер: Москва, ул. Тверская, 1")).toBeInTheDocument()
    })

    it("supports keyboard selection and lets the customer enter a city outside the list", async () => {
        const user = userEvent.setup()
        postOrder.mockResolvedValue({
            error: null,
            data: placedOrder({
                delivery_method: "courier",
                city: "Звенигород",
                address: "мкр. Супонево, 1",
                payment_method: "card",
                promo_code: "",
                promo_discount: 0,
                total: 1789
            }),
            status: 201
        })
        renderCheckout()

        await user.click(screen.getByRole("radio", { name: /Курьер/ }))
        const cityInput = screen.getByRole("combobox", { name: "Город" })

        await user.type(cityInput, "каз")
        await user.keyboard("{ArrowDown}{Enter}")
        expect(cityInput).toHaveValue("Казань")
        expect(screen.queryByRole("listbox")).not.toBeInTheDocument()

        await user.clear(cityInput)
        await user.type(cityInput, "Звенигород")
        expect(screen.getByRole("status")).toHaveTextContent("Такого города нет в списке — можно ввести свой")

        await user.type(screen.getByLabelText("Улица, дом, квартира"), "мкр. Супонево, 1")
        await fillPhone(user)
        await chooseOfflinePayment(user)
        await user.click(screen.getByRole("button", { name: "Подтвердить заказ" }))

        await waitFor(() => expect(postOrder).toHaveBeenCalledWith(expect.objectContaining({
            delivery_method: "courier",
            city: "Звенигород",
            address: "мкр. Супонево, 1"
        })))
        expect(await screen.findByText("Заказ оформлен")).toBeInTheDocument()
    })

    it("formats a phone number to +7 900 123-45-67 while typing", async () => {
        const user = userEvent.setup()
        renderCheckout()

        const phoneInput = screen.getByLabelText("Телефон")
        await user.type(phoneInput, "89001234567")
        expect(phoneInput).toHaveValue("+7 900 123-45-67")

        await user.clear(phoneInput)
        await user.type(phoneInput, "+7 900 123-45-67")
        expect(phoneInput).toHaveValue("+7 900 123-45-67")
    })

    it("still requires a city for courier delivery", async () => {
        const user = userEvent.setup()
        renderCheckout()

        await user.click(screen.getByRole("radio", { name: /Курьер/ }))
        await user.type(screen.getByLabelText("Улица, дом, квартира"), "ул. Мира, 1")
        await fillPhone(user)
        await chooseOfflinePayment(user)
        await user.click(screen.getByRole("button", { name: "Подтвердить заказ" }))

        expect(await screen.findByText("Укажите город")).toBeInTheDocument()
        expect(postOrder).not.toHaveBeenCalled()
    })
})

describe("Checkout page: autocomplete for recipient, address and promo", () => {
    beforeEach(() => {
        getBasket.mockReset()
        getPublicPromoCodes.mockReset()
        getPublicPromoCodes.mockResolvedValue({
            error: null,
            data: [
                { code: "SALE10", discount_percent: 10, min_order_total: 0 },
                { code: "HIT20", discount_percent: 20, min_order_total: 5000 }
            ],
            status: 200
        })
        postOrder.mockReset()
        postValidatePromo.mockReset()
        postValidatePromo.mockResolvedValue({ error: null, data: promoResult, status: 200 })
    })

    it("suggests a name, a street and an active promo code, then submits the selected values", async () => {
        const user = userEvent.setup()
        postOrder.mockResolvedValue({
            error: null,
            data: placedOrder({
                delivery_method: "courier",
                city: "Москва",
                address: "ул. Тверская, 1",
                payment_method: "card",
                promo_code: "SALE10",
                promo_discount: 129,
                total: 1660
            }),
            status: 201
        })
        renderCheckout()

        const nameInput = screen.getByRole("combobox", { name: "Имя и фамилия" })
        await user.clear(nameInput)
        await user.type(nameInput, "Ан")
        const namesList = screen.getByRole("listbox", { name: "Имена" })
        await user.click(within(namesList).getByRole("option", { name: "Анна" }))
        expect(nameInput).toHaveValue("Анна")

        await user.click(screen.getByRole("radio", { name: /Курьер/ }))
        const cityInput = screen.getByRole("combobox", { name: "Город" })
        await user.type(cityInput, "мос")
        await user.click(within(screen.getByRole("listbox", { name: "Города" })).getByRole("option", { name: "Москва" }))

        const addressInput = screen.getByRole("combobox", { name: "Улица, дом, квартира" })
        await user.type(addressInput, "твер")
        const streetsList = screen.getByRole("listbox", { name: "Улицы" })
        await user.click(within(streetsList).getByRole("option", { name: /ул\. Тверская/ }))
        await user.type(addressInput, ", 1")
        expect(addressInput).toHaveValue("ул. Тверская, 1")

        const promoInput = screen.getByLabelText("Промокод")
        await user.type(promoInput, "sal")
        const promoList = await screen.findByRole("listbox", { name: "Доступные промокоды" })
        expect(within(promoList).getByRole("option", { name: /SALE10/ })).toBeInTheDocument()
        expect(within(promoList).queryByRole("option", { name: /HIT20/ })).not.toBeInTheDocument()
        await user.click(within(promoList).getByRole("option", { name: /SALE10/ }))

        expect(promoInput).toHaveValue("SALE10")
        expect(screen.queryByRole("listbox")).not.toBeInTheDocument()
        await user.click(screen.getByRole("button", { name: "Применить" }))
        expect(await screen.findByText("Промокод SALE10 применён")).toBeInTheDocument()

        await fillPhone(user)
        await chooseOfflinePayment(user)
        await user.click(screen.getByRole("button", { name: "Подтвердить заказ" }))

        await waitFor(() => expect(postOrder).toHaveBeenCalledWith(expect.objectContaining({
            customer_name: "Анна",
            delivery_method: "courier",
            city: "Москва",
            address: "ул. Тверская, 1",
            payment_method: "card",
            promo_code: "SALE10"
        })))
        expect(await screen.findByText("Заказ оформлен")).toBeInTheDocument()
    })

    it("selects a promo suggestion with Enter before applying it", async () => {
        const user = userEvent.setup()
        renderCheckout()

        const promoInput = screen.getByLabelText("Промокод")
        await user.type(promoInput, "sal")
        await screen.findByRole("option", { name: /SALE10/ })

        await user.keyboard("{Enter}")
        expect(promoInput).toHaveValue("SALE10")
        expect(postValidatePromo).not.toHaveBeenCalled()

        await user.keyboard("{Enter}")
        await waitFor(() => expect(postValidatePromo).toHaveBeenCalledWith({ code: "SALE10", items_total: 1290 }))
        expect(await screen.findByText("Промокод SALE10 применён")).toBeInTheDocument()
    })
})
